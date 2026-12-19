"use client";

import React, { useMemo, useState } from "react";
import {
  Radar,
  PieChart as PieChartIcon,
  ShieldAlert,
  Loader2,
  Sparkles,
} from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import type { ArcTelemetryState, ThreatRecord } from "@/lib/types";
import { ThreatTrendChart } from "../ThreatTrendChart";
import { formatUtcTimestamp, getSeverityBadgeClass } from "@/lib/api";

interface ThreatsViewProps {
  data: ArcTelemetryState;
  generatingAlerts: boolean;
  onGenerateAlerts: () => void;
}

const CHART_COLORS = [
  "#FF5E1A",
  "#111827",
  "#FACC15",
  "#9333EA",
  "#1D8CF8",
  "#14B8A6",
];

export function ThreatsView({
  data,
  generatingAlerts,
  onGenerateAlerts,
}: ThreatsViewProps) {
  const [selected, setSelected] = useState<ThreatRecord | null>(null);

  const activeThreat = selected || data.threats[0] || null;

  const distribution = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of data.threats) {
      const cat = t.category || "Unusual Network Traffic";
      map.set(cat, (map.get(cat) || 0) + 1);
    }
    const total = data.threats.length;
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], idx) => ({
        name,
        value,
        pct: total > 0 ? ((value / total) * 100).toFixed(1) : "0.0",
        color: CHART_COLORS[idx % CHART_COLORS.length],
      }));
  }, [data.threats]);

  const highCount = data.threats.filter(
    (t) =>
      (t.severity || "").toLowerCase() === "high" ||
      (t.severity || "").toLowerCase() === "critical"
  ).length;

  const avgScore = useMemo(() => {
    if (data.threats.length === 0) return null;
    const sum = data.threats.reduce((acc, t) => acc + (t.anomaly_score || 0), 0);
    return (sum / data.threats.length).toFixed(4);
  }, [data.threats]);

  return (
    <div className="space-y-gutter-lg">
      {/* KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="text-body-sm text-on-surface-subtle mb-1">
            Total Anomalies
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums">
            {data.threats.length.toLocaleString()}
          </div>
        </div>
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="text-body-sm text-on-surface-subtle mb-1">
            High / Critical
          </div>
          <div className="font-metric text-metric-lg text-on-accent-soft tabular-nums">
            {highCount.toLocaleString()}
          </div>
        </div>
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="text-body-sm text-on-surface-subtle mb-1">
            Threat Categories
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums">
            {distribution.length}
          </div>
        </div>
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="text-body-sm text-on-surface-subtle mb-1">
            Mean Anomaly Score
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums font-mono">
            {avgScore ?? "—"}
          </div>
        </div>
      </section>

      {/* Trend & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-7">
          <ThreatTrendChart
            threats={data.threats}
            alerts={data.alerts}
            threatsMessage={data.threatsMessage}
            loading={data.loading}
            error={data.error}
          />
        </div>

        <article className="lg:col-span-5 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between min-h-[340px]">
          <header className="flex items-center justify-between mb-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <PieChartIcon className="w-[18px] h-[18px] text-on-surface" />
              <h2 className="font-title text-title-md text-on-surface">
                Threat Distribution
              </h2>
            </div>
          </header>

          {distribution.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-body-sm text-on-surface-muted text-center px-4">
              {data.threatsMessage || "No classified threats available yet."}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-gutter-md my-auto">
              <div className="relative w-40 h-40 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={distribution}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={70}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {distribution.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: "8px",
                        borderColor: "#E5E7EB",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-metric text-headline-lg text-on-surface tabular-nums">
                    {data.threats.length}
                  </span>
                  <span className="text-[11px] text-on-surface-subtle">
                    Total
                  </span>
                </div>
              </div>

              <div className="w-full sm:flex-1 space-y-2 text-body-sm">
                {distribution.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="tabular-nums shrink-0 font-medium">
                      {item.pct}% ({item.value})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>
      </div>

      {/* Table + Selected Threat Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <article className="lg:col-span-8 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex flex-wrap items-center justify-between gap-2 mb-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <Radar className="w-[18px] h-[18px] text-on-surface" />
              <h2 className="font-title text-title-md text-on-surface">
                Detected Threats{" "}
                <span className="font-normal text-on-surface-subtle">
                  (Isolation Forest)
                </span>
              </h2>
            </div>

            <button
              type="button"
              onClick={onGenerateAlerts}
              disabled={generatingAlerts || !data.connected}
              className="inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded bg-ink-dark text-on-ink-dark text-label-sm font-label hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {generatingAlerts ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Generate Alerts</span>
            </button>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[620px]">
              <thead>
                <tr className="border-b border-border-subtle text-on-surface-subtle">
                  <th className="py-gutter-sm pr-2 font-label text-label-sm">#</th>
                  <th className="py-gutter-sm px-2 font-label text-label-sm">Category</th>
                  <th className="py-gutter-sm px-2 font-label text-label-sm">Severity</th>
                  <th className="py-gutter-sm px-2 font-label text-label-sm">Score</th>
                  <th className="py-gutter-sm px-2 font-label text-label-sm">Flow ID</th>
                  <th className="py-gutter-sm pl-2 font-label text-label-sm">Source → Dest</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-body-sm">
                {data.threats.map((threat, idx) => {
                  const isActive = activeThreat?.id === threat.id;
                  return (
                    <tr
                      key={`${threat.id}-${idx}`}
                      onClick={() => setSelected(threat)}
                      className={`cursor-pointer transition-colors ${
                        isActive ? "bg-surface-muted" : "hover:bg-surface-subtle"
                      }`}
                    >
                      <td className="py-gutter-sm pr-2 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-gutter-sm px-2 font-medium text-on-surface">
                        {threat.category}
                      </td>
                      <td className="py-gutter-sm px-2">
                        <span
                          className={`px-gutter-sm py-0.5 rounded-full text-label-sm ${getSeverityBadgeClass(
                            threat.severity
                          )}`}
                        >
                          {threat.severity}
                        </span>
                      </td>
                      <td className="py-gutter-sm px-2 font-mono text-mono-sm tabular-nums">
                        {threat.anomaly_score.toFixed(4)}
                      </td>
                      <td className="py-gutter-sm px-2 font-mono text-mono-sm">
                        {threat.flow_id}
                      </td>
                      <td className="py-gutter-sm pl-2 font-mono text-mono-sm text-on-surface-subtle">
                        {threat.src_ip} → {threat.dst_ip}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {data.threats.length === 0 && (
              <div className="py-10 text-center text-body-sm text-on-surface-muted">
                {data.threatsMessage || "No anomalous traffic detected."}
              </div>
            )}
          </div>
        </article>

        <article className="lg:col-span-4 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col">
          <header className="flex items-center gap-gutter-sm mb-gutter-md">
            <ShieldAlert className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Threat Details
            </h2>
          </header>

          {!activeThreat ? (
            <div className="flex-1 flex items-center justify-center text-body-sm text-on-surface-muted text-center py-8">
              Select a detected threat row to inspect metadata and model
              explanation.
            </div>
          ) : (
            <div className="space-y-gutter-md text-body-sm">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-title text-headline-md text-on-surface">
                  {activeThreat.category}
                </h3>
                <span
                  className={`px-gutter-md py-0.5 rounded-full text-label-sm shrink-0 ${getSeverityBadgeClass(
                    activeThreat.severity
                  )}`}
                >
                  {activeThreat.severity}
                </span>
              </div>

              <p className="text-on-surface-subtle">
                {activeThreat.explanation}
              </p>

              <div className="border border-border-subtle rounded-md divide-y divide-border-subtle">
                <div className="px-3 py-2 flex justify-between gap-2">
                  <span className="text-on-surface-muted">Flow ID</span>
                  <span className="font-mono text-mono-sm">
                    {activeThreat.flow_id}
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between gap-2">
                  <span className="text-on-surface-muted">Source IP</span>
                  <span className="font-mono text-mono-sm">
                    {activeThreat.src_ip}
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between gap-2">
                  <span className="text-on-surface-muted">Destination IP</span>
                  <span className="font-mono text-mono-sm">
                    {activeThreat.dst_ip}
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between gap-2">
                  <span className="text-on-surface-muted">Protocol / Size</span>
                  <span className="tabular-nums">
                    {activeThreat.protocol} ·{" "}
                    {activeThreat.packet_size.toLocaleString()} B
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between gap-2">
                  <span className="text-on-surface-muted">Anomaly Score</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {activeThreat.anomaly_score.toFixed(4)}
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between gap-2">
                  <span className="text-on-surface-muted">Timestamp</span>
                  <span className="tabular-nums text-right">
                    {formatUtcTimestamp(activeThreat.timestamp)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
