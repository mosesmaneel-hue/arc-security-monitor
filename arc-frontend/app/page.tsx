"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw, X } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import { TrafficChart } from "@/components/TrafficChart";
import { ThreatTrendChart } from "@/components/ThreatTrendChart";
import { NetworkOverview } from "@/components/NetworkOverview";
import { SecurityAlerts } from "@/components/SecurityAlerts";
import { DataSourceNotice } from "@/components/DataSourceNotice";
import { DataDiodeView } from "@/components/views/DataDiodeView";
import { NetworkMonitoringView } from "@/components/views/NetworkMonitoringView";
import { ThreatsView } from "@/components/views/ThreatsView";
import { BehaviouralView } from "@/components/views/BehaviouralView";
import { TlsView } from "@/components/views/TlsView";
import { AlertsAnalyticsView } from "@/components/views/AlertsAnalyticsView";
import { SystemHealthView } from "@/components/views/SystemHealthView";
import { ArcIntelligenceView } from "@/components/views/ArcIntelligenceView";
import { SettingsView } from "@/components/views/SettingsView";
import {
  DEFAULT_API_BASE,
  fetchAllTelemetry,
  generateBackendAlerts,
} from "@/lib/api";
import { NAV_ITEMS } from "@/lib/navigation";
import type { ArcTelemetryState, NavSectionId } from "@/lib/types";

interface ToastState {
  type: "success" | "error";
  message: string;
}

const STORAGE_API_KEY = "arc_api_base";
const STORAGE_INTERVAL_KEY = "arc_poll_interval_ms";

export default function HomePage() {
  const [activeSection, setActiveSection] = useState<NavSectionId>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [apiBase, setApiBase] = useState<string>(DEFAULT_API_BASE);
  const [pollIntervalMs, setPollIntervalMs] = useState<number>(3000);

  const [generatingAlerts, setGeneratingAlerts] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [telemetry, setTelemetry] = useState<ArcTelemetryState>({
    health: null,
    dashboard: null,
    traffic: [],
    trafficTotal: 0,
    threats: [],
    threatsMessage: null,
    alerts: [],
    alertsTotal: 0,
    tlsHandshakes: [],
    tlsTotal: 0,
    latencyMs: null,
    connected: false,
    loading: true,
    error: null,
    lastUpdated: null,
  });

  // Load saved frontend connection preferences
  useEffect(() => {
    try {
      const savedUrl = window.localStorage.getItem(STORAGE_API_KEY);
      const savedInterval = window.localStorage.getItem(STORAGE_INTERVAL_KEY);
      if (savedUrl) setApiBase(savedUrl);
      if (savedInterval) {
        const parsed = Number(savedInterval);
        if (Number.isFinite(parsed) && parsed >= 1000) {
          setPollIntervalMs(parsed);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const res = await fetchAllTelemetry(apiBase);

      setTelemetry({
        health: res.health,
        dashboard: res.dashboard,
        traffic: res.traffic.traffic || [],
        trafficTotal: res.traffic.total_records ?? res.traffic.traffic?.length ?? 0,
        threats: res.threats.threats || [],
        threatsMessage: res.threats.message || null,
        alerts: res.alerts.alerts || [],
        alertsTotal: res.alerts.total_alerts ?? res.alerts.alerts?.length ?? 0,
        tlsHandshakes: res.tls.tls_handshakes || [],
        tlsTotal:
          res.tls.total_tls_connections ??
          res.dashboard?.tls?.total_tls_connections ??
          res.tls.tls_handshakes?.length ??
          0,
        latencyMs: res.latencyMs,
        connected: true,
        loading: false,
        error: null,
        lastUpdated: new Date(),
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to connect to ARC backend API.";
      setTelemetry((prev) => ({
        ...prev,
        connected: false,
        loading: false,
        error: `Connection failed (${apiBase}): ${message}`,
      }));
    }
  }, [apiBase]);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, pollIntervalMs);
    return () => clearInterval(timer);
  }, [loadData, pollIntervalMs]);

  const handleGenerateAlerts = useCallback(async () => {
    setGeneratingAlerts(true);
    setToast(null);
    try {
      const result = await generateBackendAlerts(apiBase);
      setToast({
        type: "success",
        message: `${result.message} New alerts: ${result.new_alerts} (Total: ${result.total_alerts}).`,
      });
      await loadData();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to generate alerts.";
      setToast({
        type: "error",
        message: `Alert generation failed — ${message}`,
      });
    } finally {
      setGeneratingAlerts(false);
    }
  }, [apiBase, loadData]);

  const handleSaveConfig = useCallback(
    (newBase: string, newInterval: number) => {
      setApiBase(newBase);
      setPollIntervalMs(newInterval);
      try {
        window.localStorage.setItem(STORAGE_API_KEY, newBase);
        window.localStorage.setItem(STORAGE_INTERVAL_KEY, String(newInterval));
      } catch {
        // Ignore storage errors
      }
      setToast({
        type: "success",
        message: `Updated API settings (${newBase}, refresh every ${
          newInterval / 1000
        }s).`,
      });
    },
    []
  );

  const activeNav = useMemo(
    () => NAV_ITEMS.find((item) => item.id === activeSection) || NAV_ITEMS[0],
    [activeSection]
  );

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col lg:block">
      <Sidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        connected={telemetry.connected}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        alertCount={telemetry.alertsTotal}
      />

      <div className="lg:ml-64 min-w-0 flex flex-col px-gutter-lg sm:px-gutter-xl py-gutter-xl gap-gutter-lg">
        <Topbar
          breadcrumb={activeNav.breadcrumb}
          subtitle={activeNav.subtitle}
          connected={telemetry.connected}
          loading={telemetry.loading}
          lastUpdated={telemetry.lastUpdated}
          apiBase={apiBase}
          alerts={telemetry.alerts}
          capture={telemetry.dashboard?.capture || telemetry.health?.capture || null}
          generatingAlerts={generatingAlerts}
          onRefresh={loadData}
          onGenerateAlerts={handleGenerateAlerts}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={setActiveSection}
        />

        {/* Offline / Error Banner */}
        {!telemetry.connected && !telemetry.loading && telemetry.error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-gutter-md rounded-md border border-status-red/40 bg-status-red-soft px-gutter-lg py-gutter-md text-body-sm text-on-status-red-soft"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="truncate sm:whitespace-normal">
                <strong className="font-semibold">Backend offline:</strong>{" "}
                {telemetry.error}
              </span>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 px-gutter-md py-1 rounded bg-surface-card border border-status-red/30 text-on-status-red-soft font-medium hover:bg-surface-subtle shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {/* Action Toast */}
        {toast && (
          <div
            role="status"
            className={`flex items-center justify-between gap-gutter-md rounded-md border px-gutter-lg py-gutter-sm text-body-sm ${
              toast.type === "success"
                ? "border-status-green/40 bg-status-green-soft text-on-status-green-soft"
                : "border-status-red/40 bg-status-red-soft text-on-status-red-soft"
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {toast.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{toast.message}</span>
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss message"
              className="p-0.5 rounded hover:bg-black/5 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Active Section Body */}
        <main className="flex-1 flex flex-col gap-gutter-lg">
          {activeSection === "overview" && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
                <TrafficChart
                  traffic={telemetry.traffic}
                  loading={telemetry.loading}
                  error={telemetry.error}
                />
                <ThreatTrendChart
                  threats={telemetry.threats}
                  alerts={telemetry.alerts}
                  threatsMessage={telemetry.threatsMessage}
                  loading={telemetry.loading}
                  error={telemetry.error}
                />
                <NetworkOverview
                  dashboard={telemetry.dashboard}
                  traffic={telemetry.traffic}
                  threats={telemetry.threats}
                  alerts={telemetry.alerts}
                  latencyMs={telemetry.latencyMs}
                  loading={telemetry.loading}
                />
                <SecurityAlerts
                  alerts={telemetry.alerts}
                  loading={telemetry.loading}
                  error={telemetry.error}
                  generatingAlerts={generatingAlerts}
                  connected={telemetry.connected}
                  onViewAll={() => setActiveSection("alerts-analytics")}
                  onGenerateAlerts={handleGenerateAlerts}
                />
              </div>

              <DataSourceNotice
                dataSources={telemetry.dashboard?.data_sources}
                captureInterface={telemetry.dashboard?.capture?.interface}
              />
            </>
          )}

          {activeSection === "data-diode" && (
            <DataDiodeView data={telemetry} />
          )}

          {activeSection === "network-monitoring" && (
            <NetworkMonitoringView data={telemetry} />
          )}

          {activeSection === "ai-threat-detection" && (
            <ThreatsView
              data={telemetry}
              generatingAlerts={generatingAlerts}
              onGenerateAlerts={handleGenerateAlerts}
            />
          )}

          {activeSection === "behavioural-analysis" && (
            <BehaviouralView data={telemetry} />
          )}

          {activeSection === "tls-fingerprinting" && (
            <TlsView data={telemetry} />
          )}

          {activeSection === "alerts-analytics" && (
            <AlertsAnalyticsView
              data={telemetry}
              generatingAlerts={generatingAlerts}
              onGenerateAlerts={handleGenerateAlerts}
            />
          )}

          {activeSection === "system-health" && (
            <SystemHealthView data={telemetry} apiBase={apiBase} />
          )}

          {activeSection === "arc-intelligence" && (
            <ArcIntelligenceView data={telemetry} />
          )}

          {activeSection === "settings" && (
            <SettingsView
              apiBase={apiBase}
              pollIntervalMs={pollIntervalMs}
              connected={telemetry.connected}
              onSaveConfig={handleSaveConfig}
            />
          )}
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 pt-gutter-sm border-t border-border-subtle text-body-sm text-on-surface-muted">
          <span>ARC Security Monitor — Adaptive Resource Creators</span>
          <span className="tabular-nums">
            {telemetry.lastUpdated
              ? `Last updated: ${telemetry.lastUpdated.toLocaleTimeString()}`
              : "Waiting for backend sync…"}
          </span>
        </footer>
      </div>
    </div>
  );
}
