"use client";

import React from "react";
import { Info, FlaskConical, Radio } from "lucide-react";

interface DataSourceNoticeProps {
  compact?: boolean;
  message?: string;
  dataSources?: Record<string, number>;
  captureInterface?: string | null;
}

/**
 * Dynamically distinguishes live Scapy-captured network packets from
 * manually ingested / synthetic test records stored in SQLite.
 */
export function DataSourceNotice({
  compact = false,
  message,
  dataSources,
  captureInterface,
}: DataSourceNoticeProps) {
  const liveCount = dataSources?.live_capture ?? 0;
  const ingestCount =
    (dataSources?.manual_ingest ?? 0) + (dataSources?.synthetic ?? 0);
  const hasLive = liveCount > 0;

  if (compact) {
    return hasLive ? (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-status-green-soft border border-status-green/30 text-[11px] font-medium text-on-status-green-soft"
        title={`Live Scapy capture active on ${captureInterface || "default interface"}`}
      >
        <Radio className="w-3 h-3" />
        Live Capture
      </span>
    ) : (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-muted border border-border-subtle text-[11px] font-medium text-on-surface-subtle"
        title="No live Scapy packets persisted yet; showing stored records."
      >
        <FlaskConical className="w-3 h-3 text-on-surface-muted" />
        Unclassified / Test Data
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-card px-gutter-lg py-2.5 text-body-sm text-on-surface-subtle card-shadow">
      <div className="flex items-center gap-2 min-w-0">
        {hasLive ? (
          <Radio className="w-4 h-4 text-status-green shrink-0" />
        ) : (
          <Info className="w-4 h-4 text-traffic-blue shrink-0" />
        )}
        <span>
          {message ||
            (hasLive ? (
              <>
                <strong className="font-semibold text-on-surface">
                  Live Scapy capture active
                </strong>
                {captureInterface ? ` on ${captureInterface}` : ""}:{" "}
                <strong className="tabular-nums text-on-surface">
                  {liveCount.toLocaleString()}
                </strong>{" "}
                captured packet record{liveCount === 1 ? "" : "s"}
                {ingestCount > 0
                  ? ` and ${ingestCount.toLocaleString()} manual/test record${
                      ingestCount === 1 ? "" : "s"
                    }`
                  : ""}
                . Metadata only — no packet payloads are stored.
              </>
            ) : (
              <>
                <strong className="font-semibold text-on-surface">
                  Data provenance note:
                </strong>{" "}
                No live Scapy-captured records in SQLite yet. Displaying{" "}
                <strong className="tabular-nums text-on-surface">
                  {ingestCount.toLocaleString()}
                </strong>{" "}
                manual/test record{ingestCount === 1 ? "" : "s"}.
              </>
            ))}
        </span>
      </div>
      <span
        className={`px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
          hasLive
            ? "bg-status-green-soft text-on-status-green-soft"
            : "bg-traffic-blue-soft text-on-traffic-blue-soft"
        }`}
      >
        {hasLive ? "Scapy Live · Npcap" : "SQLite API · Live Query"}
      </span>
    </div>
  );
}
