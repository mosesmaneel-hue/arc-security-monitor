"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Plus,
  Bell,
  User,
  Menu,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Database,
} from "lucide-react";
import type { AlertRecord, CaptureStatus, NavSectionId } from "@/lib/types";
import { formatUtcTimestamp, getSeverityBadgeClass } from "@/lib/api";

interface TopbarProps {
  breadcrumb: string;
  subtitle?: string;
  connected: boolean;
  loading: boolean;
  lastUpdated: Date | null;
  apiBase: string;
  alerts: AlertRecord[];
  capture?: CaptureStatus | null;
  generatingAlerts: boolean;
  onRefresh: () => void;
  onGenerateAlerts: () => void;
  onOpenMobileMenu: () => void;
  onNavigate: (id: NavSectionId) => void;
}

export function Topbar({
  breadcrumb,
  subtitle,
  connected,
  loading,
  lastUpdated,
  apiBase,
  alerts,
  capture,
  generatingAlerts,
  onRefresh,
  onGenerateAlerts,
  onOpenMobileMenu,
  onNavigate,
}: TopbarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (
        notifRef.current &&
        !notifRef.current.contains(event.target as Node)
      ) {
        setNotifOpen(false);
      }
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const hasUnread = alerts.some(
    (a) => (a.status || "").toLowerCase() === "new" || alerts.length > 0
  );

  return (
    <header className="flex flex-wrap items-center justify-between gap-gutter-md">
      <div className="flex items-center gap-gutter-md min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden w-10 h-10 rounded-md bg-surface-card border border-border-subtle card-shadow flex items-center justify-center text-on-surface hover:bg-surface-subtle shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="font-headline text-headline-lg text-on-surface truncate">
            <span className="font-normal text-on-surface-muted">
              Dashboard /{" "}
            </span>
            {breadcrumb}
          </h1>
          {subtitle && (
            <p className="font-body text-body-sm text-on-surface-subtle mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-gutter-sm sm:gap-gutter-md flex-wrap">
        {/* Dark Quick Action (+) — Runs POST /api/alerts/generate */}
        <button
          type="button"
          onClick={onGenerateAlerts}
          disabled={generatingAlerts || !connected}
          title="Run anomaly detection & generate alerts (POST /api/alerts/generate)"
          aria-label="Generate Alerts"
          className="w-10 h-10 rounded-md bg-ink-dark text-on-ink-dark flex items-center justify-center hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity duration-state-change"
        >
          {generatingAlerts ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Plus className="w-5 h-5" />
          )}
        </button>

        {/* System / Capture Agent Status Pill */}
        <button
          type="button"
          onClick={onRefresh}
          title={
            capture?.last_error
              ? `Capture Error: ${capture.last_error}`
              : capture?.interface
                ? `Interface: ${capture.interface} · Captured: ${capture.captured_packets}`
                : "Click to refresh telemetry"
          }
          className="h-10 px-gutter-md rounded-md bg-surface-card border border-border-subtle card-shadow flex items-center gap-gutter-sm hover:bg-surface-subtle transition-colors duration-state-change"
        >
          <span className="font-body text-body-md text-on-surface-subtle hidden sm:inline">
            Agent:
          </span>
          <span
            className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-sm flex items-center gap-1.5 ${
              !connected
                ? loading
                  ? "bg-status-warning-soft text-on-status-warning-soft"
                  : "bg-status-red-soft text-on-status-red-soft"
                : capture?.status === "Capture Error"
                  ? "bg-status-red-soft text-on-status-red-soft"
                  : capture?.running
                    ? "bg-status-green-soft text-on-status-green-soft"
                    : "bg-status-warning-soft text-on-status-warning-soft"
            }`}
          >
            {!connected
              ? loading
                ? "Connecting…"
                : "Agent Disconnected"
              : capture?.status || "Monitoring Stopped"}
          </span>
          <RefreshCw
            className={`w-3.5 h-3.5 text-on-surface-muted ${
              loading ? "animate-spin" : ""
            }`}
          />
        </button>

        {/* Notifications Bell */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="w-10 h-10 rounded-md bg-surface-card border border-border-subtle card-shadow flex items-center justify-center relative hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <Bell className="w-5 h-5 text-on-surface" />
            {hasUnread && (
              <span className="w-2 h-2 rounded-full bg-accent absolute top-2 right-2.5" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-surface-card border border-border-subtle rounded-lg card-shadow z-40 overflow-hidden">
              <div className="px-gutter-lg py-gutter-md border-b border-border-subtle flex items-center justify-between">
                <span className="font-title text-title-md text-on-surface">
                  Recent Alerts ({alerts.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    onNavigate("alerts-analytics");
                  }}
                  className="text-label-sm text-on-traffic-blue-soft hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-border-subtle">
                {alerts.length === 0 ? (
                  <div className="px-gutter-lg py-6 text-center text-body-sm text-on-surface-muted">
                    No alerts recorded in SQLite database.
                  </div>
                ) : (
                  alerts.slice(0, 5).map((alert) => (
                    <div
                      key={alert.id}
                      className="px-gutter-lg py-gutter-md hover:bg-surface-subtle"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-label text-body-md font-medium text-on-surface truncate">
                          {alert.category}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${getSeverityBadgeClass(
                            alert.severity
                          )}`}
                        >
                          {alert.severity}
                        </span>
                      </div>
                      <div className="mt-1 text-body-sm text-on-surface-muted tabular-nums">
                        {formatUtcTimestamp(alert.timestamp)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile / Session Info */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
              setNotifOpen(false);
            }}
            aria-label="User Profile"
            className="w-10 h-10 rounded-md bg-surface-card border border-border-subtle card-shadow flex items-center justify-center hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <User className="w-5 h-5 text-on-surface-subtle" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-surface-card border border-border-subtle rounded-lg card-shadow z-40 p-gutter-lg space-y-gutter-md">
              <div className="flex items-center gap-gutter-md pb-gutter-md border-b border-border-subtle">
                <div className="w-9 h-9 rounded-md bg-ink-dark text-on-ink-dark flex items-center justify-center font-headline text-label-lg shrink-0">
                  A
                </div>
                <div className="min-w-0">
                  <div className="font-title text-body-md font-semibold text-on-surface">
                    SOC Operator
                  </div>
                  <div className="text-body-sm text-on-surface-muted truncate">
                    Local Monitor Session
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-body-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-on-surface-muted flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" /> API Host
                  </span>
                  <span className="font-mono text-[11px] text-on-surface truncate">
                    {apiBase}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-on-surface-muted">Last Sync</span>
                  <span className="tabular-nums text-on-surface">
                    {lastUpdated ? lastUpdated.toLocaleTimeString() : "—"}
                  </span>
                </div>
              </div>

              <div className="rounded-md bg-status-warning-soft/70 border border-amber-300/60 px-gutter-md py-gutter-sm flex items-start gap-2 text-[11px] text-on-status-warning-soft">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Auth is not enabled on the current FastAPI backend. Traffic
                  source type (synthetic vs. live capture) is not tagged by the
                  database schema.
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate("settings");
                }}
                className="w-full py-gutter-xs rounded border border-border-subtle text-body-sm font-medium text-on-surface hover:bg-surface-subtle"
              >
                Open Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
