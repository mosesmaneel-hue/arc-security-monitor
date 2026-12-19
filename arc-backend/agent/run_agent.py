"""Standalone Windows 11 Scapy Monitoring Agent for ARC Security Monitor.

Runs independently of the browser and cloud hosting platform.
Captures metadata only (no payloads), performs flow analysis and heuristic
threat detection locally, buffers records in a durable SQLite offline queue,
and syncs securely to the cloud FastAPI backend over HTTPS.

Usage (from arc-backend/):
    python -m agent.run_agent

Environment variables:
    ARC_CLOUD_URL          Target cloud FastAPI URL (default: http://127.0.0.1:8000)
    ARC_AGENT_ID           Unique identifier for this laptop (default: hostname)
    ARC_AGENT_API_KEY      Bearer token matching cloud ARC_AGENT_KEY_HASH / ARC_AGENT_API_KEY
    ARC_CAPTURE_IFACE      Optional Scapy interface override (auto-selects active NIC)
    ARC_CAPTURE_FILTER     BPF filter (default: ip)
    ARC_SYNC_INTERVAL_SEC  Upload interval in seconds (default: 3)
    ARC_HEARTBEAT_SEC      Heartbeat interval in seconds (default: 10)
"""

from datetime import datetime, timezone
import logging
import os
import queue
import signal
import socket
import sys
import threading
import time
import urllib.parse
import uuid

from scapy.all import AsyncSniffer, conf

from agent.queue_store import OfflineQueueStore
from agent.sync_client import CloudSyncClient
from capture.metadata import extract_metadata
from capture.service import (
    STATUS_ACTIVE,
    STATUS_ERROR,
    STATUS_STOPPED,
    select_default_interface,
)
from detection.ml_model import detect_flow_indicators
from features.flow_analyzer import FlowAnalyzer

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logging.getLogger("scapy.runtime").setLevel(logging.ERROR)
logging.getLogger("scapy.loading").setLevel(logging.ERROR)
logger = logging.getLogger("arc.agent")


def _load_dotenv_if_present():
    env_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env")
    if not os.path.isfile(env_path):
        return
    try:
        with open(env_path, "r", encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    except Exception as exc:
        logger.debug("Ignoring .env read error: %s", exc)


class WindowsMonitoringAgent:
    def __init__(self):
        self.hostname = socket.gethostname()
        self.agent_id = os.getenv("ARC_AGENT_ID", "").strip() or f"win-{self.hostname.lower()}"
        self.cloud_url = os.getenv("ARC_CLOUD_URL", "http://127.0.0.1:8000").strip()
        self.api_key = os.getenv("ARC_AGENT_API_KEY", "").strip()
        self.bpf_filter = os.getenv("ARC_CAPTURE_FILTER", "ip").strip()
        self.sync_interval = float(os.getenv("ARC_SYNC_INTERVAL_SEC", "3.0"))
        self.heartbeat_interval = float(os.getenv("ARC_HEARTBEAT_SEC", "10.0"))
        self.detection_interval = float(os.getenv("ARC_DETECTION_SEC", "5.0"))

        self.flow_analyzer = FlowAnalyzer()
        self.queue_store = OfflineQueueStore(
            db_path=os.getenv("ARC_AGENT_QUEUE_DB") or None
        )
        self.sync_client = CloudSyncClient(
            base_url=self.cloud_url,
            api_key=self.api_key,
            agent_id=self.agent_id,
        )

        self._cloud_host = urllib.parse.urlparse(self.cloud_url).hostname or ""
        self._cloud_ips = self._resolve_cloud_ips()
        self._last_dns_refresh = time.monotonic()

        self._mem_queue = queue.Queue(maxsize=10000)
        self._stop_event = threading.Event()
        self._lock = threading.Lock()
        self._sniffer = None

        self._status = STATUS_STOPPED
        self._interface = None
        self._last_error = None
        self._started_at = datetime.now(timezone.utc).isoformat()
        self._last_packet_at = None
        self._captured_packets = 0
        self._synced_packets = 0
        self._dropped_packets = 0
        self._alerts_generated = 0
        self._recent_alert_keys = {}

    def _resolve_cloud_ips(self):
        if not self._cloud_host or self._cloud_host in ("127.0.0.1", "localhost"):
            return set()
        try:
            infos = socket.getaddrinfo(self._cloud_host, None, socket.AF_INET)
            return {info[4][0] for info in infos if info[4]}
        except Exception:
            return set()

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

            # Exclude the agent's own outbound HTTPS telemetry to the cloud backend
            # so uploading batches does not trigger a self-capture feedback loop.
            if self._cloud_ips and (
                metadata["src_ip"] in self._cloud_ips
                or metadata["dst_ip"] in self._cloud_ips
            ):
                return

            metadata["event_uuid"] = str(uuid.uuid4())
            metadata["agent_id"] = self.agent_id

            with self._lock:
                self._captured_packets += 1
                self._last_packet_at = metadata["timestamp"]

            self.flow_analyzer.process_packet(metadata)

            try:
                self._mem_queue.put_nowait(metadata)
            except queue.Full:
                with self._lock:
                    self._dropped_packets += 1
        except Exception as exc:
            logger.debug("Packet extraction error: %s", exc)

    def _build_flow_metrics(self, snapshot):
        return {
            "total_packets": snapshot["total_packets_session"],
            "total_bytes": snapshot["total_bytes_session"],
            "active_flows": snapshot["active_flows"],
            "packets_per_second": snapshot["packets_per_second"],
            "bytes_per_second": snapshot["bytes_per_second"],
            "average_flow_duration": snapshot["average_flow_duration"],
            "top_sources": snapshot["top_sources"],
            "top_destinations": snapshot["top_destinations"],
        }

    def _run_local_queue_and_detection(self):
        """Flush in-memory packet metadata to durable SQLite queue & run detection."""
        batch = []
        last_flush = time.monotonic()
        last_detection = time.monotonic()

        while not self._stop_event.is_set() or not self._mem_queue.empty():
            try:
                item = self._mem_queue.get(timeout=0.25)
                batch.append(item)
            except queue.Empty:
                pass

            now = time.monotonic()
            if len(batch) >= 100 or (batch and now - last_flush >= 0.5) or (batch and self._stop_event.is_set()):
                self.queue_store.enqueue_traffic_batch(batch)
                batch = []
                last_flush = now

            if not self._stop_event.is_set() and (now - last_detection) >= self.detection_interval:
                self._evaluate_indicators()
                last_detection = now

        if batch:
            self.queue_store.enqueue_traffic_batch(batch)

    def _evaluate_indicators(self):
        snapshot = self.flow_analyzer.get_snapshot()
        indicators = detect_flow_indicators(snapshot)
        if not indicators:
            return

        now = time.time()
        for ind in indicators:
            key = (ind["flow_id"], ind["category"])
            if now - self._recent_alert_keys.get(key, 0.0) < 120.0:
                continue

            ind["event_uuid"] = str(uuid.uuid4())
            ind["agent_id"] = self.agent_id
            self.queue_store.enqueue_alert(ind)
            self._recent_alert_keys[key] = now
            with self._lock:
                self._alerts_generated += 1
            logger.info(
                "Queued heuristic alert: %s (%s) flow=%s",
                ind["category"],
                ind["severity"],
                ind["flow_id"],
            )

    def _run_sync_loop(self):
        """Continuously upload queued batches + heartbeats with offline backoff."""
        backoff = 2.0
        last_heartbeat = 0.0

        while not self._stop_event.is_set():
            now_mono = time.monotonic()
            if (now_mono - self._last_dns_refresh) >= 300.0:
                refreshed = self._resolve_cloud_ips()
                if refreshed:
                    self._cloud_ips = refreshed
                self._last_dns_refresh = now_mono

            counts = self.queue_store.get_counts()
            snapshot = self.flow_analyzer.get_snapshot()
            flow_metrics = self._build_flow_metrics(snapshot)
            proto_dist = snapshot["protocol_distribution"]

            with self._lock:
                status = self._status
                iface = self._interface
                captured = self._captured_packets
                synced = self._synced_packets
                dropped = self._dropped_packets
                alerts_gen = self._alerts_generated
                last_pkt_at = self._last_packet_at
                last_err = self._last_error

            try:
                # 1. Send periodic heartbeat
                if (now_mono - last_heartbeat) >= self.heartbeat_interval:
                    self.sync_client.send_heartbeat({
                        "hostname": self.hostname,
                        "interface": iface,
                        "bpf_filter": self.bpf_filter,
                        "npcap_enabled": bool(getattr(conf, "use_pcap", False)),
                        "capture_status": status,
                        "captured_packets": captured,
                        "persisted_packets": synced,
                        "dropped_packets": dropped,
                        "pending_queue_size": counts["total"],
                        "alerts_generated": alerts_gen,
                        "started_at": self._started_at,
                        "last_packet_at": last_pkt_at,
                        "last_error": last_err,
                        "flow_metrics": flow_metrics,
                        "protocol_distribution": proto_dist,
                    })
                    last_heartbeat = now_mono

                # 2. Drain pending traffic & alerts in batches
                pending_t = self.queue_store.fetch_pending_traffic(limit=500)
                pending_a = self.queue_store.fetch_pending_alerts(limit=50)

                if pending_t or pending_a:
                    t_ids = [item[0] for item in pending_t]
                    t_rows = [item[1] for item in pending_t]
                    a_ids = [item[0] for item in pending_a]
                    a_rows = [item[1] for item in pending_a]

                    try:
                        resp = self.sync_client.send_batch(
                            traffic=t_rows,
                            alerts=a_rows,
                            flow_metrics=flow_metrics,
                            protocol_distribution=proto_dist,
                            hostname=self.hostname,
                            interface=iface,
                            capture_status=status,
                            pending_queue_size=max(0, counts["total"] - len(t_rows) - len(a_rows)),
                        )
                        self.queue_store.delete_traffic_ids(t_ids)
                        self.queue_store.delete_alert_ids(a_ids)
                        with self._lock:
                            self._synced_packets += len(t_rows)
                        logger.info(
                            "Synced batch: %d traffic (%d new), %d alerts (%d new), remaining=%d",
                            len(t_rows),
                            resp.get("inserted_traffic", 0),
                            len(a_rows),
                            resp.get("inserted_alerts", 0),
                            self.queue_store.get_counts()["total"],
                        )
                        backoff = 2.0
                        # If a backlog exists, drain quickly without waiting full interval
                        if counts["total"] > len(t_rows):
                            self._stop_event.wait(0.2)
                            continue
                    except Exception:
                        self.queue_store.increment_retries(t_ids, a_ids)
                        raise

                backoff = 2.0
                self._stop_event.wait(self.sync_interval)

            except Exception as exc:
                logger.warning(
                    "Cloud sync offline/retrying in %.1fs (queued=%d): %s",
                    backoff,
                    counts["total"],
                    exc,
                )
                self._stop_event.wait(backoff)
                backoff = min(60.0, backoff * 1.8)

    def _run_sniffer_supervisor(self):
        backoff = 2.0
        while not self._stop_event.is_set():
            iface = select_default_interface()
            with self._lock:
                self._interface = iface

            try:
                conf.use_pcap = True
                logger.info(
                    "Agent %s starting Scapy capture on iface=%r filter=%r -> cloud=%s",
                    self.agent_id,
                    iface,
                    self.bpf_filter,
                    self.cloud_url,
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
                logger.error("Capture error on %r: %s", iface, msg)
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
        except Exception:
            pass

    def run(self):
        t_queue = threading.Thread(target=self._run_local_queue_and_detection, name="arc-agent-queue", daemon=True)
        t_sync = threading.Thread(target=self._run_sync_loop, name="arc-agent-sync", daemon=True)
        t_sniff = threading.Thread(target=self._run_sniffer_supervisor, name="arc-agent-sniff", daemon=True)

        t_queue.start()
        t_sync.start()
        t_sniff.start()

        try:
            while not self._stop_event.is_set():
                time.sleep(0.5)
        except KeyboardInterrupt:
            pass
        finally:
            self.stop()
            t_sniff.join(timeout=3.0)
            t_queue.join(timeout=4.0)
            t_sync.join(timeout=2.0)

    def stop(self):
        if self._stop_event.is_set():
            return
        logger.info("Stopping ARC Windows Monitoring Agent...")
        self._stop_event.set()
        self._stop_sniffer_safe()
        self._set_status(STATUS_STOPPED, None)


def main():
    _load_dotenv_if_present()
    agent = WindowsMonitoringAgent()

    def _handle_sig(_sig, _frame):
        agent.stop()

    signal.signal(signal.SIGINT, _handle_sig)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_sig)

    agent.run()
    sys.exit(0)


if __name__ == "__main__":
    main()
