"use client";

import React from "react";
import { Bell, AlertCircle, ShieldCheck, Loader2, Sparkles } from "lucide-react";
import type { AlertRecord } from "@/lib/types";
import {
  formatUtcTimestamp,
  getSeverityBadgeClass,
  getSeverityBarColor,
} from "@/lib/api";

interface SecurityAlertsProps {
  alerts: AlertRecord[];
  loading: boolean;
  error: string | null;
  generatingAlerts: boolean;
  connected: boolean;
  onViewAll: () => void;
  onGenerateAlerts: () => void;
}

export function SecurityAlerts({
  alerts,
  loading,
  error,
  generatingAlerts,
  connected,
  onViewAll,
  onGenerateAlerts,
}: SecurityAlertsProps) {
  return (
    <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between min-h-[320px]">
      <header className="flex items-center justify-between mb-gutter-lg gap-2">
        <div className="flex items-center gap-gutter-sm">
          <Bell className="w-[18px] h-[18px] text-on-surface" />
          <h2 className="font-title text-title-md text-on-surface">
            Recent Security Alerts
          </h2>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          className="px-gutter-md py-gutter-xs rounded border border-border-subtle bg-surface-card text-label-sm font-label text-on-surface hover:bg-surface-subtle transition-colors"
        >
          View All
        </button>
      </header>

      <div className="flex-1 flex flex-col justify-center">
        {loading && alerts.length === 0 ? (
          <div className="space-y-4">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-4 py-2"
              >
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-1 h-10 rounded-full bg-surface-muted animate-pulse" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-44 rounded bg-surface-muted animate-pulse" />
                    <div className="h-3 w-32 rounded bg-surface-muted animate-pulse" />
                  </div>
                </div>
                <div className="h-6 w-16 rounded-full bg-surface-muted animate-pulse" />
              </div>
            ))}
          </div>
        ) : error && alerts.length === 0 ? (
          <div className="py-8 flex flex-col items-center justify-center text-center">
            <AlertCircle className="w-8 h-8 text-status-red mb-2" />
            <p className="font-medium text-body-md text-on-surface">
              Unable to load security alerts
            </p>
            <p className="text-body-sm text-on-surface-muted mt-1 max-w-xs">
              {error}
            </p>
          </div>
        ) : alerts.length === 0 ? (
          <div className="py-8 flex flex-col items-center justify-center text-center">
            <ShieldCheck className="w-8 h-8 text-status-green mb-2" />
            <p className="font-medium text-body-md text-on-surface">
              No security alerts recorded
            </p>
            <p className="text-body-sm text-on-surface-muted mt-1 max-w-xs">
              Run anomaly detection against current traffic metadata to generate
              alerts.
            </p>
            <button
              type="button"
              onClick={onGenerateAlerts}
              disabled={generatingAlerts || !connected}
              className="mt-4 inline-flex items-center gap-1.5 px-gutter-md py-gutter-xs rounded bg-ink-dark text-on-ink-dark text-label-sm font-label hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
            >
              {generatingAlerts ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Generate Alerts</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-border-subtle flex-1 flex flex-col justify-center">
            {alerts.slice(0, 4).map((alert, index) => (
              <div
                key={alert.id ?? `${alert.flow_id}-${index}`}
                className="flex items-center justify-between py-gutter-md gap-gutter-md"
              >
                <div className="flex items-center gap-gutter-md min-w-0">
                  <span
                    className={`w-1 h-10 rounded-full shrink-0 ${getSeverityBarColor(
                      alert.severity,
                      index
                    )}`}
                  />
                  <div className="min-w-0">
                    <div className="font-title text-title-md text-on-surface truncate">
                      {alert.category || "Security Alert"}
                    </div>
                    <div className="font-body text-body-sm text-on-surface-muted tabular-nums truncate">
                      {formatUtcTimestamp(alert.timestamp)}
                      {alert.src_ip
                        ? ` · ${alert.src_ip}${alert.dst_ip ? ` → ${alert.dst_ip}` : ""}`
                        : alert.flow_id
                          ? ` · ${alert.flow_id}`
                          : ""}
                    </div>
                  </div>
                </div>

                <span
                  className={`px-gutter-md py-gutter-xs rounded-full font-label text-label-sm shrink-0 ${getSeverityBadgeClass(
                    alert.severity
                  )}`}
                >
                  {alert.severity || "Info"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
