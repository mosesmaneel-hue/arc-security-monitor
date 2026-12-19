from contextlib import asynccontextmanager
from datetime import datetime, timezone
import logging
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.alerts import router as alerts_router
from api.dashboard import router as dashboard_router
from api.ingest import router as ingest_router
from api.threats import router as threats_router
from api.traffic import router as traffic_router
from utils.database import init_db
from utils.storage import get_agents, get_latest_agent

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("arc.main")

CAPTURE_ENABLED = os.getenv("ARC_CAPTURE_ENABLED", "true").lower() not in (
    "0",
    "false",
    "no",
)

# Optional in-process Scapy capture (only imported when enabled locally so
# cloud deployments do not require Scapy or Npcap installed)
capture_service = None
list_capture_interfaces = lambda: []  # noqa: E731

if CAPTURE_ENABLED:
    try:
        from capture.service import (
            capture_service as _capture_service,
            list_capture_interfaces as _list_capture_interfaces,
        )

        capture_service = _capture_service
        list_capture_interfaces = _list_capture_interfaces
    except Exception as exc:
        logger.warning(
            "In-process Scapy capture unavailable (%s). Expecting remote agent ingestion.",
            exc,
        )


def _get_effective_capture_status():
    if capture_service is not None:
        local = capture_service.get_status()
        if local.get("running"):
            return local
    remote = get_latest_agent()
    if remote is not None:
        return remote
    if capture_service is not None:
        return capture_service.get_status()
    return {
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


def _resolve_cors_origins():
    raw = os.getenv("ALLOWED_ORIGINS", "*").strip()
    if not raw or raw == "*":
        return ["*"]
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize DB schema and optionally start local Scapy capture."""
    logger.info(
        "Initializing ARC backend (in-process capture=%s)...",
        capture_service is not None,
    )
    init_db()
    if capture_service is not None:
        capture_service.start()
    try:
        yield
    finally:
        if capture_service is not None:
            capture_service.stop()


# Initialize ARC API
app = FastAPI(
    title="ARC Security Monitor API",
    description="AI-Powered Unidirectional Network Security Monitoring System",
    version="1.0.0",
    lifespan=lifespan,
)

cors_origins = _resolve_cors_origins()
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=cors_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(traffic_router)
app.include_router(threats_router)
app.include_router(alerts_router)
app.include_router(dashboard_router)
app.include_router(ingest_router)


@app.get("/")
def home():
    return {
        "project": "ARC Security Monitor",
        "message": "ARC Backend is running!",
        "version": "1.0.0",
        "mode": "local" if capture_service is not None else "cloud",
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "service": "ARC Backend",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "capture": _get_effective_capture_status(),
    }


@app.get("/api/capture/status")
def capture_status():
    return {
        **_get_effective_capture_status(),
        "interfaces": list_capture_interfaces(),
        "agents": get_agents(),
    }
