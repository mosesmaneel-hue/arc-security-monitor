from datetime import datetime, timezone

from fastapi import APIRouter, Query

from detection.ml_model import classify_threat, detect_anomalies, detect_flow_indicators
from features.flow_analyzer import flow_analyzer
from utils.storage import add_alert, get_alert_count, get_alerts, get_traffic

router = APIRouter()


@router.get("/api/alerts")
def get_alert_data(limit: int = Query(default=200, ge=1, le=1000)):
    alerts = get_alerts(limit=limit)

    return {
        "total_alerts": get_alert_count(),
        "alerts": alerts,
    }


@router.post("/api/alerts/generate")
def generate_alerts():
    records = get_traffic(limit=500)
    existing_alerts = get_alerts(limit=500)

    existing_keys = {
        (alert.get("flow_id"), alert.get("category"))
        for alert in existing_alerts
    }

    new_alerts = []
    message = "Alert generation completed."

    # 1. Existing Isolation Forest detection on recent traffic records
    detection = detect_anomalies(records)
    if not detection.get("results"):
        message = detection.get("message", "Not enough traffic records.")
    else:
        for record in detection["results"]:
            if not record["is_anomaly"]:
                continue

            classification = classify_threat(record)
            alert_key = (record.get("flow_id"), classification["category"])
            if alert_key in existing_keys:
                continue

            alert = {
                "flow_id": record.get("flow_id"),
                "src_ip": record.get("src_ip"),
                "dst_ip": record.get("dst_ip"),
                "category": classification["category"],
                "severity": classification["severity"],
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "anomaly_score": record["anomaly_score"],
                "explanation": classification["explanation"],
                "status": "New",
                "data_source": record.get("data_source", "manual_ingest"),
            }

            saved = add_alert(alert)
            new_alerts.append(saved)
            existing_keys.add(alert_key)

    # 2. Flow-level heuristic indicators (port scan, flood, DNS, large transfer)
    snapshot = flow_analyzer.get_snapshot()
    for indicator in detect_flow_indicators(snapshot):
        alert_key = (indicator.get("flow_id"), indicator["category"])
        if alert_key in existing_keys:
            continue

        saved = add_alert(indicator)
        new_alerts.append(saved)
        existing_keys.add(alert_key)

    return {
        "message": message,
        "new_alerts": len(new_alerts),
        "total_alerts": get_alert_count(),
        "alerts": new_alerts,
    }
