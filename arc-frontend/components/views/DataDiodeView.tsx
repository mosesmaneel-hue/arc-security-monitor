"use client";

import React from "react";
import {
  Network,
  Cable,
  ArrowRight,
  X,
  Layers,
  Lock,
  Server,
  Monitor,
  CheckCircle2,
  Info,
} from "lucide-react";
import type { ArcTelemetryState } from "@/lib/types";
import { TrafficChart } from "../TrafficChart";
import { countUniqueFlows, formatBytes } from "@/lib/api";

interface DataDiodeViewProps {
  data: ArcTelemetryState;
}

export function DataDiodeView({ data }: DataDiodeViewProps) {
  const uniqueFlows = countUniqueFlows(data.traffic);
  const totalBytes = data.traffic.reduce(
    (sum, r) => sum + (r.packet_size || 0),
    0
  );

  return (
    <div className="space-y-gutter-lg">
      {/* Top 6 Status Pills matching Stitch */}
      <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-gutter-md">
        <div
          className={`rounded-md border border-border-subtle card-shadow px-gutter-md py-gutter-md flex flex-col justify-between gap-gutter-sm ${
            data.connected ? "bg-status-green-soft" : "bg-status-red-soft"
          }`}
        >
          <div className="flex items-center gap-gutter-sm">
            <Network
              className={`w-[18px] h-[18px] shrink-0 ${
                data.connected
                  ? "text-on-status-green-soft"
                  : "text-on-status-red-soft"
              }`}
            />
            <span className="font-label text-label-lg text-on-surface leading-tight">
              Source Network
            </span>
          </div>
          <div className="flex items-center gap-1.5 pl-6">
            <span
              className={`w-2 h-2 rounded-full ${
                data.connected ? "bg-status-green" : "bg-status-red"
              }`}
            />
            <span
              className={`font-label text-label-sm ${
                data.connected
                  ? "text-on-status-green-soft"
                  : "text-on-status-red-soft"
              }`}
            >
              {data.connected ? "Active" : "Offline"}
            </span>
          </div>
        </div>

        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow px-gutter-md py-gutter-md flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <Cable className="w-[18px] h-[18px] text-on-surface shrink-0" />
            <span className="font-label text-label-lg text-on-surface leading-tight">
              Data Diode
            </span>
          </div>
          <div className="flex items-center gap-1.5 pl-6">
            <span className="w-2 h-2 rounded-full bg-traffic-blue" />
            <span className="font-label text-label-sm text-on-traffic-blue-soft">
              Simulated
            </span>
          </div>
        </div>

        <div className="bg-surface-card rounded-md border border-border-subtle card-shadow px-gutter-md py-gutter-md flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <ArrowRight className="w-[18px] h-[18px] text-on-surface shrink-0" />
            <span className="font-label text-label-lg text-on-surface leading-tight">
              Data Direction
            </span>
          </div>
          <div className="pl-6">
            <span className="font-label text-label-sm text-on-surface-subtle">
              Source → Monitor
            </span>
          </div>
        </div>

        <div className="bg-status-red-soft rounded-md border border-border-subtle card-shadow px-gutter-md py-gutter-md flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <X className="w-[18px] h-[18px] text-status-red shrink-0" />
            <span className="font-label text-label-lg text-on-surface leading-tight">
              Reverse Link
            </span>
          </div>
          <div className="flex items-center gap-1 pl-6">
            <X className="w-3 h-3 text-on-status-red-soft" />
            <span className="font-label text-label-sm text-on-status-red-soft">
              Not Available
            </span>
          </div>
        </div>

        <div
          className={`rounded-md border border-border-subtle card-shadow px-gutter-md py-gutter-md flex flex-col justify-between gap-gutter-sm ${
            data.connected ? "bg-status-green-soft" : "bg-surface-card"
          }`}
        >
          <div className="flex items-center gap-gutter-sm">
            <Layers
              className={`w-[18px] h-[18px] shrink-0 ${
                data.connected
                  ? "text-on-status-green-soft"
                  : "text-on-surface-muted"
              }`}
            />
            <span className="font-label text-label-lg text-on-surface leading-tight">
              Metadata Ingest
            </span>
          </div>
          <div className="flex items-center gap-1.5 pl-6">
            <span
              className={`w-2 h-2 rounded-full ${
                data.connected ? "bg-status-green" : "bg-on-surface-muted"
              }`}
            />
            <span
              className={`font-label text-label-sm ${
                data.connected
                  ? "text-on-status-green-soft"
                  : "text-on-surface-muted"
              }`}
            >
              {data.connected ? "Ready" : "Unavailable"}
            </span>
          </div>
        </div>

        <div className="bg-status-red-soft rounded-md border border-border-subtle card-shadow px-gutter-md py-gutter-md flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <Lock className="w-[18px] h-[18px] text-on-surface shrink-0" />
            <span className="font-label text-label-lg text-on-surface leading-tight">
              Payload Decrypt
            </span>
          </div>
          <div className="flex items-center gap-1 pl-6">
            <X className="w-3 h-3 text-on-status-red-soft" />
            <span className="font-label text-label-sm text-on-status-red-soft">
              Not Performed
            </span>
          </div>
        </div>
      </section>

      {/* Architecture + Live Data Flow Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
        <article className="lg:col-span-7 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between">
          <header className="flex items-center justify-between mb-gutter-lg">
            <div className="flex items-center gap-gutter-sm">
              <Layers className="w-[18px] h-[18px] text-on-surface" />
              <h2 className="font-title text-title-md text-on-surface">
                Data Diode Architecture
              </h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-traffic-blue-soft text-on-traffic-blue-soft text-label-sm">
              Logical Model
            </span>
          </header>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-gutter-md my-auto">
            <div className="w-full sm:flex-1 bg-status-green-soft rounded-md p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
              <Server className="w-6 h-6 text-on-status-green-soft" />
              <div className="font-label text-label-lg font-bold text-on-surface">
                SOURCE
                <br />
                NETWORK
              </div>
              <span className="inline-flex items-center gap-1.5 px-gutter-sm py-0.5 rounded-full bg-surface-card text-on-status-green-soft text-label-sm tabular-nums">
                <span className="w-2 h-2 rounded-full bg-status-green" />
                {uniqueFlows.toLocaleString()} flows
              </span>
            </div>

            <ArrowRight className="w-5 h-5 text-traffic-blue shrink-0 rotate-90 sm:rotate-0" />

            <div className="w-full sm:flex-1 bg-traffic-blue-soft rounded-md p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
              <Cable className="w-6 h-6 text-on-traffic-blue-soft" />
              <div className="font-label text-label-lg font-bold text-on-surface">
                DATA DIODE
                <br />
                <span className="font-normal text-body-sm">
                  (One-Way API Ingest)
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 px-gutter-sm py-0.5 rounded-full bg-surface-card text-on-traffic-blue-soft text-label-sm">
                <span className="w-2 h-2 rounded-full bg-traffic-blue" />
                Simulated
              </span>
            </div>

            <ArrowRight className="w-5 h-5 text-traffic-blue shrink-0 rotate-90 sm:rotate-0" />

            <div className="w-full sm:flex-1 bg-status-green-soft rounded-md p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
              <Monitor className="w-6 h-6 text-on-status-green-soft" />
              <div className="font-label text-label-lg font-bold text-on-surface">
                MONITORING
                <br />
                SYSTEM
              </div>
              <span className="inline-flex items-center gap-1.5 px-gutter-sm py-0.5 rounded-full bg-surface-card text-on-status-green-soft text-label-sm tabular-nums">
                <span className="w-2 h-2 rounded-full bg-status-green" />
                {data.trafficTotal.toLocaleString()} pkts
              </span>
            </div>
          </div>

          <div className="mt-gutter-lg flex flex-wrap items-center justify-center gap-gutter-md">
            <div className="inline-flex items-center gap-gutter-sm px-gutter-xl py-gutter-sm rounded-full bg-traffic-blue-soft text-on-traffic-blue-soft text-body-md">
              <ArrowRight className="w-4 h-4" />
              <span>
                Data Flow: <strong>ONE WAY</strong> (Unidirectional)
              </span>
            </div>
            <div className="text-body-sm text-on-surface-muted tabular-nums">
              Ingested metadata volume: {formatBytes(totalBytes)}
            </div>
          </div>
        </article>

        <div className="lg:col-span-5">
          <TrafficChart
            traffic={data.traffic}
            loading={data.loading}
            error={data.error}
          />
        </div>
      </div>

      {/* Honest implementation status notice */}
      <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
        <div className="flex items-start gap-gutter-md">
          <div className="w-9 h-9 rounded-md bg-traffic-blue-soft text-on-traffic-blue-soft flex items-center justify-center shrink-0">
            <Info className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="font-title text-title-md text-on-surface">
              Hardware Diode Telemetry — Simulated Mode
            </h3>
            <p className="text-body-md text-on-surface-subtle">
              The current FastAPI backend receives metadata via{" "}
              <code className="font-mono text-mono-sm bg-surface-muted px-1.5 py-0.5 rounded">
                POST /api/traffic/ingest
              </code>{" "}
              and does not yet expose physical optical diode hardware sensors
              (TX/RX power, link drop counters, or diode firmware health). Packet
              and flow counts above reflect actual SQLite database records.
            </p>
            <div className="pt-2 flex flex-wrap gap-gutter-md text-body-sm text-on-status-green-soft">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> Metadata-only inspection (no payload decryption)
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" /> Unidirectional ingest API contract preserved
              </span>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
