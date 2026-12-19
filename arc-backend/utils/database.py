import logging
import os
from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

logger = logging.getLogger("arc.database")

# Project database location (used when DATABASE_URL is not set)
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def _resolve_database_url() -> str:
    raw = os.getenv("DATABASE_URL", "").strip()
    if not raw:
        return f"sqlite:///{DATA_DIR / 'arc.db'}"
    # Normalize legacy Heroku/Render postgres:// URLs for SQLAlchemy 2.x + psycopg
    if raw.startswith("postgres://"):
        raw = raw.replace("postgres://", "postgresql+psycopg://", 1)
    elif raw.startswith("postgresql://") and "+psycopg" not in raw:
        raw = raw.replace("postgresql://", "postgresql+psycopg://", 1)
    return raw


DATABASE_URL = _resolve_database_url()
IS_SQLITE = DATABASE_URL.startswith("sqlite")

connect_args = {"check_same_thread": False, "timeout": 30} if IS_SQLITE else {}

engine_kwargs = {
    "connect_args": connect_args,
    "pool_pre_ping": True,
}
if not IS_SQLITE:
    engine_kwargs["pool_size"] = 5
    engine_kwargs["max_overflow"] = 10

engine = create_engine(DATABASE_URL, **engine_kwargs)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

Base = declarative_base()


def init_db():
    """Create tables and apply safe, idempotent column migrations."""
    import utils.models  # noqa: F401

    Base.metadata.create_all(bind=engine)

    if IS_SQLITE:
        with engine.begin() as conn:
            conn.execute(text("PRAGMA journal_mode=WAL;"))
            conn.execute(text("PRAGMA synchronous=NORMAL;"))

            inspector = inspect(conn)
            tables = set(inspector.get_table_names())

            if "traffic_records" in tables:
                cols = {c["name"] for c in inspector.get_columns("traffic_records")}
                if "tcp_flags" not in cols:
                    conn.execute(text("ALTER TABLE traffic_records ADD COLUMN tcp_flags VARCHAR"))
                if "data_source" not in cols:
                    conn.execute(
                        text("ALTER TABLE traffic_records ADD COLUMN data_source VARCHAR DEFAULT 'manual_ingest'")
                    )
                if "event_uuid" not in cols:
                    conn.execute(text("ALTER TABLE traffic_records ADD COLUMN event_uuid VARCHAR"))
                    conn.execute(
                        text("CREATE UNIQUE INDEX IF NOT EXISTS ix_traffic_records_event_uuid ON traffic_records (event_uuid)")
                    )
                if "agent_id" not in cols:
                    conn.execute(text("ALTER TABLE traffic_records ADD COLUMN agent_id VARCHAR"))

            if "alerts" in tables:
                cols = {c["name"] for c in inspector.get_columns("alerts")}
                if "src_ip" not in cols:
                    conn.execute(text("ALTER TABLE alerts ADD COLUMN src_ip VARCHAR"))
                if "dst_ip" not in cols:
                    conn.execute(text("ALTER TABLE alerts ADD COLUMN dst_ip VARCHAR"))
                if "anomaly_score" not in cols:
                    conn.execute(text("ALTER TABLE alerts ADD COLUMN anomaly_score FLOAT"))
                if "data_source" not in cols:
                    conn.execute(
                        text("ALTER TABLE alerts ADD COLUMN data_source VARCHAR DEFAULT 'manual_ingest'")
                    )
                if "event_uuid" not in cols:
                    conn.execute(text("ALTER TABLE alerts ADD COLUMN event_uuid VARCHAR"))
                    conn.execute(
                        text("CREATE UNIQUE INDEX IF NOT EXISTS ix_alerts_event_uuid ON alerts (event_uuid)")
                    )
                if "agent_id" not in cols:
                    conn.execute(text("ALTER TABLE alerts ADD COLUMN agent_id VARCHAR"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
