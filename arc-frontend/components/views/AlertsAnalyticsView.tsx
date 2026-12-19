"use client";

import React, { useMemo, useState } from "react";
import {
  PieChart as PieChartIcon,
  FileText,
  BarChart3,
  Loader2,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import type { ArcTelemetryState } from "@/lib/types";
import { formatUtcTimestamp, getSeverityBadgeClass } from "@/lib/api";

interface AlertsAnalyticsViewProps {
  data: ArcTelemetryState;
  generatingAlerts: boolean;
  onGenerateAlerts: () => void;
}

const SEV_COLORS: Record<string, string> = {
  Critical: "#EF4444",
  High: "#FF5E1A",
  Medium: "#FACC15",
  Low: "#1D8CF8",
};

const CAT_COLORS = [
  "bg-traffic-blue",
  "bg-series-purple",
  "bg-accent",
  "bg-series-teal",
  "bg-on-surface-muted",
];

export function AlertsAnalyticsView({
  data,
  generatingAlerts,
  onGenerateAlerts,
}: AlertsAnalyticsViewProps) {
  const [severityFilter, setSeverityFilter] = useState("ALL");

  const { severities, categories, filteredAlerts } = useMemo(() => {
    const sevMap = new Map<string, number>();
    const catMap = new Map<string, number>();

    for (const a of data.alerts) {
      const sev = a.severity || "Low";
      sevMap.set(sev, (sevMap.get(sev) || 0) + 1);
      const cat = a.category || "Security Alert";
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
    }

    const total = data.alerts.length;
    const sevOrder = ["Critical", "High", "Medium", "Low"];
    const sevList = sevOrder
      .map((name) => ({
        name,
        value: sevMap.get(name) || 0,
        pct: total > 0 ? (((sevMap.get(name) || 0) / total) * 100).toFixed(1) : "0.0",
        color: SEV_COLORS[name] || "#1D8CF8",
      }))
      .filter((s) => s.value > 0);

    const catList = Array.from(catMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({
        name,
        count,
        pct: total > 0 ? (count / total) * 100 : 0,
      }));

    const filtered = data.alerts.filter((a) => {
      if (severityFilter === "ALL") return true;
      return (a.severity || "").toLowerCase() === severityFilter.toLowerCase();
    });

    return {
      severities: sevList,
      categories: catList,
      filteredAlerts: filtered,
    };
  }, [data.alerts, severityFilter]);

  const topCategory = categories[0];
  const criticalCount = data.alerts.filter(
    (a) => (a.severity || "").toLowerCase() === "critical"
  ).length;
  const newCount = data.alerts.filter(
    (a) => (a.status || "").toLowerCase() === "new"
  ).length;

  return (
    <div className="space-y-gutter-lg">
      {/* Top Row: Severity Donut + Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <article className="lg:col-span-5 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between min-h-[270px]">
          <header className="flex items-center justify-between mb-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <PieChartIcon className="w-[18px] h-[18px] text-on-surface" />
              <h2 className="font-title text-title-md text-on-surface">
                Alerts by Severity
              </h2>
            </div>
          </header>

          {severities.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-body-sm text-on-surface-muted">
              No saved alerts in database.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-gutter-md my-auto">
              <div className="relative w-40 h-40 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={severities}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={70}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {severities.map((entry) => (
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
                    {data.alertsTotal}
                  </span>
                  <span className="text-[11px] text-on-surface-subtle">
                    Total Alerts
                  </span>
                </div>
              </div>

              <div className="w-full sm:flex-1 space-y-2 text-body-md">
                {severities.map((s) => (
                  <div
                    key={s.name}
                    className="flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: s.color }}
                      />
                      {s.name}
                    </span>
                    <span className="tabular-nums font-medium">
                      {s.pct}%{" "}
                      <span className="text-on-surface-muted font-normal">
                        ({s.value})
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>

        <article className="lg:col-span-7 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between min-h-[270px]">
          <header className="flex items-center justify-between mb-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <FileText className="w-[18px] h-[18px] text-on-surface" />
              <h2 className="font-title text-title-md text-on-surface">
                Alert Category Distribution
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

          {categories.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-body-sm text-on-surface-muted">
              Generate alerts to populate category distribution.
            </div>
          ) : (
            <div className="space-y-3 text-body-md my-auto">
              {categories.map((cat, idx) => (
                <div
                  key={cat.name}
                  className="flex items-center gap-gutter-md"
                >
                  <span className="w-44 shrink-0 truncate font-medium text-on-surface">
                    {cat.name}
                  </span>
                  <div className="flex-1 h-3 bg-surface-muted rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        CAT_COLORS[idx % CAT_COLORS.length]
                      }`}
                      style={{ width: `${Math.max(4, cat.pct)}%` }}
                    />
                  </div>
                  <span className="w-16 text-right tabular-nums text-body-sm font-medium">
                    {cat.pct.toFixed(1)}% ({cat.count})
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>

      {/* Bottom Row: Full Table + Live Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <article className="lg:col-span-8 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex flex-wrap items-center justify-between gap-2 mb-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <FileText className="w-[18px] h-[18px] text-on-surface" />
              <h2 className="font-title text-title-md text-on-surface">
                Security Alert History ({filteredAlerts.length})
              </h2>
            </div>

            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="px-3 py-1.5 rounded border border-border-subtle bg-surface-card text-body-sm text-on-surface focus:outline-none"
            >
              <option value="ALL">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[660px]">
              <thead>
                <tr className="border-b border-border-subtle text-on-surface-subtle">
                  <th className="py-gutter-xs pr-2 font-label text-label-sm">ID</th>
                  <th className="py-gutter-xs px-2 font-label text-label-sm">Time</th>
                  <th className="py-gutter-xs px-2 font-label text-label-sm">Alert</th>
                  <th className="py-gutter-xs px-2 font-label text-label-sm">Severity</th>
                  <th className="py-gutter-xs px-2 font-label text-label-sm">Flow ID</th>
                  <th className="py-gutter-xs pl-2 font-label text-label-sm text-right">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-body-sm">
                {filteredAlerts.map((alert) => (
                  <tr key={alert.id} className="hover:bg-surface-subtle">
                    <td className="py-gutter-sm pr-2 tabular-nums text-on-surface-muted">
                      #{alert.id}
                    </td>
                    <td className="py-gutter-sm px-2 tabular-nums text-on-surface-subtle whitespace-nowrap">
                      {formatUtcTimestamp(alert.timestamp)}
                    </td>
                    <td className="py-gutter-sm px-2">
                      <div className="font-medium text-on-surface">
                        {alert.category}
                      </div>
                      {alert.explanation && (
                        <div className="text-[11px] text-on-surface-muted truncate max-w-xs">
                          {alert.explanation}
                        </div>
                      )}
                    </td>
                    <td className="py-gutter-sm px-2">
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full text-label-sm ${getSeverityBadgeClass(
                          alert.severity
                        )}`}
                      >
                        {alert.severity}
                      </span>
                    </td>
                    <td className="py-gutter-sm px-2 font-mono text-mono-sm">
                      {alert.flow_id}
                    </td>
                    <td className="py-gutter-sm pl-2 text-right">
                      <span className="px-gutter-sm py-0.5 rounded-full bg-surface-muted text-on-surface-subtle text-label-sm">
                        {alert.status || "New"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredAlerts.length === 0 && (
              <div className="py-10 text-center text-body-sm text-on-surface-muted">
                No alerts match the selected filter.
              </div>
            )}
          </div>
        </article>

        <article className="lg:col-span-4 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col">
          <header className="flex items-center gap-gutter-sm mb-gutter-md">
            <BarChart3 className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Alert Insights
            </h2>
          </header>

          <ul className="space-y-gutter-md text-body-md text-on-surface-subtle">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-traffic-blue shrink-0 mt-0.5" />
              <span>
                <strong className="text-on-surface tabular-nums">
                  {data.alertsTotal}
                </strong>{" "}
                total alert record{data.alertsTotal === 1 ? "" : "s"} stored in
                SQLite.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-status-red shrink-0 mt-0.5" />
              <span>
                <strong className="text-on-surface tabular-nums">
                  {criticalCount}
                </strong>{" "}
                critical severity alert{criticalCount === 1 ? "" : "s"} present.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-accent shrink-0 mt-0.5" />
              <span>
                {topCategory ? (
                  <>
                    Most frequent category:{" "}
                    <strong className="text-on-surface">
                      {topCategory.name}
                    </strong>{" "}
                    ({topCategory.pct.toFixed(1)}%).
                  </>
                ) : (
                  "No dominant alert category recorded yet."
                )}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-status-green shrink-0 mt-0.5" />
              <span>
                <strong className="text-on-surface tabular-nums">
                  {newCount}
                </strong>{" "}
                alert{newCount === 1 ? "" : "s"} currently marked{" "}
                <strong className="text-on-surface">New</strong>.
              </span>
            </li>
          </ul>
        </article>
      </div>
    </div>
  );
}
