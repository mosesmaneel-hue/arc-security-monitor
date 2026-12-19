import json
import logging
import urllib.error
import urllib.request

logger = logging.getLogger("arc.agent.sync")


class CloudSyncClient:
    """Outbound-only HTTPS client for syncing agent metadata to the cloud backend."""

    def __init__(self, base_url: str, api_key: str = "", agent_id: str = "win11-agent", timeout: float = 10.0):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key.strip()
        self.agent_id = agent_id.strip() or "win11-agent"
        self.timeout = float(timeout)

    def _headers(self):
        headers = {
            "Content-Type": "application/json",
            "X-Agent-Id": self.agent_id,
            "User-Agent": "ARC-Windows-Agent/1.0.0",
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    def _post_json(self, path: str, payload: dict):
        url = f"{self.base_url}{path}"
        body = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=body, headers=self._headers(), method="POST")

        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            status_code = getattr(resp, "status", 200)
            raw = resp.read().decode("utf-8") if resp.readable() else "{}"
            if status_code >= 400:
                raise RuntimeError(f"HTTP {status_code}: {raw}")
            return json.loads(raw) if raw else {}

    def send_batch(
        self,
        traffic: list,
        alerts: list,
        flow_metrics: dict | None = None,
        protocol_distribution: dict | None = None,
        hostname: str | None = None,
        interface: str | None = None,
        capture_status: str | None = None,
        pending_queue_size: int = 0,
    ):
        payload = {
            "agent_id": self.agent_id,
            "traffic": traffic,
            "alerts": alerts,
            "flow_metrics": flow_metrics,
            "protocol_distribution": protocol_distribution,
            "hostname": hostname,
            "interface": interface,
            "capture_status": capture_status,
            "pending_queue_size": pending_queue_size,
        }
        return self._post_json("/api/ingest/batch", payload)

    def send_heartbeat(self, heartbeat_payload: dict):
        payload = {"agent_id": self.agent_id, **heartbeat_payload}
        return self._post_json("/api/agents/heartbeat", payload)
