from datetime import datetime, timezone
import json
import os

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError

from utils.database import SessionLocal
from utils.models import Agent, Alert, TrafficRecord

DEFAULT_MAX_DB_ROWS = int(os.getenv("ARC_MAX_DB_ROWS", "50000"))
AGENT_OFFLINE_THRESHOLD_SEC = float(os.getenv("ARC_AGENT_OFFLINE_SEC", "35"))


def model_to_dict(record):
    """Convert a SQLAlchemy model into a dictionary."""
    return {
        column.name: getattr(record, column.name)
        for column in record.__table__.columns
    }


def add_traffic(record):
    db = SessionLocal()
    try:
        valid_keys = {c.name for c in TrafficRecord.__table__.columns} - {"id"}
        payload = {k: v for k, v in record.items() if k in valid_keys}
        if not payload.get("data_source"):
            payload["data_source"] = "manual_ingest"

        new_record = TrafficRecord(**payload)
        db.add(new_record)
        db.commit()
        db.refresh(new_record)
        return model_to_dict(new_record)
    finally:
        db.close()


def add_traffic_batch(records):
    """Insert a batch of traffic metadata dicts with idempotent event_uuid handling."""
    if not records:
        return 0

    valid_keys = {c.name for c in TrafficRecord.__table__.columns} - {"id"}
    db = SessionLocal()

    try:
        # Filter out already-ingested event_uuids in a single indexed query
        incoming_uuids = [r.get("event_uuid") for r in records if r.get("event_uuid")]
        existing_uuids = set()
        if incoming_uuids:
            rows = (
                db.query(TrafficRecord.event_uuid)
                .filter(TrafficRecord.event_uuid.in_(incoming_uuids))
                .all()
            )
            existing_uuids = {row[0] for row in rows if row[0]}

        seen_batch = set()
        objects = []
        for record in records:
            uuid_val = record.get("event_uuid")
            if uuid_val:
                if uuid_val in existing_uuids or uuid_val in seen_batch:
                    continue
                seen_batch.add(uuid_val)

            payload = {k: v for k, v in record.items() if k in valid_keys}
            if not payload.get("data_source"):
                payload["data_source"] = "live_capture"
            objects.append(TrafficRecord(**payload))

        if not objects:
            return 0

        db.bulk_save_objects(objects)
        try:
            db.commit()
            return len(objects)
        except IntegrityError:
            db.rollback()
            # Fallback to row-by-row insert on rare concurrent duplicate race
            inserted = 0
            for obj in objects:
                try:
                    db.add(obj)
                    db.commit()
                    inserted += 1
                except IntegrityError:
                    db.rollback()
            return inserted
    finally:
        db.close()


def get_traffic(limit=None):
    """Return traffic records ordered oldest-to-newest."""
    db = SessionLocal()
    try:
        if limit is not None and limit > 0:
            records = (
                db.query(TrafficRecord)
                .order_by(TrafficRecord.id.desc())
                .limit(int(limit))
                .all()
            )
            records.reverse()
        else:
            records = (
                db.query(TrafficRecord)
                .order_by(TrafficRecord.id.asc())
                .all()
            )
        return [model_to_dict(record) for record in records]
    finally:
        db.close()


def get_traffic_count():
    db = SessionLocal()
    try:
        return int(db.query(func.count(TrafficRecord.id)).scalar() or 0)
    finally:
        db.close()


def get_data_source_counts():
    db = SessionLocal()
    try:
        rows = (
            db.query(TrafficRecord.data_source, func.count(TrafficRecord.id))
            .group_by(TrafficRecord.data_source)
            .all()
        )
        return {(src or "manual_ingest"): int(cnt) for src, cnt in rows}
    finally:
        db.close()


def prune_old_traffic(max_rows=None):
    """Keep the traffic table bounded for continuous monitoring."""
    cap = int(max_rows if max_rows is not None else DEFAULT_MAX_DB_ROWS)
    db = SessionLocal()
    try:
        total = int(db.query(func.count(TrafficRecord.id)).scalar() or 0)
        excess = total - cap
        if excess <= 0:
            return 0

        cutoff_row = (
            db.query(TrafficRecord.id)
            .order_by(TrafficRecord.id.asc())
            .offset(excess - 1)
            .first()
        )
        if cutoff_row:
            db.query(TrafficRecord).filter(TrafficRecord.id <= cutoff_row[0]).delete()
            db.commit()
            return excess
        return 0
    finally:
        db.close()


def add_alert(alert):
    db = SessionLocal()
    try:
        valid_keys = {c.name for c in Alert.__table__.columns} - {"id"}
        payload = {k: v for k, v in alert.items() if k in valid_keys}
        if not payload.get("data_source"):
            payload["data_source"] = "manual_ingest"

        uuid_val = payload.get("event_uuid")
        if uuid_val:
            existing = (
                db.query(Alert).filter(Alert.event_uuid == uuid_val).first()
            )
            if existing:
                return model_to_dict(existing)

        new_alert = Alert(**payload)
        db.add(new_alert)
        db.commit()
        db.refresh(new_alert)
        return model_to_dict(new_alert)
    except IntegrityError:
        db.rollback()
        uuid_val = alert.get("event_uuid")
        if uuid_val:
            existing = db.query(Alert).filter(Alert.event_uuid == uuid_val).first()
            if existing:
                return model_to_dict(existing)
        raise
    finally:
        db.close()


def add_alerts_batch(alerts):
    """Insert a batch of alerts idempotently by event_uuid."""
    inserted = 0
    for alert in alerts:
        before_uuid = alert.get("event_uuid")
        if before_uuid:
            db = SessionLocal()
            try:
                if db.query(Alert.id).filter(Alert.event_uuid == before_uuid).first():
                    continue
            finally:
                db.close()
        add_alert(alert)
        inserted += 1
    return inserted


def get_alerts(limit=None):
    db = SessionLocal()
    try:
        query = db.query(Alert).order_by(Alert.id.desc())
        if limit is not None and limit > 0:
            query = query.limit(int(limit))
        return [model_to_dict(record) for record in query.all()]
    finally:
        db.close()


def get_alert_count():
    db = SessionLocal()
    try:
        return int(db.query(func.count(Alert.id)).scalar() or 0)
    finally:
        db.close()


def upsert_agent_state(agent_data: dict):
    """Insert or update a remote monitoring agent heartbeat record."""
    db = SessionLocal()
    try:
        agent_id = str(agent_data["agent_id"])
        agent = db.query(Agent).filter(Agent.agent_id == agent_id).first()
        now_iso = datetime.now(timezone.utc).isoformat()

        if agent is None:
            agent = Agent(agent_id=agent_id)
            db.add(agent)

        for field in (
            "hostname",
            "interface",
            "bpf_filter",
            "npcap_enabled",
            "capture_status",
            "agent_version",
            "captured_packets",
            "persisted_packets",
            "dropped_packets",
            "pending_queue_size",
            "alerts_generated",
            "started_at",
            "last_packet_at",
            "last_error",
        ):
            if field in agent_data and agent_data[field] is not None:
                setattr(agent, field, agent_data[field])
            elif field == "last_error" and "last_error" in agent_data:
                agent.last_error = agent_data["last_error"]

        if agent_data.get("flow_metrics") is not None:
            agent.flow_metrics_json = json.dumps(agent_data["flow_metrics"])
        if agent_data.get("protocol_distribution") is not None:
            agent.protocol_distribution_json = json.dumps(agent_data["protocol_distribution"])

        agent.last_heartbeat = now_iso
        db.commit()
        db.refresh(agent)
        return _format_agent_status(agent)
    finally:
        db.close()


def _format_agent_status(agent: Agent) -> dict:
    now = datetime.now(timezone.utc)
    is_online = False
    age_sec = None

    if agent.last_heartbeat:
        try:
            hb_dt = datetime.fromisoformat(agent.last_heartbeat.replace("Z", "+00:00"))
            if hb_dt.tzinfo is None:
                hb_dt = hb_dt.replace(tzinfo=timezone.utc)
            age_sec = max(0.0, round((now - hb_dt).total_seconds(), 1))
            is_online = age_sec < AGENT_OFFLINE_THRESHOLD_SEC
        except Exception:
            is_online = False

    effective_status = (
        agent.capture_status or "Monitoring Stopped"
        if is_online
        else "Agent Disconnected"
    )

    flow_metrics = None
    protocol_distribution = None
    if agent.flow_metrics_json:
        try:
            flow_metrics = json.loads(agent.flow_metrics_json)
        except Exception:
            flow_metrics = None
    if agent.protocol_distribution_json:
        try:
            protocol_distribution = json.loads(agent.protocol_distribution_json)
        except Exception:
            protocol_distribution = None

    return {
        "agent_id": agent.agent_id,
        "hostname": agent.hostname,
        "interface": agent.interface,
        "bpf_filter": agent.bpf_filter or "ip",
        "npcap_enabled": bool(agent.npcap_enabled),
        "agent_version": agent.agent_version or "1.0.0",
        "status": effective_status,
        "running": effective_status == "Monitoring Active",
        "online": is_online,
        "heartbeat_age_sec": age_sec,
        "last_heartbeat": agent.last_heartbeat,
        "started_at": agent.started_at,
        "last_packet_at": agent.last_packet_at,
        "captured_packets": int(agent.captured_packets or 0),
        "persisted_packets": int(agent.persisted_packets or 0),
        "dropped_packets": int(agent.dropped_packets or 0),
        "pending_queue_size": int(agent.pending_queue_size or 0),
        "alerts_generated": int(agent.alerts_generated or 0),
        "queue_depth": int(agent.pending_queue_size or 0),
        "restart_attempts": 0,
        "last_error": agent.last_error,
        "flow_metrics": flow_metrics,
        "protocol_distribution": protocol_distribution,
    }


def get_agents():
    db = SessionLocal()
    try:
        rows = db.query(Agent).order_by(Agent.last_heartbeat.desc()).all()
        return [_format_agent_status(a) for a in rows]
    finally:
        db.close()


def get_latest_agent():
    agents = get_agents()
    return agents[0] if agents else None


def clear_storage():
    db = SessionLocal()
    try:
        db.query(TrafficRecord).delete()
        db.query(Alert).delete()
        db.commit()
    finally:
        db.close()
