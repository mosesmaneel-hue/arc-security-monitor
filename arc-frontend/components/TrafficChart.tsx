"use client";

import React, { useMemo, useState } from "react";
import { BarChart3, MoreHorizontal, AlertCircle, Inbox } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  ReferenceLine,
  LabelList,
} from "recharts";
import type { TrafficRecord } from "@/lib/types";
import { buildTrafficBuckets, formatBytes } from "@/lib/api";

interface TrafficChartProps {
  traffic: TrafficRecord[];
  loading: boolean;
  error: string | null;
}

type MetricMode = "kb" | "packets";

interface CustomBarLabelProps {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  value?: string | number | boolean | null;
  index?: number;
  peakIndex: number;
}

function CustomValueLabel({
  x = 0,
  y = 0,
  width = 0,
  value = 0,
  index = -1,
  peakIndex,
}: CustomBarLabelProps) {
  const numX = Number(x);
  const numY = Number(y);
  const numWidth = Number(width);
  const centerX = numX + numWidth / 2;
  const display =
    typeof value === "number"
      ? value % 1 === 0
        ? value.toLocaleString()
        : value.toFixed(1)
      : value === null || value === undefined || typeof value === "boolean"
        ? ""
        : String(value);

  if (index === peakIndex) {
    const pillWidth = Math.max(38, display.length * 7 + 16);
    return (
      <g>
        <rect
          x={centerX - pillWidth / 2}
          y={numY - 28}
          width={pillWidth}
          height={20}
          rx={10}
          fill="#FFFFFF"
          stroke="#E5E7EB"
          strokeWidth={1}
        />
        <text
          x={centerX}
          y={numY - 14}
          textAnchor="middle"
          fill="#111827"
          fontSize={11}
          fontWeight={700}
        >
          {display}
        </text>
      </g>
    );
  }

  return (
    <text
      x={centerX}
      y={numY - 8}
      textAnchor="middle"
      fill="#111827"
      fontSize={11}
      fontWeight={600}
    >
      {display}
    </text>
  );
}

export function TrafficChart({ traffic, loading, error }: TrafficChartProps) {
  const [mode, setMode] = useState<MetricMode>("kb");
  const [menuOpen, setMenuOpen] = useState(false);

  const buckets = useMemo(() => buildTrafficBuckets(traffic, 7), [traffic]);

  const peakIndex = useMemo(() => {
    if (buckets.length === 0) return -1;
    let best = 0;
    for (let i = 1; i < buckets.length; i++) {
      const currVal = mode === "kb" ? buckets[i].kb : buckets[i].packets;
      const bestVal = mode === "kb" ? buckets[best].kb : buckets[best].packets;
      if (currVal > bestVal) best = i;
    }
    return best;
  }, [buckets, mode]);

  const averageValue = useMemo(() => {
    if (buckets.length === 0) return 0;
    const sum = buckets.reduce(
      (acc, b) => acc + (mode === "kb" ? b.kb : b.packets),
      0
    );
    return Number((sum / buckets.length).toFixed(2));
  }, [buckets, mode]);

  const totalBytes = useMemo(
    () => traffic.reduce((sum, r) => sum + (r.packet_size || 0), 0),
    [traffic]
  );

  return (
    <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between min-h-[340px]">
      <header className="flex items-center justify-between mb-gutter-md gap-2">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <BarChart3 className="w-[18px] h-[18px] text-on-surface shrink-0" />
          <h2 className="font-title text-title-md text-on-surface truncate">
            Network Traffic Over Time
          </h2>
          {traffic.length > 0 && (
            <span className="hidden sm:inline text-body-sm text-on-surface-muted tabular-nums">
              ({formatBytes(totalBytes)})
            </span>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Chart options"
            className="p-1 rounded text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1 w-44 bg-surface-card border border-border-subtle rounded-md card-shadow py-1 z-20 text-body-sm">
              <button
                type="button"
                onClick={() => {
                  setMode("kb");
                  setMenuOpen(false);
                }}
                className={`w-full text-left px-3 py-1.5 hover:bg-surface-subtle ${
                  mode === "kb"
                    ? "font-semibold text-on-surface"
                    : "text-on-surface-subtle"
                }`}
              >
                Show Volume (KB)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("packets");
                  setMenuOpen(false);
                }}
                className={`w-full text-left px-3 py-1.5 hover:bg-surface-subtle ${
                  mode === "packets"
                    ? "font-semibold text-on-surface"
                    : "text-on-surface-subtle"
                }`}
              >
                Show Packet Count
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 flex flex-col justify-center">
        {loading ? (
          <div className="h-[240px] flex items-end justify-between gap-4 px-8 py-4">
            {[45, 35, 50, 78, 42, 58, 62].map((pct, i) => (
              <div
                key={i}
                className="flex-1 rounded-md bg-surface-muted animate-pulse"
                style={{ height: `${pct}%` }}
              />
            ))}
          </div>
        ) : error && buckets.length === 0 ? (
          <div className="h-[240px] flex flex-col items-center justify-center text-center px-4">
            <AlertCircle className="w-8 h-8 text-status-red mb-2" />
            <p className="font-medium text-body-md text-on-surface">
              Unable to load traffic data
            </p>
            <p className="text-body-sm text-on-surface-muted mt-1 max-w-xs">
              {error}
            </p>
          </div>
        ) : buckets.length === 0 ? (
          <div className="h-[240px] flex flex-col items-center justify-center text-center px-4">
            <Inbox className="w-8 h-8 text-on-surface-muted mb-2" />
            <p className="font-medium text-body-md text-on-surface">
              No traffic records recorded yet
            </p>
            <p className="text-body-sm text-on-surface-muted mt-1 max-w-xs">
              Ingest metadata via POST /api/traffic/ingest to populate traffic
              volume buckets.
            </p>
          </div>
        ) : (
          <div className="w-full h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={buckets}
                margin={{ top: 34, right: 16, left: 10, bottom: 8 }}
                barCategoryGap="22%"
              >
                <defs>
                  <pattern
                    id="arc-traffic-hatch"
                    width="6"
                    height="6"
                    patternTransform="rotate(45 0 0)"
                    patternUnits="userSpaceOnUse"
                  >
                    <rect width="6" height="6" fill="#F1F5F9" />
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="6"
                      stroke="#E2E8F0"
                      strokeWidth="2"
                    />
                  </pattern>
                </defs>

                <XAxis
                  dataKey="label"
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                  tick={(props) => {
                    const { x, y, payload, index } = props;
                    const isPeak = index === peakIndex;
                    return (
                      <text
                        x={x}
                        y={Number(y) + 14}
                        textAnchor="middle"
                        fill={isPeak ? "#111827" : "#4B5563"}
                        fontSize={12}
                        fontWeight={isPeak ? 600 : 400}
                      >
                        {payload.value}
                      </text>
                    );
                  }}
                />
                <YAxis
                  axisLine={{ stroke: "#E5E7EB" }}
                  tickLine={false}
                  tick={{ fill: "#4B5563", fontSize: 12 }}
                  width={54}
                  label={{
                    value:
                      mode === "kb"
                        ? "Traffic Volume (KB)"
                        : "Packets Observed",
                    angle: -90,
                    position: "insideLeft",
                    offset: 4,
                    style: {
                      textAnchor: "middle",
                      fill: "#4B5563",
                      fontSize: 11,
                    },
                  }}
                />
                <Tooltip
                  cursor={{ fill: "rgba(241, 245, 249, 0.5)" }}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E5E7EB",
                    borderRadius: "8px",
                    boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                    fontSize: "12px",
                  }}
                  formatter={(value) => [
                    mode === "kb"
                      ? `${Number(value).toLocaleString()} KB`
                      : `${Number(value).toLocaleString()} packets`,
                    mode === "kb" ? "Volume" : "Packets",
                  ]}
                />

                {averageValue > 0 && (
                  <ReferenceLine
                    y={averageValue}
                    stroke="#6B7280"
                    strokeWidth={1}
                    strokeDasharray="2 2"
                  />
                )}

                <Bar
                  dataKey={mode}
                  radius={[8, 8, 8, 8]}
                  maxBarSize={54}
                  isAnimationActive={false}
                >
                  {buckets.map((entry, index) => {
                    const isPeak = index === peakIndex;
                    return (
                      <Cell
                        key={`${entry.label}-${index}`}
                        fill={isPeak ? "#FF5E1A" : "url(#arc-traffic-hatch)"}
                        stroke={isPeak ? "#FF5E1A" : "#E5E7EB"}
                        strokeWidth={isPeak ? 0 : 1}
                      />
                    );
                  })}
                  <LabelList
                    dataKey={mode}
                    position="top"
                    content={(props) => (
                      <CustomValueLabel
                        x={props.x}
                        y={props.y}
                        width={props.width}
                        value={props.value}
                        index={props.index}
                        peakIndex={peakIndex}
                      />
                    )}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {buckets.length > 0 && (
        <div className="mt-1 flex items-center justify-between text-[11px] text-on-surface-muted px-1">
          <span>
            Dashed line: avg{" "}
            <strong className="font-semibold text-on-surface-subtle tabular-nums">
              {averageValue.toLocaleString()}{" "}
              {mode === "kb" ? "KB" : "packets"}
            </strong>{" "}
            per bucket
          </span>
          <span className="tabular-nums">
            {traffic.length.toLocaleString()} backend record
            {traffic.length === 1 ? "" : "s"}
          </span>
        </div>
      )}
    </article>
  );
}
