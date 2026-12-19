"use client";

import React from "react";
import { Activity, Layers, Timer, Info } from "lucide-react";
import type { ArcTelemetryState } from "@/lib/types";

interface BehaviouralViewProps {
  data: ArcTelemetryState;
}

export function BehaviouralView({ data }: BehaviouralViewProps) {
  const entropy = data.dashboard?.entropy;
  const iat = data.dashboard?.iat;

  const entropyBars = [
    {
      label: "Destination Port Entropy",
      value: entropy?.destination_port_entropy ?? 0,
      color: "bg-traffic-blue",
    },
    {
      label: "Source IP Entropy",
      value: entropy?.source_ip_entropy ?? 0,
      color: "bg-accent",
    },
    {
      label: "Protocol Entropy",
      value: entropy?.protocol_entropy ?? 0,
      color: "bg-series-purple",
    },
  ];

  const flowEntries = Object.entries(iat?.flow_iat || {});

  return (
    <div className="space-y-gutter-lg">
      {/* Summary KPI cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="text-body-sm text-on-surface-subtle mb-1">
            Flows Analyzed
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums">
            {(iat?.flow_count ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="text-body-sm text-on-surface-subtle mb-1">
            Mean IAT (sec)
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums font-mono">
            {(iat?.mean_iat ?? 0).toFixed(4)}
          </div>
        </div>
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="text-body-sm text-on-surface-subtle mb-1">
            Max IAT (sec)
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums font-mono">
            {(iat?.max_iat ?? 0).toFixed(4)}
          </div>
        </div>
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="text-body-sm text-on-surface-subtle mb-1">
            IAT Std Dev
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums font-mono">
            {(iat?.std_iat ?? 0).toFixed(4)}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        {/* Shannon Entropy Card */}
        <article className="lg:col-span-5 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex items-center gap-gutter-sm mb-gutter-lg">
            <Layers className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Shannon Entropy Profile
            </h2>
          </header>

          <div className="space-y-gutter-xl">
            {entropyBars.map((item) => {
              const pct = Math.min(100, Math.max(0, (item.value / 5) * 100));
              return (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-body-md mb-1.5">
                    <span className="text-on-surface-subtle">{item.label}</span>
                    <span className="font-mono font-semibold text-on-surface tabular-nums">
                      {item.value.toFixed(4)}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-surface-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.color} transition-all`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <p className="mt-gutter-xl text-body-sm text-on-surface-muted bg-surface-subtle border border-border-subtle rounded-md p-gutter-md">
            Higher destination-port entropy can indicate port scanning; lower
            source-IP entropy with bursty intervals may indicate single-host
            beaconing. Values are normalized against a 5-bit reference bar.
          </p>
        </article>

        {/* Per-Flow IAT Table */}
        <article className="lg:col-span-7 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex items-center gap-gutter-sm mb-gutter-md">
            <Timer className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Inter-Arrival Time (IAT) by Flow
            </h2>
          </header>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[520px]">
              <thead>
                <tr className="border-b border-border-subtle text-on-surface-subtle">
                  <th className="py-gutter-sm pr-3 font-label text-label-sm">
                    Flow ID
                  </th>
                  <th className="py-gutter-sm px-3 font-label text-label-sm text-right">
                    Mean (s)
                  </th>
                  <th className="py-gutter-sm px-3 font-label text-label-sm text-right">
                    Min (s)
                  </th>
                  <th className="py-gutter-sm px-3 font-label text-label-sm text-right">
                    Max (s)
                  </th>
                  <th className="py-gutter-sm pl-3 font-label text-label-sm text-right">
                    Std Dev
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-body-sm">
                {flowEntries.map(([flowId, stats]) => (
                  <tr key={flowId} className="hover:bg-surface-subtle">
                    <td className="py-gutter-sm pr-3 font-mono text-mono-sm text-on-surface">
                      {flowId}
                    </td>
                    <td className="py-gutter-sm px-3 text-right font-mono tabular-nums">
                      {stats.mean_iat.toFixed(4)}
                    </td>
                    <td className="py-gutter-sm px-3 text-right font-mono tabular-nums text-on-surface-subtle">
                      {stats.min_iat.toFixed(4)}
                    </td>
                    <td className="py-gutter-sm px-3 text-right font-mono tabular-nums text-on-surface-subtle">
                      {stats.max_iat.toFixed(4)}
                    </td>
                    <td className="py-gutter-sm pl-3 text-right font-mono tabular-nums">
                      {stats.std_iat.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {flowEntries.length === 0 && (
              <div className="py-10 text-center text-body-sm text-on-surface-muted flex flex-col items-center gap-2">
                <Activity className="w-6 h-6 text-on-surface-muted" />
                <span>
                  No flow timing data available yet. Flows require multiple
                  timestamped packets to compute IAT intervals.
                </span>
              </div>
            )}
          </div>
        </article>
      </div>

      {/* Notice for heatmap feature under development */}
      <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-lg flex items-start gap-gutter-md text-body-sm text-on-surface-subtle">
        <Info className="w-4 h-4 text-traffic-blue shrink-0 mt-0.5" />
        <div>
          <strong className="text-on-surface font-semibold">
            User-Entity Heatmap — Under Development:
          </strong>{" "}
          Identity-level behavioural heatmaps (login failures, privilege
          escalations, user accounts) are not yet emitted by the current
          metadata-only FastAPI backend. Entropy and IAT metrics above are live.
        </div>
      </article>
    </div>
  );
}
