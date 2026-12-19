"use client";

import React, { useMemo } from "react";
import { ShieldCheck, Fingerprint, Layers, Lock } from "lucide-react";
import type { ArcTelemetryState } from "@/lib/types";
import { formatUtcTimestamp } from "@/lib/api";

interface TlsViewProps {
  data: ArcTelemetryState;
}

export function TlsView({ data }: TlsViewProps) {
  const { versions, topJa3 } = useMemo(() => {
    const versionMap = new Map<string, number>();
    const ja3Map = new Map<string, number>();

    for (const hs of data.tlsHandshakes) {
      const ver = hs.tls_version || "Unspecified";
      versionMap.set(ver, (versionMap.get(ver) || 0) + 1);

      const hash = hs.ja3_hash || "Unavailable";
      ja3Map.set(hash, (ja3Map.get(hash) || 0) + 1);
    }

    const total = data.tlsHandshakes.length;
    const versionList = Array.from(versionMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([version, count]) => ({
        version,
        count,
        pct: total > 0 ? (count / total) * 100 : 0,
      }));

    const ja3List = Array.from(ja3Map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([hash, count]) => ({ hash, count }));

    return { versions: versionList, topJa3: ja3List };
  }, [data.tlsHandshakes]);

  const versionColors = [
    "bg-traffic-blue",
    "bg-series-purple",
    "bg-accent",
    "bg-on-surface-muted",
  ];

  return (
    <div className="space-y-gutter-lg">
      {/* KPI strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="flex items-center gap-2 text-body-sm text-on-surface-subtle mb-1">
            <ShieldCheck className="w-4 h-4 text-on-surface" />
            TLS Handshakes
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums">
            {data.tlsTotal.toLocaleString()}
          </div>
        </div>
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="flex items-center gap-2 text-body-sm text-on-surface-subtle mb-1">
            <Fingerprint className="w-4 h-4 text-on-surface" />
            Unique JA3 Hashes
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums">
            {topJa3.filter((j) => j.hash !== "Unavailable").length}
          </div>
        </div>
        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow p-gutter-lg">
          <div className="flex items-center gap-2 text-body-sm text-on-surface-subtle mb-1">
            <Lock className="w-4 h-4 text-on-surface" />
            TLS Versions Seen
          </div>
          <div className="font-metric text-metric-lg text-on-surface tabular-nums">
            {versions.length}
          </div>
        </div>
      </section>

      {/* Version Bars + Top JA3 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <article className="lg:col-span-5 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex items-center gap-gutter-sm mb-gutter-md">
            <Layers className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              TLS Version Distribution
            </h2>
          </header>

          {versions.length === 0 ? (
            <div className="py-10 text-center text-body-sm text-on-surface-muted">
              No TLS handshake records in database.
            </div>
          ) : (
            <div className="space-y-gutter-md">
              {versions.map((v, idx) => (
                <div
                  key={v.version}
                  className="flex items-center gap-gutter-sm text-body-sm"
                >
                  <span className="w-20 shrink-0 font-medium text-on-surface truncate">
                    {v.version}
                  </span>
                  <div className="flex-1 h-4 bg-surface-muted rounded-sm overflow-hidden">
                    <div
                      className={`h-full rounded-sm ${
                        versionColors[idx % versionColors.length]
                      }`}
                      style={{ width: `${Math.max(4, v.pct)}%` }}
                    />
                  </div>
                  <span className="w-16 text-right tabular-nums text-on-surface-subtle">
                    {v.pct.toFixed(1)}% ({v.count})
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="lg:col-span-7 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex items-center gap-gutter-sm mb-gutter-md">
            <Fingerprint className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Top JA3 Fingerprints
            </h2>
          </header>

          {topJa3.length === 0 ? (
            <div className="py-10 text-center text-body-sm text-on-surface-muted">
              No JA3 fingerprints extracted yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border-subtle text-on-surface-subtle">
                    <th className="py-gutter-xs pr-2 font-label text-label-sm">#</th>
                    <th className="py-gutter-xs px-2 font-label text-label-sm">
                      JA3 MD5 Hash
                    </th>
                    <th className="py-gutter-xs pl-2 font-label text-label-sm text-right">
                      Handshakes
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle text-body-sm">
                  {topJa3.map((row, idx) => (
                    <tr key={row.hash} className="hover:bg-surface-subtle">
                      <td className="py-gutter-sm pr-2 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-gutter-sm px-2 font-mono text-mono-sm break-all">
                        {row.hash}
                      </td>
                      <td className="py-gutter-sm pl-2 text-right tabular-nums font-medium">
                        {row.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </div>

      {/* Handshake Log */}
      <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
        <header className="flex items-center gap-gutter-sm mb-gutter-md">
          <ShieldCheck className="w-[18px] h-[18px] text-on-surface" />
          <h2 className="font-title text-title-md text-on-surface">
            TLS Handshake Metadata ({data.tlsHandshakes.length})
          </h2>
        </header>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-border-subtle text-on-surface-subtle">
                <th className="py-gutter-sm pr-2 font-label text-label-sm">Time</th>
                <th className="py-gutter-sm px-2 font-label text-label-sm">Type</th>
                <th className="py-gutter-sm px-2 font-label text-label-sm">Source → Destination</th>
                <th className="py-gutter-sm px-2 font-label text-label-sm">Version</th>
                <th className="py-gutter-sm pl-2 font-label text-label-sm">JA3 Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-body-sm">
              {data.tlsHandshakes.map((hs, idx) => (
                <tr key={`${hs.flow_id}-${idx}`} className="hover:bg-surface-subtle">
                  <td className="py-gutter-sm pr-2 tabular-nums text-on-surface-subtle whitespace-nowrap">
                    {formatUtcTimestamp(hs.timestamp)}
                  </td>
                  <td className="py-gutter-sm px-2">
                    <span className="px-2 py-0.5 rounded-full bg-series-purple-soft text-series-purple text-label-sm">
                      {hs.handshake_type}
                    </span>
                  </td>
                  <td className="py-gutter-sm px-2 font-mono text-mono-sm whitespace-nowrap">
                    {hs.src_ip || "—"} → {hs.dst_ip || "—"}
                  </td>
                  <td className="py-gutter-sm px-2 whitespace-nowrap">
                    {hs.tls_version || "Unspecified"}
                  </td>
                  <td className="py-gutter-sm pl-2 font-mono text-mono-sm break-all text-on-surface-subtle">
                    {hs.ja3_hash || "Fingerprint unavailable"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {data.tlsHandshakes.length === 0 && (
            <div className="py-10 text-center text-body-sm text-on-surface-muted">
              No ClientHello or ServerHello records available.
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
