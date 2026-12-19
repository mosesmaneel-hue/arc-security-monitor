"use client";

import React from "react";
import {
  CheckCircle2,
  XCircle,
  HeartPulse,
  Layers,
  Info,
} from "lucide-react";
import type { ArcTelemetryState } from "@/lib/types";
import { formatUtcTimestamp } from "@/lib/api";

interface SystemHealthViewProps {
  data: ArcTelemetryState;
  apiBase: string;
}

export function SystemHealthView({ data, apiBase }: SystemHealthViewProps) {
  const endpoints = [
    { name: "Health Check API", path: "/api/health", ok: data.connected && Boolean(data.health) },
    { name: "Dashboard Summary API", path: "/api/dashboard", ok: data.connected && Boolean(data.dashboard) },
    { name: "Traffic Ingestion / Query", path: "/api/traffic", ok: data.connected },
    { name: "AI Threat Detection", path: "/api/threats", ok: data.connected },
    { name: "Alerts Store API", path: "/api/alerts", ok: data.connected },
    { name: "TLS Metadata Analyzer", path: "/api/tls", ok: data.connected },
  ];

  const healthyCount = endpoints.filter((e) => e.ok).length;
  const pct = Math.round((healthyCount / endpoints.length) * 100);

  return (
    <div className="space-y-gutter-lg">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        {/* Service Health */}
        <article className="lg:col-span-7 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex items-center justify-between mb-gutter-lg">
            <div className="flex items-center gap-gutter-sm">
              <Layers className="w-[18px] h-[18px] text-on-surface" />
              <h2 className="font-title text-title-md text-on-surface">
                Backend API Endpoint Health
              </h2>
            </div>
            <span className="font-mono text-[11px] text-on-surface-muted">
              {apiBase}
            </span>
          </header>

          <div className="divide-y divide-border-subtle text-body-md">
            {endpoints.map((ep) => (
              <div
                key={ep.path}
                className="py-3 flex items-center justify-between gap-gutter-md"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {ep.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-status-green shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-status-red shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-medium text-on-surface truncate">
                      {ep.name}
                    </div>
                    <div className="font-mono text-[11px] text-on-surface-muted">
                      GET {ep.path}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-gutter-sm py-0.5 rounded text-label-sm shrink-0 ${
                    ep.ok
                      ? "bg-status-green-soft text-on-status-green-soft"
                      : "bg-status-red-soft text-on-status-red-soft"
                  }`}
                >
                  {ep.ok ? "Healthy" : "Unreachable"}
                </span>
              </div>
            ))}
          </div>
        </article>

        {/* Overall Health Gauge */}
        <article className="lg:col-span-5 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between items-center text-center">
          <header className="w-full flex items-center gap-gutter-sm">
            <HeartPulse className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Overall API Availability
            </h2>
          </header>

          <svg
            viewBox="0 0 180 120"
            className="w-48 h-32 my-4"
            role="img"
            aria-label={`${pct}% API Availability`}
          >
            <path
              d="M 20 100 A 70 70 0 0 1 160 100"
              fill="none"
              stroke="#E5E7EB"
              strokeWidth="14"
              strokeLinecap="round"
            />
            <path
              d="M 20 100 A 70 70 0 0 1 160 100"
              fill="none"
              stroke={pct === 100 ? "#16A34A" : pct > 0 ? "#FF5E1A" : "#EF4444"}
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={`${(pct / 100) * 220} 220`}
            />
            <text
              x="90"
              y="82"
              textAnchor="middle"
              fontSize="26"
              fontWeight="700"
              fill="#111827"
            >
              {pct}%
            </text>
            <text
              x="90"
              y="102"
              textAnchor="middle"
              fontSize="12"
              fill="#4B5563"
            >
              {healthyCount}/{endpoints.length} Endpoints
            </text>
          </svg>

          <div className="w-full space-y-2 text-body-sm">
            <div className="flex justify-between px-3 py-2 rounded bg-surface-subtle border border-border-subtle">
              <span className="text-on-surface-muted">Service Name</span>
              <span className="font-medium text-on-surface">
                {data.health?.service || "—"}
              </span>
            </div>
            <div className="flex justify-between px-3 py-2 rounded bg-surface-subtle border border-border-subtle">
              <span className="text-on-surface-muted">Measured Round-Trip</span>
              <span className="font-mono tabular-nums text-on-surface">
                {data.latencyMs !== null ? `${data.latencyMs} ms` : "—"}
              </span>
            </div>
            <div className="flex justify-between px-3 py-2 rounded bg-surface-subtle border border-border-subtle">
              <span className="text-on-surface-muted">Backend Clock</span>
              <span className="tabular-nums text-on-surface">
                {formatUtcTimestamp(data.health?.timestamp)}
              </span>
            </div>
          </div>
        </article>
      </div>

      {/* Scapy Capture Agent Status */}
      <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
        <header className="flex flex-wrap items-center justify-between gap-2 mb-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <HeartPulse className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Scapy Capture Agent
            </h2>
          </div>
          <span
            className={`px-gutter-md py-0.5 rounded-full text-label-sm font-medium ${
              !data.connected
                ? "bg-status-red-soft text-on-status-red-soft"
                : data.dashboard?.capture?.running
                  ? "bg-status-green-soft text-on-status-green-soft"
                  : data.dashboard?.capture?.status === "Capture Error"
                    ? "bg-status-red-soft text-on-status-red-soft"
                    : "bg-status-warning-soft text-on-status-warning-soft"
            }`}
          >
            {!data.connected
              ? "Agent Disconnected"
              : data.dashboard?.capture?.status || "Monitoring Stopped"}
          </span>
        </header>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-md text-body-sm">
          <div className="rounded-md bg-surface-subtle border border-border-subtle p-gutter-md">
            <div className="text-on-surface-muted mb-1">Interface</div>
            <div className="font-mono text-on-surface font-medium truncate">
              {data.dashboard?.capture?.interface || "—"}
            </div>
          </div>
          <div className="rounded-md bg-surface-subtle border border-border-subtle p-gutter-md">
            <div className="text-on-surface-muted mb-1">Captured (Session)</div>
            <div className="font-metric text-title-md text-on-surface tabular-nums">
              {(data.dashboard?.capture?.captured_packets ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-md bg-surface-subtle border border-border-subtle p-gutter-md">
            <div className="text-on-surface-muted mb-1">Persisted / Dropped</div>
            <div className="font-metric text-title-md text-on-surface tabular-nums">
              {(data.dashboard?.capture?.persisted_packets ?? 0).toLocaleString()} /{" "}
              {(data.dashboard?.capture?.dropped_packets ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-md bg-surface-subtle border border-border-subtle p-gutter-md">
            <div className="text-on-surface-muted mb-1">Npcap / Filter</div>
            <div className="font-mono text-on-surface font-medium truncate">
              {data.dashboard?.capture?.npcap_enabled ? "Npcap ON" : "Fallback"} ·{" "}
              {data.dashboard?.capture?.bpf_filter || "all"}
            </div>
          </div>
          {data.dashboard?.capture?.hostname && (
            <div className="rounded-md bg-surface-subtle border border-border-subtle p-gutter-md">
              <div className="text-on-surface-muted mb-1">Agent Host</div>
              <div className="font-mono text-on-surface font-medium truncate">
                {data.dashboard.capture.hostname}
              </div>
            </div>
          )}
          {data.dashboard?.capture?.last_heartbeat && (
            <div className="rounded-md bg-surface-subtle border border-border-subtle p-gutter-md">
              <div className="text-on-surface-muted mb-1">Last Heartbeat</div>
              <div className="tabular-nums text-on-surface font-medium">
                {data.dashboard.capture.heartbeat_age_sec !== undefined &&
                data.dashboard.capture.heartbeat_age_sec !== null
                  ? `${data.dashboard.capture.heartbeat_age_sec.toFixed(0)}s ago`
                  : formatUtcTimestamp(data.dashboard.capture.last_heartbeat)}
              </div>
            </div>
          )}
          {data.dashboard?.capture?.pending_queue_size !== undefined && (
            <div className="rounded-md bg-surface-subtle border border-border-subtle p-gutter-md">
              <div className="text-on-surface-muted mb-1">Offline Queue</div>
              <div className="font-metric text-title-md text-on-surface tabular-nums">
                {data.dashboard.capture.pending_queue_size.toLocaleString()}
              </div>
            </div>
          )}
        </div>

        {data.dashboard?.capture?.last_error && (
          <div className="mt-gutter-md rounded-md border border-status-red/40 bg-status-red-soft px-gutter-md py-gutter-sm text-body-sm text-on-status-red-soft">
            <strong>Last Capture Error:</strong> {data.dashboard.capture.last_error}
          </div>
        )}
      </article>

      {/* Host metrics status */}
      <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-lg flex items-start gap-gutter-md text-body-sm text-on-surface-subtle">
        <Info className="w-4 h-4 text-traffic-blue shrink-0 mt-0.5" />
        <div>
          <strong className="text-on-surface font-semibold">
            Host Resource Telemetry — Under Development:
          </strong>{" "}
          CPU, Memory, and Disk utilization charts require a system-metrics
          endpoint (e.g., via{" "}
          <code className="font-mono text-[11px] bg-surface-muted px-1 rounded">
            psutil
          </code>
          ) in the FastAPI backend. No synthetic host utilization graphs are
          shown.
        </div>
      </article>
    </div>
  );
}
