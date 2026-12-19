from collections import Counter, deque
import threading
import time

from features.entropy import analyze_traffic_entropy
from features.iat import analyze_traffic_iat


class FlowAnalyzer:
    """Thread-safe real-time network flow analyzer.

    Maintains bounded in-memory flow state and rolling rate windows while
    reusing ARC's existing entropy and inter-arrival time analyzers.
    """

    def __init__(
        self,
        flow_timeout_sec=120.0,
        rate_window_sec=10.0,
        max_flows=5000,
        recent_packets_limit=1000,
    ):
        self.flow_timeout_sec = flow_timeout_sec
        self.rate_window_sec = rate_window_sec
        self.max_flows = max_flows

        self._lock = threading.Lock()
        self._flows = {}
        self._total_packets = 0
        self._total_bytes = 0
        self._protocol_counts = Counter()
        self._src_counts = Counter()
        self._dst_counts = Counter()
        self._rate_samples = deque()  # (epoch, size)
        self._recent_packets = deque(maxlen=recent_packets_limit)

        # Rolling window trackers for heuristic indicators (per src_ip)
        self._src_ports_seen = {}   # (src_ip, dst_ip) -> {port: last_ts}
        self._src_dns_events = {}   # src_ip -> deque of (epoch, size)
        self._src_pkt_times = {}    # src_ip -> deque of epoch

    def process_packet(self, metadata):
        """Update flow state, protocol counts, and rolling telemetry."""
        ts = float(metadata.get("timestamp_epoch") or time.time())
        size = int(metadata.get("packet_size") or 0)
        protocol = str(metadata.get("protocol") or "OTHER").upper()
        src_ip = str(metadata.get("src_ip") or "")
        dst_ip = str(metadata.get("dst_ip") or "")
        src_port = metadata.get("src_port")
        dst_port = metadata.get("dst_port")
        flow_id = str(metadata.get("flow_id") or f"{src_ip}-{dst_ip}-{protocol}")
        tcp_flags = metadata.get("tcp_flags")
        is_dns = bool(metadata.get("is_dns", False))

        with self._lock:
            self._total_packets += 1
            self._total_bytes += size
            self._protocol_counts[protocol] += 1
            if src_ip:
                self._src_counts[src_ip] += 1
            if dst_ip:
                self._dst_counts[dst_ip] += 1

            self._rate_samples.append((ts, size))
            self._recent_packets.append(metadata)

            # Update per-flow record
            flow = self._flows.get(flow_id)
            if flow is None:
                flow = {
                    "flow_id": flow_id,
                    "src_ip": src_ip,
                    "dst_ip": dst_ip,
                    "src_port": src_port,
                    "dst_port": dst_port,
                    "protocol": protocol,
                    "packets": 0,
                    "bytes": 0,
                    "start_ts": ts,
                    "last_ts": ts,
                    "duration": 0.0,
                    "tcp_flags": set(),
                    "is_dns": is_dns,
                    "ttl": metadata.get("ttl"),
                    "data_source": metadata.get("data_source", "live_capture"),
                    "timestamp": metadata.get("timestamp"),
                }
                self._flows[flow_id] = flow

            flow["packets"] += 1
            flow["bytes"] += size
            if ts < flow["start_ts"]:
                flow["start_ts"] = ts
            if ts > flow["last_ts"]:
                flow["last_ts"] = ts
            flow["duration"] = round(max(0.0, flow["last_ts"] - flow["start_ts"]), 4)
            flow["timestamp"] = metadata.get("timestamp") or flow["timestamp"]
            if tcp_flags:
                flow["tcp_flags"].add(str(tcp_flags))
            if is_dns:
                flow["is_dns"] = True

            # Rolling heuristic trackers (bounded per window)
            # For port-scan tracking, avoid false positives from TCP reply packets
            # hitting ephemeral client ports: count SYN (no ACK) for TCP, or
            # non-ephemeral destination ports (< 49152) for UDP.
            if src_ip and dst_ip and dst_port is not None:
                port_num = int(dst_port)
                is_scan_candidate = False
                if protocol == "TCP":
                    flags_str = str(tcp_flags or "")
                    if "S" in flags_str and "A" not in flags_str:
                        is_scan_candidate = True
                elif protocol == "UDP" and port_num < 49152 and src_port != 53:
                    is_scan_candidate = True

                if is_scan_candidate:
                    pair_key = (src_ip, dst_ip)
                    ports_map = self._src_ports_seen.setdefault(pair_key, {})
                    ports_map[port_num] = ts

            if src_ip:
                pkt_q = self._src_pkt_times.setdefault(src_ip, deque(maxlen=5000))
                pkt_q.append(ts)

                if is_dns:
                    dns_q = self._src_dns_events.setdefault(src_ip, deque(maxlen=500))
                    dns_q.append((ts, size))

            # Evict stale state occasionally
            if self._total_packets % 200 == 0 or len(self._flows) > self.max_flows:
                self._prune_locked(ts)

    def _prune_locked(self, now_ts):
        flow_cutoff = now_ts - self.flow_timeout_sec
        rate_cutoff = now_ts - self.rate_window_sec
        scan_cutoff = now_ts - 60.0

        stale_flows = [
            fid for fid, f in self._flows.items() if f["last_ts"] < flow_cutoff
        ]
        for fid in stale_flows:
            del self._flows[fid]

        # Enforce hard cap on flow table
        if len(self._flows) > self.max_flows:
            oldest = sorted(
                self._flows.items(), key=lambda kv: kv[1]["last_ts"]
            )[: len(self._flows) - self.max_flows]
            for fid, _ in oldest:
                del self._flows[fid]

        while self._rate_samples and self._rate_samples[0][0] < rate_cutoff:
            self._rate_samples.popleft()

        # Prune scan/DNS/flood trackers
        for key in list(self._src_ports_seen.keys()):
            ports_map = {
                p: t for p, t in self._src_ports_seen[key].items() if t >= scan_cutoff
            }
            if ports_map:
                self._src_ports_seen[key] = ports_map
            else:
                del self._src_ports_seen[key]

        for src in list(self._src_pkt_times.keys()):
            q = self._src_pkt_times[src]
            while q and q[0] < rate_cutoff:
                q.popleft()
            if not q:
                del self._src_pkt_times[src]

        for src in list(self._src_dns_events.keys()):
            q = self._src_dns_events[src]
            while q and q[0][0] < scan_cutoff:
                q.popleft()
            if not q:
                del self._src_dns_events[src]

    def get_snapshot(self, now_ts=None):
        """Return a thread-safe snapshot of flow metrics, rates, and heuristics."""
        now_ts = float(now_ts or time.time())
        with self._lock:
            self._prune_locked(now_ts)

            window_packets = len(self._rate_samples)
            window_bytes = sum(s for _, s in self._rate_samples)
            pps = round(window_packets / self.rate_window_sec, 2)
            bps = round(window_bytes / self.rate_window_sec, 2)

            active_flows_list = []
            for flow in self._flows.values():
                active_flows_list.append({
                    **flow,
                    "tcp_flags": sorted(flow["tcp_flags"]),
                })

            avg_duration = (
                round(
                    sum(f["duration"] for f in active_flows_list)
                    / len(active_flows_list),
                    4,
                )
                if active_flows_list
                else 0.0
            )

            # Collect heuristic inputs
            port_scans = [
                {
                    "src_ip": src,
                    "dst_ip": dst,
                    "unique_ports": len(ports_map),
                    "sample_ports": sorted(ports_map.keys())[:10],
                }
                for (src, dst), ports_map in self._src_ports_seen.items()
            ]
            src_rates = [
                {
                    "src_ip": src,
                    "packets_in_window": len(q),
                    "pps": round(len(q) / self.rate_window_sec, 2),
                }
                for src, q in self._src_pkt_times.items()
            ]
            dns_activity = [
                {
                    "src_ip": src,
                    "dns_packets": len(q),
                    "max_dns_size": max((sz for _, sz in q), default=0),
                }
                for src, q in self._src_dns_events.items()
            ]

            recent_list = list(self._recent_packets)

            return {
                "total_packets_session": self._total_packets,
                "total_bytes_session": self._total_bytes,
                "active_flows": len(active_flows_list),
                "average_flow_duration": avg_duration,
                "packets_per_second": pps,
                "bytes_per_second": bps,
                "protocol_distribution": dict(self._protocol_counts),
                "top_sources": [
                    {"ip": ip, "packets": cnt}
                    for ip, cnt in self._src_counts.most_common(5)
                ],
                "top_destinations": [
                    {"ip": ip, "packets": cnt}
                    for ip, cnt in self._dst_counts.most_common(5)
                ],
                "flows": active_flows_list,
                "port_scans": port_scans,
                "src_rates": src_rates,
                "dns_activity": dns_activity,
                "recent_packets": recent_list,
            }

    def analyze_recent(self):
        """Reuse existing entropy and IAT analyzers on the live recent buffer."""
        with self._lock:
            records = list(self._recent_packets)
        return {
            "entropy": analyze_traffic_entropy(records),
            "iat": analyze_traffic_iat(records),
        }


# Singleton analyzer reused by Scapy capture service and FastAPI endpoints
flow_analyzer = FlowAnalyzer()


def summarize_records(records):
    """Compute flow summary metrics directly from SQLite traffic records."""
    if not records:
        return {
            "total_packets": 0,
            "total_bytes": 0,
            "active_flows": 0,
            "protocol_distribution": {},
            "packets_per_second": 0.0,
            "bytes_per_second": 0.0,
            "average_flow_duration": 0.0,
            "top_sources": [],
            "top_destinations": [],
        }

    total_bytes = 0
    protocol_counts = Counter()
    src_counts = Counter()
    dst_counts = Counter()
    flow_bounds = {}

    for rec in records:
        size = int(rec.get("packet_size") or 0)
        total_bytes += size
        proto = str(rec.get("protocol") or "OTHER").upper()
        protocol_counts[proto] += 1

        src = rec.get("src_ip")
        dst = rec.get("dst_ip")
        if src:
            src_counts[src] += 1
        if dst:
            dst_counts[dst] += 1

        fid = rec.get("flow_id")
        ts = float(rec.get("timestamp_epoch") or 0.0)
        if fid:
            bounds = flow_bounds.get(fid)
            if bounds is None:
                flow_bounds[fid] = [ts, ts]
            else:
                if ts < bounds[0]:
                    bounds[0] = ts
                if ts > bounds[1]:
                    bounds[1] = ts

    durations = [max(0.0, hi - lo) for lo, hi in flow_bounds.values()]
    avg_duration = round(sum(durations) / len(durations), 4) if durations else 0.0

    timestamps = [float(r.get("timestamp_epoch") or 0.0) for r in records if r.get("timestamp_epoch")]
    span = max(1.0, (max(timestamps) - min(timestamps))) if len(timestamps) >= 2 else 1.0

    return {
        "total_packets": len(records),
        "total_bytes": total_bytes,
        "active_flows": len(flow_bounds),
        "protocol_distribution": dict(protocol_counts),
        "packets_per_second": round(len(records) / span, 2),
        "bytes_per_second": round(total_bytes / span, 2),
        "average_flow_duration": avg_duration,
        "top_sources": [{"ip": ip, "packets": c} for ip, c in src_counts.most_common(5)],
        "top_destinations": [{"ip": ip, "packets": c} for ip, c in dst_counts.most_common(5)],
    }
