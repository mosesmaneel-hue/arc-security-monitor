from fastapi import APIRouter, Query

from detection.ml_model import classify_threat, detect_anomalies, detect_flow_indicators
from features.entropy import analyze_traffic_entropy
from features.flow_analyzer import flow_analyzer
from utils.storage import get_traffic

router = APIRouter()

ANALYSIS_WINDOW = 500


@router.get("/api/threats")
def get_threats(limit: int = Query(default=ANALYSIS_WINDOW, ge=1, le=2000)):
    records = get_traffic(limit=limit)

    threats = []
    message = None

    detection = detect_anomalies(records)
    if not detection.get("results"):
        message = detection.get("message", "No threats detected.")
    else:
        for record in detection["results"]:
            if record["is_anomaly"]:
                classification = classify_threat(record)
                threats.append({
                    **record,
                    **classification,
                })

    # Merge real-time flow heuristic indicators (port scan, flood, DNS, large transfer)
    snapshot = flow_analyzer.get_snapshot()
    indicators = detect_flow_indicators(snapshot)
    for idx, ind in enumerate(indicators):
        threats.append({
            "id": -1 - idx,
            "timestamp": ind["timestamp"],
            "timestamp_epoch": 0.0,
            "src_ip": ind.get("src_ip") or "",
            "dst_ip": ind.get("dst_ip") or "",
            "src_port": None,
            "dst_port": None,
            "protocol": "FLOW",
            "packet_size": 0,
            "ttl": 0,
            "tcp_flags": None,
            "flow_id": ind["flow_id"],
            "is_dns": "DNS" in ind["category"],
            "tls_handshake_type": None,
            "tls_version": None,
            "ja3_string": None,
            "ja3_hash": None,
            "data_source": ind.get("data_source", "live_capture"),
            "is_anomaly": True,
            "anomaly_score": 0.0,
            "category": ind["category"],
            "severity": ind["severity"],
            "explanation": ind["explanation"],
        })

    # Return newest anomalies first, bounded so UI remains snappy
    threats = threats[-200:]
    threats.reverse()

    result = {
        "total_threats": len(threats),
        "threats": threats,
    }
    if message and not threats:
        result["message"] = message
    return result


@router.get("/api/entropy")
def get_entropy_data(limit: int = Query(default=ANALYSIS_WINDOW, ge=1, le=5000)):
    records = get_traffic(limit=limit)

    return analyze_traffic_entropy(records)
