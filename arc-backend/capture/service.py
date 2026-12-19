from datetime import datetime, timezone
import logging
import os
import queue
import threading
import time

from scapy.all import AsyncSniffer, conf, get_working_ifaces

from capture.metadata import extract_metadata
from detection.ml_model import detect_flow_indicators
from features.flow_analyzer import flow_analyzer
from utils.storage import add_alert, add_traffic_batch, get_alerts, prune_old_traffic

logger = logging.getLogger("arc.capture.service")

STATUS_ACTIVE = "Monitoring Active"
STATUS_STOPPED = "Monitoring Stopped"
STATUS_ERROR = "Capture Error"


def list_capture_interfaces():
    """Return working interfaces reported by Scapy/Npcap."""
    interfaces = []
    try:
        for iface in get_working_ifaces():
            interfaces.append({
                "name": str(getattr(iface, "name", "")),
                "description": str(getattr(iface, "description", "")),
                "ip": str(getattr(iface, "ip", "") or ""),
            })
    except Exception as exc:
        logger.warning("Failed to enumerate network interfaces: %s", exc)
    return interfaces


def select_default_interface():
    """Select preferred interface via env var or active non-loopback IPv4 NIC."""
    override = os.getenv("ARC_CAPTURE_IFACE", "").strip()
    if override:
        return override

    try:
        working = get_working_ifaces()
        # Prefer Scapy's default active interface if it has a routable IPv4
        default_iface = conf.iface
        default_ip = str(getattr(default_iface, "ip", "") or "")
        if default_ip and not default_ip.startswith(("127.", "169.254.")):
            return str(getattr(default_iface, "name", default_iface))

        # Otherwise pick first active non-loopback, non-link-local interface
        for iface in working:
            ip = str(getattr(iface, "ip", "") or "")
            name = str(getattr(iface, "name", "") or "")
            if ip and not ip.startswith(("127.", "169.254.")) and name:
                return name
    except Exception as exc:
        logger.warning("Interface auto-selection warning: %s", exc)

    return None


class ScapyCaptureService:
    """Continuous background Scapy packet capture engine.

    Runs independently of frontend connections inside FastAPI's lifespan.
    Extracts metadata only (no payloads), feeds FlowAnalyzer, batches
    SQLite writes, evaluates heuristic flow indicators, and recovers
    automatically from transient capture/interface errors.
    """

    def __init__(
        self,
        batch_size=50,
        flush_interval_sec=0.5,
        queue_maxsize=5000,
        detection_interval_sec=5.0,
        prune_interval_sec=60.0,
        max_db_rows=25000,
        bpf_filter="ip",
    ):
        self.batch_size = batch_size
        self.flush_interval_sec = flush_interval_sec
        self.detection_interval_sec = detection_interval_sec
        self.prune_interval_sec = prune_interval_sec
        self.max_db_rows = max_db_rows
        self.bpf_filter = os.getenv("ARC_CAPTURE_FILTER", bpf_filter)

        self._queue = queue.Queue(maxsize=queue_maxsize)
        self._stop_event = threading.Event()
        self._lock = threading.Lock()

        self._sniffer = None
        self._supervisor_thread = None
        self._worker_thread = None

        self._status = STATUS_STOPPED
        self._interface = None
        self._last_error = None
        self._started_at = None
        self._last_packet_at = None
        self._captured_packets = 0
        self._persisted_packets = 0
        self._dropped_packets = 0
        self._restart_attempts = 0
        self._alerts_generated = 0
        self._recent_alert_keys = {}  # (flow_id, category) -> last_ts

    def _set_status(self, status, error=None):
        with self._lock:
            self._status = status
            self._last_error = error

    def _on_packet(self, packet):
        if self._stop_event.is_set():
            return
        try:
            metadata = extract_metadata(packet, data_source="live_capture")
            if metadata is None:
                return

            with self._lock:
                self._captured_packets += 1
                self._last_packet_at = metadata["timestamp"]

            flow_analyzer.process_packet(metadata)

            try:
                self._queue.put_nowait(metadata)
            except queue.Full:
                with self._lock:
                    self._dropped_packets += 1
        except Exception as exc:
            logger.debug("Packet processing error: %s", exc)

    def _run_batch_worker(self):
        """Drain metadata queue in batches and run periodic detection/pruning."""
        batch = []
        last_flush = time.monotonic()
        last_detection = time.monotonic()
        last_prune = time.monotonic()

        while not self._stop_event.is_set() or not self._queue.empty():
            timeout = max(0.05, self.flush_interval_sec - (time.monotonic() - last_flush))
            try:
                item = self._queue.get(timeout=timeout)
                batch.append(item)
            except queue.Empty:
                pass

            now = time.monotonic()
            should_flush = (
                len(batch) >= self.batch_size
                or (batch and (now - last_flush) >= self.flush_interval_sec)
                or (batch and self._stop_event.is_set())
            )
            if should_flush:
                self._flush_batch(batch)
                batch = []
                last_flush = now

            if not self._stop_event.is_set() and (now - last_detection) >= self.detection_interval_sec:
                self._evaluate_indicators()
                last_detection = now

            if not self._stop_event.is_set() and (now - last_prune) >= self.prune_interval_sec:
                try:
                    removed = prune_old_traffic(self.max_db_rows)
                    if removed > 0:
                        logger.info("Pruned %d old traffic rows to bound storage", removed)
                except Exception as exc:
                    logger.warning("Database pruning error: %s", exc)
                last_prune = now

        if batch:
            self._flush_batch(batch)

    def _flush_batch(self, batch):
        try:
            inserted = add_traffic_batch(batch)
            with self._lock:
                self._persisted_packets += inserted
        except Exception as exc:
            logger.error("Failed to persist traffic batch (%d records): %s", len(batch), exc)

    def _evaluate_indicators(self):
        """Run heuristic flow indicators and persist deduplicated alerts."""
        try:
            snapshot = flow_analyzer.get_snapshot()
            indicators = detect_flow_indicators(snapshot)
            if not indicators:
                return

            now = time.time()
            # Seed dedupe cache from recent stored alerts on first run
            if not self._recent_alert_keys:
                for alert in get_alerts(limit=100):
                    key = (alert.get("flow_id"), alert.get("category"))
                    self._recent_alert_keys[key] = now

            for indicator in indicators:
                key = (indicator["flow_id"], indicator["category"])
                last_seen = self._recent_alert_keys.get(key, 0.0)
                # Deduplicate identical indicator within 120s cooldown
                if (now - last_seen) < 120.0:
                    continue

                add_alert(indicator)
                self._recent_alert_keys[key] = now
                with self._lock:
                    self._alerts_generated += 1
                logger.info(
                    "Indicator alert generated: %s (%s) flow=%s",
                    indicator["category"],
                    indicator["severity"],
                    indicator["flow_id"],
                )
        except Exception as exc:
            logger.warning("Indicator detection cycle error: %s", exc)

    def _run_sniffer_supervisor(self):
        """Keep Scapy AsyncSniffer running with automatic backoff recovery."""
        backoff = 2.0
        while not self._stop_event.is_set():
            iface = select_default_interface()
            with self._lock:
                self._interface = iface

            try:
                conf.use_pcap = True
                logger.info(
                    "Starting continuous Scapy capture on interface=%r filter=%r",
                    iface,
                    self.bpf_filter,
                )
                sniffer = AsyncSniffer(
                    iface=iface,
                    filter=self.bpf_filter if self.bpf_filter else None,
                    prn=self._on_packet,
                    store=False,
                    stop_filter=lambda _: self._stop_event.is_set(),
                )
                self._sniffer = sniffer
                sniffer.start()
                self._set_status(STATUS_ACTIVE, None)
                backoff = 2.0

                while not self._stop_event.is_set():
                    if not sniffer.running:
                        raise RuntimeError("Scapy sniffer stopped unexpectedly.")
                    self._stop_event.wait(1.0)

            except Exception as exc:
                if self._stop_event.is_set():
                    break
                msg = f"{type(exc).__name__}: {exc}"
                logger.error("Scapy capture error on %r: %s", iface, msg)
                with self._lock:
                    self._restart_attempts += 1
                self._set_status(STATUS_ERROR, msg)
                self._stop_sniffer_safe()
                self._stop_event.wait(backoff)
                backoff = min(15.0, backoff * 1.5)
            finally:
                self._stop_sniffer_safe()

        self._set_status(STATUS_STOPPED, None)

    def _stop_sniffer_safe(self):
        sniffer = self._sniffer
        self._sniffer = None
        if sniffer is None:
            return
        try:
            if getattr(sniffer, "running", False):
                sniffer.stop(join=False)
            thread = getattr(sniffer, "thread", None)
            if thread is not None and thread.is_alive():
                thread.join(timeout=2.0)
        except Exception as exc:
            logger.debug("Ignoring sniffer stop error: %s", exc)

    def start(self):
        """Start background Scapy capture and batch persistence threads."""
        enabled = os.getenv("ARC_CAPTURE_ENABLED", "true").lower() not in (
            "0",
            "false",
            "no",
        )
        if not enabled:
            logger.info("Scapy capture disabled via ARC_CAPTURE_ENABLED=false")
            self._set_status(STATUS_STOPPED, "Disabled by configuration")
            return

        if self._supervisor_thread and self._supervisor_thread.is_alive():
            return

        self._stop_event.clear()
        with self._lock:
            self._started_at = datetime.now(timezone.utc).isoformat()

        self._worker_thread = threading.Thread(
            target=self._run_batch_worker,
            name="arc-capture-worker",
            daemon=True,
        )
        self._worker_thread.start()

        self._supervisor_thread = threading.Thread(
            target=self._run_sniffer_supervisor,
            name="arc-scapy-supervisor",
            daemon=True,
        )
        self._supervisor_thread.start()

    def stop(self):
        """Gracefully stop Scapy capture and flush queued metadata."""
        logger.info("Shutting down Scapy capture service...")
        self._stop_event.set()
        self._stop_sniffer_safe()

        if self._supervisor_thread and self._supervisor_thread.is_alive():
            self._supervisor_thread.join(timeout=3.0)
        if self._worker_thread and self._worker_thread.is_alive():
            self._worker_thread.join(timeout=4.0)

        self._set_status(STATUS_STOPPED, None)
        logger.info("Scapy capture service stopped.")

    def get_status(self):
        with self._lock:
            return {
                "status": self._status,
                "running": self._status == STATUS_ACTIVE,
                "interface": self._interface,
                "bpf_filter": self.bpf_filter,
                "npcap_enabled": bool(getattr(conf, "use_pcap", False)),
                "started_at": self._started_at,
                "last_packet_at": self._last_packet_at,
                "captured_packets": self._captured_packets,
                "persisted_packets": self._persisted_packets,
                "dropped_packets": self._dropped_packets,
                "queue_depth": self._queue.qsize(),
                "alerts_generated": self._alerts_generated,
                "restart_attempts": self._restart_attempts,
                "last_error": self._last_error,
            }


capture_service = ScapyCaptureService()
