import type {
  AlertsResponse,
  DashboardResponse,
  GenerateAlertsResponse,
  HealthResponse,
  ThreatsResponse,
  TlsResponse,
  TrafficRecord,
  TrafficResponse,
} from "./types";

export const DEFAULT_API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "http://127.0.0.1:8000";

function normalizeBase(baseUrl?: string): string {
  return (baseUrl || DEFAULT_API_BASE).replace(/\/+$/, "");
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      let detail = "";
      try {
        const body = await response.json();
        detail = body?.detail || body?.message || "";
      } catch {
        detail = response.statusText;
      }
      throw new Error(
        `HTTP ${response.status}${detail ? `: ${detail}` : ""}`
      );
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchAllTelemetry(baseUrl?: string): Promise<{
  health: HealthResponse;
  dashboard: DashboardResponse;
  traffic: TrafficResponse;
  threats: ThreatsResponse;
  alerts: AlertsResponse;
  tls: TlsResponse;
  latencyMs: number;
}> {
  const api = normalizeBase(baseUrl);
  const start = performance.now();

  const [health, dashboard, traffic, threats, alerts, tls] = await Promise.all([
    fetchJson<HealthResponse>(`${api}/api/health`),
    fetchJson<DashboardResponse>(`${api}/api/dashboard`),
    fetchJson<TrafficResponse>(`${api}/api/traffic`),
    fetchJson<ThreatsResponse>(`${api}/api/threats`),
    fetchJson<AlertsResponse>(`${api}/api/alerts`),
    fetchJson<TlsResponse>(`${api}/api/tls`),
  ]);

  const latencyMs = Math.max(1, Math.round(performance.now() - start));

  return { health, dashboard, traffic, threats, alerts, tls, latencyMs };
}

export async function generateBackendAlerts(
  baseUrl?: string
): Promise<GenerateAlertsResponse> {
  const api = normalizeBase(baseUrl);
  return fetchJson<GenerateAlertsResponse>(`${api}/api/alerts/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
}

export function formatUtcTimestamp(raw?: string | null): string {
  if (!raw) return "Timestamp unavailable";
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;

  const day = String(parsed.getUTCDate()).padStart(2, "0");
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const month = months[parsed.getUTCMonth()];
  const year = parsed.getUTCFullYear();
  const hh = String(parsed.getUTCHours()).padStart(2, "0");
  const mm = String(parsed.getUTCMinutes()).padStart(2, "0");
  const ss = String(parsed.getUTCSeconds()).padStart(2, "0");

  return `${day} ${month} ${year} · ${hh}:${mm}:${ss} UTC`;
}

export function formatShortTimeLabel(epochSeconds: number): string {
  const date = new Date(epochSeconds * 1000);
  if (Number.isNaN(date.getTime())) return "";
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return "0 B";
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  return `${bytes.toLocaleString()} B`;
}

export interface TrafficBucket {
  label: string;
  bytes: number;
  kb: number;
  packets: number;
  isPeak: boolean;
}

/**
 * Aggregates real traffic records into ordered time buckets (or index buckets
 * if timestamps share the exact same second) so the bar chart always reflects
 * actual backend data with zero fabricated points.
 */
export function buildTrafficBuckets(
  records: TrafficRecord[],
  maxBuckets = 7
): TrafficBucket[] {
  if (records.length === 0) return [];

  const sorted = [...records].sort(
    (a, b) => (a.timestamp_epoch || 0) - (b.timestamp_epoch || 0)
  );

  const uniqueDays = new Set(
    sorted.map((r) => {
      const d = new Date((r.timestamp_epoch || 0) * 1000);
      return Number.isNaN(d.getTime())
        ? "unknown"
        : d.toISOString().slice(0, 10);
    })
  );

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const map = new Map<string, { bytes: number; packets: number }>();

  if (uniqueDays.size > 1 && uniqueDays.size <= maxBuckets + 5) {
    for (const rec of sorted) {
      const d = new Date((rec.timestamp_epoch || 0) * 1000);
      const key = Number.isNaN(d.getTime())
        ? rec.timestamp.slice(0, 10) || "N/A"
        : `${dayNames[d.getUTCDay()]} ${d.getUTCDate()}`;
      const prev = map.get(key) || { bytes: 0, packets: 0 };
      map.set(key, {
        bytes: prev.bytes + (rec.packet_size || 0),
        packets: prev.packets + 1,
      });
    }
  } else {
    const minTs = sorted[0].timestamp_epoch;
    const maxTs = sorted[sorted.length - 1].timestamp_epoch;
    const span = maxTs - minTs;

    if (span > 0) {
      const bucketCount = Math.min(maxBuckets, Math.max(2, sorted.length));
      const step = span / bucketCount;
      for (let i = 0; i < bucketCount; i++) {
        const startTs = minTs + i * step;
        const label = formatShortTimeLabel(startTs) || `B${i + 1}`;
        map.set(`${i}|${label}`, { bytes: 0, packets: 0 });
      }
      const keys = Array.from(map.keys());
      for (const rec of sorted) {
        const rawIdx = Math.floor((rec.timestamp_epoch - minTs) / step);
        const idx = Math.min(bucketCount - 1, Math.max(0, rawIdx));
        const key = keys[idx];
        const prev = map.get(key)!;
        map.set(key, {
          bytes: prev.bytes + (rec.packet_size || 0),
          packets: prev.packets + 1,
        });
      }
    } else {
      for (const rec of sorted.slice(-maxBuckets)) {
        const label = `#${rec.id}`;
        map.set(label, {
          bytes: rec.packet_size || 0,
          packets: 1,
        });
      }
    }
  }

  const entries = Array.from(map.entries())
    .slice(-maxBuckets)
    .map(([rawKey, val]) => ({
      label: rawKey.includes("|") ? rawKey.split("|")[1] : rawKey,
      bytes: val.bytes,
      kb: Number((val.bytes / 1024).toFixed(2)),
      packets: val.packets,
    }));

  const maxBytes = Math.max(...entries.map((e) => e.bytes), 0);
  let peakMarked = false;

  return entries.map((e) => {
    const isPeak = !peakMarked && maxBytes > 0 && e.bytes === maxBytes;
    if (isPeak) peakMarked = true;
    return { ...e, isPeak };
  });
}

export function getSeverityBadgeClass(severity?: string | null): string {
  const s = (severity || "").toLowerCase();
  if (s === "critical") {
    return "border border-status-red text-on-status-red-soft bg-status-red-soft";
  }
  if (s === "high") {
    return "border border-accent text-on-accent-soft bg-accent-soft";
  }
  if (s === "medium") {
    return "border border-amber-400 text-on-status-warning-soft bg-status-warning-soft";
  }
  return "border border-traffic-blue/40 text-on-traffic-blue-soft bg-traffic-blue-soft";
}

export function getSeverityBarColor(severity?: string | null, index = 0): string {
  const s = (severity || "").toLowerCase();
  if (s === "critical") return "bg-accent";
  if (s === "high") return index % 2 === 0 ? "bg-ink-dark" : "bg-traffic-blue";
  if (s === "medium") return "bg-series-amber";
  return "bg-traffic-blue";
}

export function countUniqueFlows(records: TrafficRecord[]): number {
  return new Set(records.map((r) => r.flow_id).filter(Boolean)).size;
}

export function computeAverageEntropy(
  entropy?: {
    destination_port_entropy: number;
    source_ip_entropy: number;
    protocol_entropy: number;
  } | null
): number {
  if (!entropy) return 0;
  const avg =
    ((entropy.destination_port_entropy || 0) +
      (entropy.source_ip_entropy || 0) +
      (entropy.protocol_entropy || 0)) /
    3;
  return Number(avg.toFixed(2));
}
