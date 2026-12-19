"use client";

import React, { useMemo, useState } from "react";
import { Layers, ChevronDown } from "lucide-react";
import type {
  AlertRecord,
  DashboardResponse,
  ThreatRecord,
  TrafficRecord,
} from "@/lib/types";
import { computeAverageEntropy, countUniqueFlows } from "@/lib/api";

interface NetworkOverviewProps {
  dashboard: DashboardResponse | null;
  traffic: TrafficRecord[];
  threats: ThreatRecord[];
  alerts: AlertRecord[];
  latencyMs: number | null;
  loading: boolean;
}

type FilterMode = "ALL" | "TCP" | "UDP" | "DNS";

const FILTER_LABELS: Record<FilterMode, string> = {
  ALL: "All Records",
  TCP: "TCP Traffic",
  UDP: "UDP Traffic",
  DNS: "DNS Only",
};

export function NetworkOverview({
  dashboard,
  traffic,
  threats,
  alerts,
  latencyMs,
  loading,
}: NetworkOverviewProps) {
  const [filter, setFilter] = useState<FilterMode>("ALL");
  const [open, setOpen] = useState(false);

  const metrics = useMemo(() => {
    const filteredTraffic = traffic.filter((r) => {
      if (filter === "TCP") return r.protocol.toUpperCase() === "TCP";
      if (filter === "UDP") return r.protocol.toUpperCase() === "UDP";
      if (filter === "DNS") return Boolean(r.is_dns);
      return true;
    });

    const filteredThreats = threats.filter((t) => {
      if (filter === "TCP") return t.protocol.toUpperCase() === "TCP";
      if (filter === "UDP") return t.protocol.toUpperCase() === "UDP";
      if (filter === "DNS") return Boolean(t.is_dns);
      return true;
    });

    const totalFlows =
      filter === "ALL"
        ? dashboard?.flow_metrics?.active_flows ??
          dashboard?.iat?.flow_count ??
          countUniqueFlows(filteredTraffic)
        : countUniqueFlows(filteredTraffic);

    const packetsAnalyzed =
      filter === "ALL"
        ? dashboard?.total_packets ?? filteredTraffic.length
        : filteredTraffic.length;

    const pps =
      filter === "ALL" ? dashboard?.flow_metrics?.packets_per_second ?? null : null;

    const threatsDetected = filteredThreats.length;

    const criticalAlerts = alerts.filter(
      (a) => (a.severity || "").toLowerCase() === "critical"
    ).length;

    const highAlerts = alerts.filter(
      (a) => (a.severity || "").toLowerCase() === "high"
    ).length;

    const averageEntropy = computeAverageEntropy(dashboard?.entropy);

    return {
      totalFlows,
      packetsAnalyzed,
      threatsDetected,
      criticalAlerts,
      highAlerts,
      averageEntropy,
      pps,
    };
  }, [dashboard, traffic, threats, alerts, filter]);

  const skeleton = loading && traffic.length === 0;

  return (
    <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between min-h-[320px]">
      <header className="flex items-center justify-between mb-gutter-lg gap-2">
        <div className="flex items-center gap-gutter-sm">
          <Layers className="w-[18px] h-[18px] text-on-surface" />
          <h2 className="font-title text-title-md text-on-surface">
            Network Overview
          </h2>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-border-subtle bg-surface-card text-body-sm text-on-surface hover:bg-surface-subtle transition-colors"
          >
            <span>{FILTER_LABELS[filter]}</span>
            <ChevronDown className="w-3.5 h-3.5 text-on-surface-subtle" />
          </button>

          {open && (
            <div className="absolute right-0 mt-1 w-36 bg-surface-card border border-border-subtle rounded-md card-shadow py-1 z-20 text-body-sm">
              {(Object.keys(FILTER_LABELS) as FilterMode[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setFilter(key);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 hover:bg-surface-subtle ${
                    filter === key
                      ? "font-semibold text-on-surface"
                      : "text-on-surface-subtle"
                  }`}
                >
                  {FILTER_LABELS[key]}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Connected Node 3-Tier Layout matching Stitch */}
      <div className="relative py-gutter-sm my-auto">
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none hidden sm:block"
          viewBox="0 0 500 220"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M 85 45 L 250 45 L 415 45"
            stroke="#E5E7EB"
            strokeWidth="1"
            fill="none"
          />
          <path
            d="M 85 45 L 85 170 L 185 170"
            stroke="#E5E7EB"
            strokeWidth="1"
            fill="none"
          />
          <path
            d="M 415 45 L 415 170 L 315 170"
            stroke="#E5E7EB"
            strokeWidth="1"
            fill="none"
          />
          <path
            d="M 250 72 L 250 112"
            stroke="#E5E7EB"
            strokeWidth="1"
            fill="none"
          />
        </svg>

        {/* Tier 1 */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-gutter-md items-center">
          <div className="bg-surface-card border border-border-subtle rounded-md p-gutter-md text-center card-shadow">
            <div className="font-body text-body-sm text-on-surface-subtle mb-gutter-xs">
              Total Flows
            </div>
            <div className="font-metric text-metric-md text-on-surface tabular-nums">
              {skeleton ? "…" : metrics.totalFlows.toLocaleString()}
            </div>
          </div>

          <div className="bg-surface-card border border-border-subtle rounded-md p-gutter-md text-center card-shadow sm:translate-y-2">
            <div className="font-body text-body-sm text-on-surface-subtle mb-gutter-xs">
              Packets Analyzed
            </div>
            <div className="font-metric text-metric-md text-on-surface tabular-nums">
              {skeleton ? "…" : metrics.packetsAnalyzed.toLocaleString()}
            </div>
            {metrics.pps !== null && metrics.pps > 0 && (
              <div className="text-[11px] text-on-surface-muted mt-0.5 tabular-nums">
                {metrics.pps.toFixed(1)} pkt/s
              </div>
            )}
          </div>

          <div className="bg-surface-card border border-border-subtle rounded-md p-gutter-md text-center card-shadow">
            <div className="font-body text-body-sm text-on-surface-subtle mb-gutter-xs">
              Threats Detected
            </div>
            <div className="font-metric text-metric-md text-on-surface tabular-nums">
              {skeleton ? "…" : metrics.threatsDetected.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Tier 2 */}
        <div className="relative z-10 flex justify-center my-gutter-md">
          <div
            className="bg-surface-card border border-border-subtle rounded-md px-gutter-xl py-gutter-md text-center card-shadow w-48"
            title={`${metrics.criticalAlerts} Critical · ${metrics.highAlerts} High severity alerts`}
          >
            <div className="font-body text-body-sm text-on-surface-subtle mb-gutter-xs">
              Critical Alerts
            </div>
            <div className="font-metric text-metric-md text-on-surface tabular-nums">
              {skeleton ? "…" : metrics.criticalAlerts.toLocaleString()}
            </div>
            {metrics.highAlerts > 0 && (
              <div className="text-[11px] text-on-accent-soft mt-0.5 tabular-nums">
                +{metrics.highAlerts} High
              </div>
            )}
          </div>
        </div>

        {/* Tier 3 */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-gutter-md sm:gap-gutter-xl sm:px-gutter-lg">
          <div className="bg-surface-card border border-border-subtle rounded-md p-gutter-md text-center card-shadow">
            <div className="font-body text-body-sm text-on-surface-subtle mb-gutter-xs">
              Average Entropy
            </div>
            <div className="font-metric text-metric-md text-on-surface tabular-nums">
              {skeleton ? "…" : metrics.averageEntropy.toFixed(2)}
            </div>
          </div>

          <div className="bg-surface-card border border-border-subtle rounded-md p-gutter-md text-center card-shadow">
            <div className="font-body text-body-sm text-on-surface-subtle mb-gutter-xs">
              API Latency
            </div>
            <div className="font-metric text-metric-md text-on-surface tabular-nums">
              {latencyMs !== null ? `${latencyMs} ms` : "—"}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
