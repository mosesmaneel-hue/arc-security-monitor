from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import sqlite3
import threading
import uuid

logger = logging.getLogger("arc.agent.queue")

DEFAULT_QUEUE_PATH = Path(__file__).resolve().parent.parent / "data" / "agent_queue.db"


class OfflineQueueStore:
    """Durable local SQLite queue for offline buffering of Scapy metadata & alerts.

    Guarantees that if the Windows laptop loses internet connectivity or the
    cloud backend is unreachable, captured metadata continues to accumulate
    locally and synchronizes cleanly once connectivity returns.
    """

    def __init__(self, db_path=None, max_pending_traffic=100000, max_pending_alerts=10000):
        self.db_path = Path(db_path) if db_path else DEFAULT_QUEUE_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.max_pending_traffic = int(max_pending_traffic)
        self.max_pending_alerts = int(max_pending_alerts)
        self._lock = threading.Lock()
        self._init_schema()

    def _connect(self):
        conn = sqlite3.connect(str(self.db_path), timeout=30, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        return conn

    def _init_schema(self):
        with self._lock:
            conn = self._connect()
            try:
                conn.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS pending_traffic (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        event_uuid TEXT UNIQUE NOT NULL,
                        payload_json TEXT NOT NULL,
                        created_at TEXT NOT NULL,
                        retry_count INTEGER DEFAULT 0
                    );
                    CREATE TABLE IF NOT EXISTS pending_alerts (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        event_uuid TEXT UNIQUE NOT NULL,
                        payload_json TEXT NOT NULL,
                        created_at TEXT NOT NULL,
                        retry_count INTEGER DEFAULT 0
                    );
                    CREATE INDEX IF NOT EXISTS ix_pending_traffic_id ON pending_traffic (id);
                    CREATE INDEX IF NOT EXISTS ix_pending_alerts_id ON pending_alerts (id);
                    """
                )
                conn.commit()
            finally:
                conn.close()

    def enqueue_traffic_batch(self, records):
        if not records:
            return 0
        now_iso = datetime.now(timezone.utc).isoformat()
        rows = []
        for rec in records:
            event_uuid = rec.get("event_uuid") or str(uuid.uuid4())
            payload = {**rec, "event_uuid": event_uuid}
            rows.append((event_uuid, json.dumps(payload), now_iso))

        with self._lock:
            conn = self._connect()
            try:
                conn.executemany(
                    "INSERT OR IGNORE INTO pending_traffic (event_uuid, payload_json, created_at) VALUES (?, ?, ?)",
                    rows,
                )
                self._enforce_cap(conn, "pending_traffic", self.max_pending_traffic)
                conn.commit()
                return len(rows)
            finally:
                conn.close()

    def enqueue_alert(self, alert):
        event_uuid = alert.get("event_uuid") or str(uuid.uuid4())
        payload = {**alert, "event_uuid": event_uuid}
        now_iso = datetime.now(timezone.utc).isoformat()

        with self._lock:
            conn = self._connect()
            try:
                conn.execute(
                    "INSERT OR IGNORE INTO pending_alerts (event_uuid, payload_json, created_at) VALUES (?, ?, ?)",
                    (event_uuid, json.dumps(payload), now_iso),
                )
                self._enforce_cap(conn, "pending_alerts", self.max_pending_alerts)
                conn.commit()
            finally:
                conn.close()

    def _enforce_cap(self, conn, table, max_rows):
        count = conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        excess = count - max_rows
        if excess > 0:
            conn.execute(
                f"DELETE FROM {table} WHERE id IN (SELECT id FROM {table} ORDER BY id ASC LIMIT ?)",
                (excess,),
            )
            logger.warning("Offline queue %s cap reached; dropped %d oldest rows", table, excess)

    def fetch_pending_traffic(self, limit=200):
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute(
                    "SELECT id, event_uuid, payload_json FROM pending_traffic ORDER BY id ASC LIMIT ?",
                    (int(limit),),
                ).fetchall()
                return [(r["id"], json.loads(r["payload_json"])) for r in rows]
            finally:
                conn.close()

    def fetch_pending_alerts(self, limit=50):
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute(
                    "SELECT id, event_uuid, payload_json FROM pending_alerts ORDER BY id ASC LIMIT ?",
                    (int(limit),),
                ).fetchall()
                return [(r["id"], json.loads(r["payload_json"])) for r in rows]
            finally:
                conn.close()

    def delete_traffic_ids(self, ids):
        if not ids:
            return
        with self._lock:
            conn = self._connect()
            try:
                placeholders = ",".join("?" for _ in ids)
                conn.execute(f"DELETE FROM pending_traffic WHERE id IN ({placeholders})", list(ids))
                conn.commit()
            finally:
                conn.close()

    def delete_alert_ids(self, ids):
        if not ids:
            return
        with self._lock:
            conn = self._connect()
            try:
                placeholders = ",".join("?" for _ in ids)
                conn.execute(f"DELETE FROM pending_alerts WHERE id IN ({placeholders})", list(ids))
                conn.commit()
            finally:
                conn.close()

    def increment_retries(self, traffic_ids, alert_ids):
        with self._lock:
            conn = self._connect()
            try:
                if traffic_ids:
                    placeholders = ",".join("?" for _ in traffic_ids)
                    conn.execute(
                        f"UPDATE pending_traffic SET retry_count = retry_count + 1 WHERE id IN ({placeholders})",
                        list(traffic_ids),
                    )
                if alert_ids:
                    placeholders = ",".join("?" for _ in alert_ids)
                    conn.execute(
                        f"UPDATE pending_alerts SET retry_count = retry_count + 1 WHERE id IN ({placeholders})",
                        list(alert_ids),
                    )
                conn.commit()
            finally:
                conn.close()

    def get_counts(self):
        with self._lock:
            conn = self._connect()
            try:
                t_cnt = conn.execute("SELECT COUNT(*) FROM pending_traffic").fetchone()[0]
                a_cnt = conn.execute("SELECT COUNT(*) FROM pending_alerts").fetchone()[0]
                return {"traffic": int(t_cnt), "alerts": int(a_cnt), "total": int(t_cnt + a_cnt)}
            finally:
                conn.close()
