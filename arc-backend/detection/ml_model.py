from datetime import datetime, timezone
import numpy as np
from sklearn.ensemble import IsolationForest


# Heuristic thresholds (indicators only — never confirmed attacks)
PORT_SCAN_UNIQUE_PORTS_THRESHOLD = 12
TRAFFIC_FLOOD_PPS_THRESHOLD = 100.0
UNUSUAL_DNS_COUNT_THRESHOLD = 30
UNUSUAL_DNS_SIZE_THRESHOLD = 512
LARGE_PACKET_BYTES_THRESHOLD = 50000
LARGE_FLOW_BYTES_THRESHOLD = 5 * 1024 * 1024  # 5 MB


def prepare_features(records):
    """
    Convert network metadata into numerical ML features.
    """

    features = []

    for record in records:
        protocol = record.get("protocol", "OTHER")

        protocol_value = {
            "TCP": 1,
            "UDP": 2,
            "ICMP": 3
        }.get(protocol, 0)

        features.append([
            float(record.get("packet_size") or 0),
            float(record.get("src_port") or 0),
            float(record.get("dst_port") or 0),
            float(record.get("ttl") or 0),
            protocol_value,
            int(bool(record.get("is_dns", False)))
        ])

    return np.array(features, dtype=float)


def detect_anomalies(records):
    """
    Detect unusual network traffic using Isolation Forest.
    """

    if len(records) < 5:
        return {
            "message": "At least 5 records are required for anomaly detection.",
            "results": []
        }

    features = prepare_features(records)

    model = IsolationForest(
        n_estimators=100,
        contamination="auto",
        random_state=42
    )

    predictions = model.fit_predict(features)
    scores = model.decision_function(features)

    results = []

    for record, prediction, score in zip(
        records, predictions, scores
    ):
        results.append({
            **record,
            "is_anomaly": bool(prediction == -1),
            "anomaly_score": round(float(score), 4)
        })

    return {
        "total_records": len(records),
        "anomalies_detected": sum(
            result["is_anomaly"] for result in results
        ),
        "results": results
    }


def classify_threat(record):
    """
    Rule-based heuristic threat indicator classification.
    Indicators highlight suspicious patterns for analyst review
    and are NOT confirmed attacks.
    """

    if not record.get("is_anomaly", False):
        return {
            "category": "Normal",
            "severity": "Low",
            "explanation": "No significant anomaly detected."
        }

    packet_size = record.get("packet_size", 0)
    dst_port = record.get("dst_port")
    is_dns = record.get("is_dns", False)

    if packet_size > LARGE_PACKET_BYTES_THRESHOLD:
        return {
            "category": "Large Data Transfer Indicator",
            "severity": "High",
            "explanation": (
                f"Heuristic indicator: unusually large packet size "
                f"({packet_size} bytes) deviated from baseline."
            )
        }

    if is_dns:
        return {
            "category": "Unusual DNS Activity Indicator",
            "severity": "Medium",
            "explanation": (
                "Heuristic indicator: anomalous DNS-related packet "
                "detected relative to baseline traffic."
            )
        }

    if dst_port in (22, 23, 3389):
        return {
            "category": "Suspicious Remote Access Indicator",
            "severity": "Medium",
            "explanation": (
                f"Heuristic indicator: anomalous traffic targeting "
                f"remote-access port {dst_port}."
            )
        }

    return {
        "category": "Unusual Network Traffic Indicator",
        "severity": "Medium",
        "explanation": (
            "Heuristic indicator: traffic metadata deviates from "
            "the Isolation Forest baseline."
        )
    }


def detect_flow_indicators(snapshot):
    """Evaluate real-time flow analyzer snapshot for heuristic indicators.

    Detects:
      - Port scan indicators (many unique dst ports per src -> dst within 60s)
      - Traffic flood indicators (high rolling PPS per source IP)
      - Unusual DNS activity indicators (high DNS query volume / large payload)
      - Large data transfer indicators (high total bytes in a single flow)

    Returns alert dicts ready for deduplication and persistence.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    indicators = []

    # 1. Port scanning indicator
    for scan in snapshot.get("port_scans", []):
        unique_ports = scan.get("unique_ports", 0)
        if unique_ports >= PORT_SCAN_UNIQUE_PORTS_THRESHOLD:
            src_ip = scan["src_ip"]
            dst_ip = scan["dst_ip"]
            indicators.append({
                "flow_id": f"scan-{src_ip}->{dst_ip}",
                "src_ip": src_ip,
                "dst_ip": dst_ip,
                "category": "Port Scan Indicator",
                "severity": "High" if unique_ports >= 25 else "Medium",
                "timestamp": now_iso,
                "anomaly_score": None,
                "explanation": (
                    f"Heuristic indicator: {src_ip} contacted {unique_ports} "
                    f"distinct destination ports on {dst_ip} within 60s "
                    f"(sample: {scan.get('sample_ports', [])[:6]}). "
                    f"Requires analyst verification."
                ),
                "status": "New",
                "data_source": "live_capture",
            })

    # 2. Traffic flood indicator
    for rate in snapshot.get("src_rates", []):
        pps = rate.get("pps", 0.0)
        if pps >= TRAFFIC_FLOOD_PPS_THRESHOLD:
            src_ip = rate["src_ip"]
            indicators.append({
                "flow_id": f"flood-{src_ip}",
                "src_ip": src_ip,
                "dst_ip": "multiple",
                "category": "Traffic Flood Indicator",
                "severity": "High" if pps >= 250 else "Medium",
                "timestamp": now_iso,
                "anomaly_score": None,
                "explanation": (
                    f"Heuristic indicator: elevated packet rate of {pps} pps "
                    f"({rate.get('packets_in_window', 0)} packets in rolling window) "
                    f"observed from {src_ip}. May reflect normal burst or flood."
                ),
                "status": "New",
                "data_source": "live_capture",
            })

    # 3. Unusual DNS activity indicator
    for dns in snapshot.get("dns_activity", []):
        dns_count = dns.get("dns_packets", 0)
        max_size = dns.get("max_dns_size", 0)
        if dns_count >= UNUSUAL_DNS_COUNT_THRESHOLD or max_size > UNUSUAL_DNS_SIZE_THRESHOLD:
            src_ip = dns["src_ip"]
            indicators.append({
                "flow_id": f"dns-{src_ip}",
                "src_ip": src_ip,
                "dst_ip": "dns-resolver",
                "category": "Unusual DNS Activity Indicator",
                "severity": "Medium",
                "timestamp": now_iso,
                "anomaly_score": None,
                "explanation": (
                    f"Heuristic indicator: {dns_count} DNS packets "
                    f"(max {max_size} bytes) observed from {src_ip} within 60s. "
                    f"Not a confirmed attack."
                ),
                "status": "New",
                "data_source": "live_capture",
            })

    # 4. Large data transfer indicator
    for flow in snapshot.get("flows", []):
        flow_bytes = int(flow.get("bytes") or 0)
        if flow_bytes >= LARGE_FLOW_BYTES_THRESHOLD:
            mb = round(flow_bytes / (1024 * 1024), 2)
            indicators.append({
                "flow_id": flow["flow_id"],
                "src_ip": flow.get("src_ip"),
                "dst_ip": flow.get("dst_ip"),
                "category": "Large Data Transfer Indicator",
                "severity": "Medium",
                "timestamp": now_iso,
                "anomaly_score": None,
                "explanation": (
                    f"Heuristic indicator: flow transferred {mb} MB "
                    f"({flow.get('packets', 0)} packets) over "
                    f"{flow.get('duration', 0)}s. Verify expected bulk transfer."
                ),
                "status": "New",
                "data_source": flow.get("data_source", "live_capture"),
            })

    return indicators
