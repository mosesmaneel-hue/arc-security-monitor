"use client";

import React, { useMemo, useState } from "react";
import { TrendingUp, MoreHorizontal, AlertCircle, ShieldCheck } from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import type { AlertRecord, ThreatRecord } from "@/lib/types";
import { formatShortTimeLabel } from "@/lib/api";

interface ThreatTrendChartProps {
  threats: ThreatRecord[];
  alerts: AlertRecord[];
  threatsMessage: string | null;
  loading: boolean;
  error: string | null;
}

const SERIES_PALETTE = ["#FF5E1A", "#111827", "#1D8CF8", "#D1D5DB"];

interface EndBadgeDotProps {
  cx?: number;
  cy?: number;
  index?: number;
  dataLength: number;
  value?: number;
  strokeColor: string;
}

function EndBadgeDot({
  cx,
  cy,
  index,
  dataLength,
  value,
  strokeColor,
}: EndBadgeDotProps) {
  if (
    cx === undefined ||
    cy === undefined ||
    index !== dataLength - 1 ||
    value === undefined
  ) {
    return null;
  }

  const label = String(value);
  const boxW = Math.max(28, label.length * 7 + 14);

  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={4.5}
        fill="#FFFFFF"
        stroke={strokeColor}
        strokeWidth={2.5}
      />
      <rect
        x={cx - boxW / 2 - 4}
        y={cy - 27}
        width={boxW}
        height={18}
        rx={4}
        fill="#FFFFFF"
        stroke="#E5E7EB"
      />
      <text
        x={cx - 4}
        y={cy - 14}
        textAnchor="middle"
        fill="#111827"
        fontSize={11}
        fontWeight={700}
      >
        {label}
      </text>
    </g>
  );
}

export function ThreatTrendChart({
  threats,
  alerts,
  threatsMessage,
  loading,
  error,
}: ThreatTrendChartProps) {
  const [cumulative, setCumulative] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  // Build real trend data from /api/threats first; if empty, derive from /api/alerts
  const { chartData, categories, sourceLabel } = useMemo(() => {
    const useThreats = threats.length > 0;
    const rawItems = useThreats
      ? threats.map((t) => ({
          category: t.category || "Unusual Network Traffic",
          epoch: t.timestamp_epoch || Date.parse(t.timestamp) / 1000 || 0,
        }))
      : alerts.map((a) => ({
          category: a.category || "Security Alert",
          epoch: Date.parse(a.timestamp) / 1000 || 0,
        }));

    if (rawItems.length === 0) {
      return {
        chartData: [] as Array<Record<string, string | number>>,
        categories: [] as string[],
        sourceLabel: "No detections",
      };
    }

    // Count categories and pick top 4
    const catCounts = new Map<string, number>();
    for (const item of rawItems) {
      catCounts.set(item.category, (catCounts.get(item.category) || 0) + 1);
    }
    const topCategories = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);

    const sorted = [...rawItems].sort((a, b) => a.epoch - b.epoch);
    const minEpoch = sorted[0].epoch;
    const maxEpoch = sorted[sorted.length - 1].epoch;
    const span = maxEpoch - minEpoch;
    const bucketCount = 5;

    const buckets: Array<Record<string, string | number>> = [];
    const runningTotals: Record<string, number> = {};
    for (const cat of topCategories) runningTotals[cat] = 0;

    for (let i = 0; i < bucketCount; i++) {
      const label =
        span > 0
          ? formatShortTimeLabel(minEpoch + (span / (bucketCount - 1)) * i) ||
            `T${i + 1}`
          : i === 0
            ? "Start"
            : i === bucketCount - 1
              ? "Now"
              : `S${i}`;

      const row: Record<string, string | number> = { label };
      for (const cat of topCategories) row[cat] = 0;
      buckets.push(row);
    }

    for (const item of sorted) {
      if (!topCategories.includes(item.category)) continue;
      let idx = 0;
      if (span > 0) {
        idx = Math.min(
          bucketCount - 1,
          Math.max(0, Math.floor(((item.epoch - minEpoch) / span) * (bucketCount - 1)))
        );
      } else {
        idx = bucketCount - 1;
      }
      buckets[idx][item.category] = Number(buckets[idx][item.category]) + 1;
    }

    if (cumulative) {
      for (let i = 0; i < buckets.length; i++) {
        for (const cat of topCategories) {
          runningTotals[cat] += Number(buckets[i][cat]);
          buckets[i][cat] = runningTotals[cat];
        }
      }
    }

    return {
      chartData: buckets,
      categories: topCategories,
      sourceLabel: useThreats ? "AI Threats" : "Saved Alerts",
    };
  }, [threats, alerts, cumulative]);

  return (
    <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between min-h-[340px]">
      <div>
        <header className="flex items-center justify-between mb-gutter-sm gap-2">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <TrendingUp className="w-[18px] h-[18px] text-on-surface shrink-0" />
            <h2 className="font-title text-title-md text-on-surface truncate">
              Threat Detection Trend{" "}
              <span className="font-normal text-on-surface-subtle">
                ({sourceLabel})
              </span>
            </h2>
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
                    setCumulative(true);
                    setMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 hover:bg-surface-subtle ${
                    cumulative
                      ? "font-semibold text-on-surface"
                      : "text-on-surface-subtle"
                  }`}
                >
                  Cumulative Trend
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCumulative(false);
                    setMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 hover:bg-surface-subtle ${
                    !cumulative
                      ? "font-semibold text-on-surface"
                      : "text-on-surface-subtle"
                  }`}
                >
                  Per-Interval Count
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Legend */}
        {categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-gutter-lg gap-y-1.5 mb-gutter-sm">
            {categories.map((cat, idx) => (
              <span
                key={cat}
                className="inline-flex items-center gap-1.5 text-body-sm text-on-surface-subtle"
              >
                <span
                  className="w-3 h-3 rounded-sm inline-block shrink-0"
                  style={{
                    backgroundColor: SERIES_PALETTE[idx % SERIES_PALETTE.length],
                  }}
                />
                {cat}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 flex flex-col justify-center">
        {loading ? (
          <div className="h-[220px] flex flex-col justify-center gap-6 px-4">
            {[1, 2, 3, 4].map((line) => (
              <div
                key={line}
                className="h-2 w-full rounded-full bg-surface-muted animate-pulse"
              />
            ))}
          </div>
        ) : error && chartData.length === 0 ? (
          <div className="h-[220px] flex flex-col items-center justify-center text-center px-4">
            <AlertCircle className="w-8 h-8 text-status-red mb-2" />
            <p className="font-medium text-body-md text-on-surface">
              Unable to load threat trends
            </p>
            <p className="text-body-sm text-on-surface-muted mt-1 max-w-xs">
              {error}
            </p>
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-[220px] flex flex-col items-center justify-center text-center px-4">
            <ShieldCheck className="w-8 h-8 text-status-green mb-2" />
            <p className="font-medium text-body-md text-on-surface">
              No anomalous threat trends detected
            </p>
            <p className="text-body-sm text-on-surface-muted mt-1 max-w-sm">
              {threatsMessage ||
                "Isolation Forest requires at least 5 traffic records to classify anomalies."}
            </p>
          </div>
        ) : (
          <div className="w-full h-[225px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 30, right: 24, left: 0, bottom: 8 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="#F1F5F9"
                  strokeWidth={1}
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#627188", fontSize: 11 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  width={30}
                  tick={{ fill: "#627188", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderColor: "#E5E7EB",
                    borderRadius: "8px",
                    boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                    fontSize: "12px",
                  }}
                />
                {categories.map((cat, idx) => {
                  const color = SERIES_PALETTE[idx % SERIES_PALETTE.length];
                  return (
                    <Line
                      key={cat}
                      type="monotone"
                      dataKey={cat}
                      stroke={color}
                      strokeWidth={idx === 0 ? 4 : 3.2}
                      strokeLinecap="round"
                      isAnimationActive={false}
                      dot={(dotProps) => (
                        <EndBadgeDot
                          key={`${cat}-${dotProps.index}`}
                          cx={dotProps.cx}
                          cy={dotProps.cy}
                          index={dotProps.index}
                          dataLength={chartData.length}
                          value={dotProps.value}
                          strokeColor={color}
                        />
                      )}
                      activeDot={{ r: 5, fill: "#FFFFFF", stroke: color, strokeWidth: 2 }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </article>
  );
}
