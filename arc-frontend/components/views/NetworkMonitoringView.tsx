"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  Network,
  Server,
  Layers,
  HardDrive,
  PieChart as PieChartIcon,
  Wifi,
  Search,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from "recharts";
import type { ArcTelemetryState } from "@/lib/types";
import { TrafficChart } from "../TrafficChart";
import { countUniqueFlows, formatBytes } from "@/lib/api";

interface NetworkMonitoringViewProps {
  data: ArcTelemetryState;
}

const PROTO_COLORS: Record<string, string> = {
  TCP: "#FF5E1A",
  UDP: "#1D8CF8",
  ICMP: "#9333EA",
  TLS: "#FACC15",
};

const FALLBACK_COLORS = ["#14B8A6", "#64748B", "#D1D5DB"];

export function NetworkMonitoringView({ data }: NetworkMonitoringViewProps) {
  const [query, setQuery] = useState("");
  const [protocolFilter, setProtocolFilter] = useState("ALL");

  const stats = useMemo(() => {
    const counts = new Map<string, number>();
    let bytes = 0;

    for (const r of data.traffic) {
      const proto = (r.protocol || "OTHER").toUpperCase();
      counts.set(proto, (counts.get(proto) || 0) + 1);
      bytes += r.packet_size || 0;
    }

    const backendProto = data.dashboard?.protocol_distribution;
    const effectiveCounts =
      backendProto && Object.keys(backendProto).length > 0
        ? new Map<string, number>(
            Object.entries(backendProto).map(([k, v]) => [k.toUpperCase(), v])
          )
        : counts;

    const total = Array.from(effectiveCounts.values()).reduce((a, b) => a + b, 0);
    const protocolSeries = Array.from(effectiveCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], idx) => ({
        name,
        value,
        pct: total > 0 ? ((value / total) * 100).toFixed(1) : "0.0",
        color:
          PROTO_COLORS[name] || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
      }));

    return {
      totalPackets: data.dashboard?.total_packets ?? data.traffic.length,
      totalFlows:
        data.dashboard?.flow_metrics?.active_flows ??
        data.dashboard?.iat?.flow_count ??
        countUniqueFlows(data.traffic),
      tcpCount: effectiveCounts.get("TCP") || 0,
      udpCount: effectiveCounts.get("UDP") || 0,
      totalBytes: data.dashboard?.flow_metrics?.total_bytes ?? bytes,
      protocolSeries,
    };
  }, [data.traffic, data.dashboard]);

  const anomalyFlows = useMemo(
    () => new Set(data.threats.map((t) => t.flow_id)),
    [data.threats]
  );

  const filteredTraffic = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...data.traffic]
      .reverse()
      .filter((r) => {
        if (
          protocolFilter !== "ALL" &&
          r.protocol.toUpperCase() !== protocolFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          r.src_ip.toLowerCase().includes(q) ||
          r.dst_ip.toLowerCase().includes(q) ||
          r.flow_id.toLowerCase().includes(q) ||
          r.protocol.toLowerCase().includes(q)
        );
      });
  }, [data.traffic, query, protocolFilter]);

  const kpis = [
    { label: "Total Packets", value: stats.totalPackets.toLocaleString(), icon: Activity },
    { label: "Total Flows", value: stats.totalFlows.toLocaleString(), icon: Network },
    { label: "TCP Records", value: stats.tcpCount.toLocaleString(), icon: Server },
    { label: "UDP Records", value: stats.udpCount.toLocaleString(), icon: Layers },
    { label: "Total Volume", value: formatBytes(stats.totalBytes), icon: HardDrive },
  ];

  return (
    <div className="space-y-gutter-lg">
      {/* 5 KPI Cards matching Stitch */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md">
        {kpis.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg"
          >
            <div className="flex items-center gap-gutter-sm text-body-sm text-on-surface-subtle mb-gutter-sm">
              <Icon className="w-4 h-4 text-on-surface" />
              <span>{label}</span>
            </div>
            <div className="font-metric text-metric-lg text-on-surface tabular-nums">
              {data.loading && data.traffic.length === 0 ? "…" : value}
            </div>
          </div>
        ))}
      </section>

      {/* Traffic Chart & Protocol Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <div className="lg:col-span-7">
          <TrafficChart
            traffic={data.traffic}
            loading={data.loading}
            error={data.error}
          />
        </div>

        <article className="lg:col-span-5 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between min-h-[340px]">
          <header className="flex items-center justify-between mb-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <PieChartIcon className="w-[18px] h-[18px] text-on-surface" />
              <h2 className="font-title text-title-md text-on-surface">
                Protocol Distribution
              </h2>
            </div>
          </header>

          {stats.protocolSeries.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-body-sm text-on-surface-muted">
              No protocol records available.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-gutter-lg my-auto">
              <div className="relative w-44 h-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.protocolSeries}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {stats.protocolSeries.map((entry) => (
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
                  <span className="font-metric text-headline-md text-on-surface tabular-nums">
                    {stats.totalPackets.toLocaleString()}
                  </span>
                  <span className="text-[11px] text-on-surface-subtle">
                    Packets
                  </span>
                </div>
              </div>

              <div className="w-full sm:flex-1 space-y-gutter-sm text-body-md">
                {stats.protocolSeries.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="tabular-nums font-medium shrink-0">
                      {item.pct}%{" "}
                      <span className="text-on-surface-muted font-normal">
                        ({item.value})
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>
      </div>

      {/* Live Network Traffic Table */}
      <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md mb-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <Wifi className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Captured Metadata Records ({filteredTraffic.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div className="relative">
              <Search className="w-4 h-4 text-on-surface-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter IP, flow ID..."
                className="pl-8 pr-3 py-1.5 rounded border border-border-subtle bg-surface-subtle text-body-sm text-on-surface placeholder-on-surface-muted focus:outline-none focus:ring-2 focus:ring-traffic-blue/30"
              />
            </div>

            <select
              value={protocolFilter}
              onChange={(e) => setProtocolFilter(e.target.value)}
              className="px-3 py-1.5 rounded border border-border-subtle bg-surface-card text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-traffic-blue/30"
            >
              <option value="ALL">All Protocols</option>
              {stats.protocolSeries.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </header>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-border-subtle text-on-surface-subtle">
                <th className="py-gutter-sm pr-3 font-label text-label-sm">Flow ID</th>
                <th className="py-gutter-sm px-3 font-label text-label-sm">Source IP</th>
                <th className="py-gutter-sm px-3 font-label text-label-sm">Destination IP</th>
                <th className="py-gutter-sm px-3 font-label text-label-sm">Protocol</th>
                <th className="py-gutter-sm px-3 font-label text-label-sm">Packet Size</th>
                <th className="py-gutter-sm px-3 font-label text-label-sm">Flags</th>
                <th className="py-gutter-sm px-3 font-label text-label-sm">TTL</th>
                <th className="py-gutter-sm px-3 font-label text-label-sm">Source</th>
                <th className="py-gutter-sm pl-3 font-label text-label-sm text-right">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-body-md">
              {filteredTraffic.slice(0, 50).map((item) => {
                const isAnomalous = anomalyFlows.has(item.flow_id);
                return (
                  <tr
                    key={item.id}
                    className="hover:bg-surface-subtle transition-colors"
                  >
                    <td className="py-gutter-sm pr-3 font-mono text-mono-sm text-on-surface">
                      {item.flow_id}
                    </td>
                    <td className="py-gutter-sm px-3 font-mono text-mono-sm tabular-nums">
                      {item.src_ip}
                      {item.src_port ? `:${item.src_port}` : ""}
                    </td>
                    <td className="py-gutter-sm px-3 font-mono text-mono-sm tabular-nums">
                      {item.dst_ip}
                      {item.dst_port ? `:${item.dst_port}` : ""}
                    </td>
                    <td className="py-gutter-sm px-3">
                      <span className="px-2 py-0.5 rounded bg-surface-muted text-on-surface text-label-sm font-medium">
                        {item.protocol}
                      </span>
                      {item.is_dns && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-series-purple-soft text-series-purple text-[10px] font-semibold">
                          DNS
                        </span>
                      )}
                    </td>
                    <td className="py-gutter-sm px-3 tabular-nums">
                      {item.packet_size.toLocaleString()} B
                    </td>
                    <td className="py-gutter-sm px-3 font-mono text-[11px] text-on-surface-subtle">
                      {item.tcp_flags || "—"}
                    </td>
                    <td className="py-gutter-sm px-3 tabular-nums text-on-surface-subtle">
                      {item.ttl}
                    </td>
                    <td className="py-gutter-sm px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          item.data_source === "live_capture"
                            ? "bg-status-green-soft text-on-status-green-soft"
                            : "bg-surface-muted text-on-surface-subtle"
                        }`}
                      >
                        {item.data_source === "live_capture" ? "Live" : "Ingest"}
                      </span>
                    </td>
                    <td className="py-gutter-sm pl-3 text-right">
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full text-label-sm ${
                          isAnomalous
                            ? "bg-accent-soft text-on-accent-soft"
                            : "bg-status-green-soft text-on-status-green-soft"
                        }`}
                      >
                        {isAnomalous ? "Anomalous" : "Normal"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {filteredTraffic.length === 0 && (
            <div className="py-10 text-center text-body-sm text-on-surface-muted">
              No traffic records match the current filter.
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
