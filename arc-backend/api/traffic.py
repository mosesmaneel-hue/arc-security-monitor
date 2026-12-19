from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from features.flow_analyzer import flow_analyzer
from features.iat import analyze_traffic_iat
from features.tls import analyze_tls_metadata
from utils.auth import verify_agent_auth
from utils.storage import add_traffic, get_traffic, get_traffic_count

router = APIRouter()

DEFAULT_TRAFFIC_LIMIT = 500


@router.get("/api/traffic")
def get_traffic_data(limit: int = Query(default=DEFAULT_TRAFFIC_LIMIT, ge=1, le=5000)):
    records = get_traffic(limit=limit)
    total = get_traffic_count()

    return {
        "total_records": total,
        "returned_records": len(records),
        "traffic": records,
    }


@router.get("/api/iat")
def get_iat_data(limit: int = Query(default=DEFAULT_TRAFFIC_LIMIT, ge=1, le=5000)):
    records = get_traffic(limit=limit)

    return analyze_traffic_iat(records)


@router.get("/api/tls")
def get_tls_data(limit: int = Query(default=1000, ge=1, le=5000)):
    records = get_traffic(limit=limit)

    return analyze_tls_metadata(records)


class TrafficMetadata(BaseModel):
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

    data_source: Optional[str] = "manual_ingest"


@router.post("/api/traffic/ingest", dependencies=[Depends(verify_agent_auth)])
def ingest_traffic(record: TrafficMetadata):
    payload = record.model_dump()
    if not payload.get("data_source"):
        payload["data_source"] = "manual_ingest"

    saved_record = add_traffic(payload)
    flow_analyzer.process_packet(saved_record)

    return {
        "message": "Traffic metadata ingested successfully",
        "record": saved_record,
    }
