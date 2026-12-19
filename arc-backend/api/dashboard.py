import os

from fastapi import APIRouter

from features.entropy import analyze_traffic_entropy
from features.flow_analyzer import flow_analyzer, summarize_records
from features.iat import analyze_traffic_iat
from features.tls import analyze_tls_metadata
from utils.storage import (
    get_alert_count,
    get_data_source_counts,
    get_latest_agent,
    get_traffic,
    get_traffic_count,
)

router = APIRouter()

ANALYSIS_WINDOW = 500
CAPTURE_ENABLED = os.getenv("ARC_CAPTURE_ENABLED", "true").lower() not in (
    "0",
    "false",
    "no",
)


def _get_local_capture_status():
    if not CAPTURE_ENABLED:
        return None
    try:
        from capture.service import capture_service

        return capture_service.get_status()
    except Exception:
        return None


@router.get("/api/dashboard")
def get_dashboard():
    total_packets_db = get_traffic_count()
    total_alerts_db = get_alert_count()
    recent_traffic = get_traffic(limit=ANALYSIS_WINDOW)
    source_counts = get_data_source_counts()

    entropy = analyze_traffic_entropy(recent_traffic)
    iat = analyze_traffic_iat(recent_traffic)
    tls = analyze_tls_metadata(recent_traffic)

    live_snapshot = flow_analyzer.get_snapshot()
    db_summary = summarize_records(recent_traffic)
    remote_agent = get_latest_agent()
    local_capture = _get_local_capture_status()

    # Priority:
    #   1. In-process Scapy flow_analyzer (local standalone mode)
    #   2. Latest remote Windows agent snapshot (cloud mode)
    #   3. Summary computed directly from stored DB records
    use_local_live = live_snapshot["total_packets_session"] > 0
    use_remote_agent = (
        not use_local_live
        and remote_agent is not None
        and remote_agent.get("flow_metrics") is not None
    )

    if use_local_live:
        flow_metrics = {
            "total_packets": total_packets_db,
            "total_bytes": (
                live_snapshot["total_bytes_session"]
                if live_snapshot["total_bytes_session"] >= db_summary["total_bytes"]
                else db_summary["total_bytes"]
            ),
            "active_flows": live_snapshot["active_flows"],
            "packets_per_second": live_snapshot["packets_per_second"],
            "bytes_per_second": live_snapshot["bytes_per_second"],
            "average_flow_duration": live_snapshot["average_flow_duration"],
            "top_sources": live_snapshot["top_sources"],
            "top_destinations": live_snapshot["top_destinations"],
        }
        protocol_distribution = live_snapshot["protocol_distribution"]
    elif use_remote_agent:
        rfm = remote_agent["flow_metrics"]
        flow_metrics = {
            "total_packets": total_packets_db,
            "total_bytes": max(int(rfm.get("total_bytes") or 0), db_summary["total_bytes"]),
            "active_flows": int(rfm.get("active_flows") or db_summary["active_flows"]),
            "packets_per_second": float(rfm.get("packets_per_second") or 0.0),
            "bytes_per_second": float(rfm.get("bytes_per_second") or 0.0),
            "average_flow_duration": float(rfm.get("average_flow_duration") or 0.0),
            "top_sources": rfm.get("top_sources") or db_summary["top_sources"],
            "top_destinations": rfm.get("top_destinations") or db_summary["top_destinations"],
        }
        protocol_distribution = (
            remote_agent.get("protocol_distribution")
            or db_summary["protocol_distribution"]
        )
    else:
        flow_metrics = db_summary
        protocol_distribution = db_summary["protocol_distribution"]

    if local_capture and local_capture.get("running"):
        capture_status = local_capture
    elif remote_agent is not None:
        capture_status = remote_agent
    elif local_capture is not None:
        capture_status = local_capture
    else:
        capture_status = {
            "status": "Agent Disconnected",
            "running": False,
            "interface": None,
            "bpf_filter": "ip",
            "npcap_enabled": False,
            "started_at": None,
            "last_packet_at": None,
            "captured_packets": 0,
            "persisted_packets": 0,
            "dropped_packets": 0,
            "queue_depth": 0,
            "pending_queue_size": 0,
            "alerts_generated": 0,
            "restart_attempts": 0,
            "last_error": None,
        }

    return {
        "total_packets": total_packets_db,
        "total_alerts": total_alerts_db,
        "entropy": entropy,
        "iat": iat,
        "tls": {
            "total_tls_connections": tls["total_tls_connections"]
        },
        "flow_metrics": flow_metrics,
        "protocol_distribution": protocol_distribution,
        "data_sources": source_counts,
        "capture": capture_status,
    }
