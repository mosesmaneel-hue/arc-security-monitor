from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    Boolean,
    Text,
)

from utils.database import Base


class TrafficRecord(Base):
    __tablename__ = "traffic_records"

    id = Column(Integer, primary_key=True, index=True)
    event_uuid = Column(String, unique=True, index=True, nullable=True)
    agent_id = Column(String, index=True, nullable=True)

    timestamp = Column(String, nullable=False)
    timestamp_epoch = Column(Float, nullable=False, index=True)

    src_ip = Column(String, nullable=False, index=True)
    dst_ip = Column(String, nullable=False, index=True)

    src_port = Column(Integer, nullable=True)
    dst_port = Column(Integer, nullable=True)

    protocol = Column(String, nullable=False)
    packet_size = Column(Integer, nullable=False)
    ttl = Column(Integer, nullable=False)
    tcp_flags = Column(String, nullable=True)

    flow_id = Column(String, nullable=False, index=True)
    is_dns = Column(Boolean, default=False)

    tls_handshake_type = Column(String, nullable=True)
    tls_version = Column(String, nullable=True)

    ja3_string = Column(Text, nullable=True)
    ja3_hash = Column(String, nullable=True)

    # Distinguishes "live_capture" (Scapy) from "manual_ingest" / "synthetic"
    data_source = Column(String, nullable=True, default="manual_ingest")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    event_uuid = Column(String, unique=True, index=True, nullable=True)
    agent_id = Column(String, index=True, nullable=True)

    flow_id = Column(String, nullable=False)
    src_ip = Column(String, nullable=True)
    dst_ip = Column(String, nullable=True)
    category = Column(String, nullable=False)
    severity = Column(String, nullable=False)

    timestamp = Column(
        String,
        default=lambda: datetime.now(timezone.utc).isoformat()
    )

    anomaly_score = Column(Float, nullable=True)
    explanation = Column(Text, nullable=True)
    status = Column(String, default="New")
    data_source = Column(String, nullable=True, default="manual_ingest")


class Agent(Base):
    """Registered remote Windows Scapy monitoring agents & latest heartbeat state."""

    __tablename__ = "agents"

    agent_id = Column(String, primary_key=True, index=True)
    hostname = Column(String, nullable=True)
    interface = Column(String, nullable=True)
    bpf_filter = Column(String, nullable=True)
    npcap_enabled = Column(Boolean, default=False)
    capture_status = Column(String, default="Monitoring Stopped")
    agent_version = Column(String, default="1.0.0")

    captured_packets = Column(Integer, default=0)
    persisted_packets = Column(Integer, default=0)
    dropped_packets = Column(Integer, default=0)
    pending_queue_size = Column(Integer, default=0)
    alerts_generated = Column(Integer, default=0)

    started_at = Column(String, nullable=True)
    last_packet_at = Column(String, nullable=True)
    last_heartbeat = Column(String, nullable=True)
    last_error = Column(Text, nullable=True)

    flow_metrics_json = Column(Text, nullable=True)
    protocol_distribution_json = Column(Text, nullable=True)
