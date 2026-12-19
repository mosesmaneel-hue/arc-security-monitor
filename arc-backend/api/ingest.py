from typing import Any, Dict, List, Optional
import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from utils.auth import verify_agent_auth
from utils.storage import (
    add_alerts_batch,
    add_traffic_batch,
    get_agents,
    prune_old_traffic,
    upsert_agent_state,
)

router = APIRouter()


class TrafficBatchItem(BaseModel):
    event_uuid: Optional[str] = None
    agent_id: Optional[str] = None
    timestamp: str
    timestamp_epoch: float
    src_ip: str
    dst_ip: str
    src_port: Optional[int] = None
    dst_port: Optional[int] = None
    protocol: str
    packet_size: int
    ttl: int
    tcp_flags: Optional[str] = None
    flow_id: str
    is_dns: bool = False
    tls_handshake_type: Optional[str] = None
    tls_version: Optional[str] = None
    ja3_string: Optional[str] = None
    ja3_hash: Optional[str] = None
    data_source: Optional[str] = "live_capture"


class AlertBatchItem(BaseModel):
    event_uuid: Optional[str] = None
    agent_id: Optional[str] = None
    flow_id: str
    src_ip: Optional[str] = None
    dst_ip: Optional[str] = None
    category: str
    severity: str
    timestamp: str
    anomaly_score: Optional[float] = None
    explanation: Optional[str] = None
    status: str = "New"
    data_source: Optional[str] = "live_capture"


class IngestBatchRequest(BaseModel):
    agent_id: str
    traffic: List[TrafficBatchItem] = Field(default_factory=list)
    alerts: List[AlertBatchItem] = Field(default_factory=list)
    flow_metrics: Optional[Dict[str, Any]] = None
    protocol_distribution: Optional[Dict[str, int]] = None
    hostname: Optional[str] = None
    interface: Optional[str] = None
    capture_status: Optional[str] = None
    pending_queue_size: Optional[int] = None


class HeartbeatRequest(BaseModel):
    agent_id: str
    hostname: Optional[str] = None
    interface: Optional[str] = None
    bpf_filter: Optional[str] = "ip"
    npcap_enabled: bool = True
    capture_status: str = "Monitoring Active"
    agent_version: str = "1.0.0"
    captured_packets: int = 0
    persisted_packets: int = 0
    dropped_packets: int = 0
    pending_queue_size: int = 0
    alerts_generated: int = 0
    started_at: Optional[str] = None
    last_packet_at: Optional[str] = None
    last_error: Optional[str] = None
    flow_metrics: Optional[Dict[str, Any]] = None
    protocol_distribution: Optional[Dict[str, int]] = None


@router.post("/api/ingest/batch", dependencies=[Depends(verify_agent_auth)])
def ingest_batch(payload: IngestBatchRequest):
    """Receive an authenticated, idempotent batch from a Windows Scapy agent."""
    traffic_rows = []
    for item in payload.traffic:
        row = item.model_dump()
        row["agent_id"] = row.get("agent_id") or payload.agent_id
        row["event_uuid"] = row.get("event_uuid") or str(uuid.uuid4())
        row["data_source"] = row.get("data_source") or "live_capture"
        traffic_rows.append(row)

    alert_rows = []
    for item in payload.alerts:
        row = item.model_dump()
        row["agent_id"] = row.get("agent_id") or payload.agent_id
        row["event_uuid"] = row.get("event_uuid") or str(uuid.uuid4())
        row["data_source"] = row.get("data_source") or "live_capture"
        alert_rows.append(row)

    inserted_traffic = add_traffic_batch(traffic_rows)
    inserted_alerts = add_alerts_batch(alert_rows)

    # Keep cloud DB bounded without extra background cron jobs
    if inserted_traffic > 0:
        prune_old_traffic()

    # Update agent heartbeat/snapshot alongside batch upload
    agent_update = {
        "agent_id": payload.agent_id,
    }
    if payload.hostname is not None:
        agent_update["hostname"] = payload.hostname
    if payload.interface is not None:
        agent_update["interface"] = payload.interface
    if payload.capture_status is not None:
        agent_update["capture_status"] = payload.capture_status
    if payload.pending_queue_size is not None:
        agent_update["pending_queue_size"] = payload.pending_queue_size
    if payload.flow_metrics is not None:
        agent_update["flow_metrics"] = payload.flow_metrics
    if payload.protocol_distribution is not None:
        agent_update["protocol_distribution"] = payload.protocol_distribution

    agent_state = upsert_agent_state(agent_update)

    return {
        "message": "Batch ingested successfully",
        "agent_id": payload.agent_id,
        "received_traffic": len(traffic_rows),
        "inserted_traffic": inserted_traffic,
        "received_alerts": len(alert_rows),
        "inserted_alerts": inserted_alerts,
        "agent_status": agent_state["status"],
    }


@router.post("/api/agents/heartbeat", dependencies=[Depends(verify_agent_auth)])
def agent_heartbeat(payload: HeartbeatRequest):
    """Record heartbeat and live capture status from a remote Windows agent."""
    state = upsert_agent_state(payload.model_dump())
    return {
        "message": "Heartbeat recorded",
        "agent": state,
    }


@router.get("/api/agents/status")
def agents_status():
    """Return all registered monitoring agents and their computed online state."""
    agents = get_agents()
    return {
        "total_agents": len(agents),
        "online_agents": sum(1 for a in agents if a["online"]),
        "agents": agents,
    }
