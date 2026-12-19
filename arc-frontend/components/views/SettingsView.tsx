"use client";

import React, { useState } from "react";
import { Save, Settings as SettingsIcon, Link2, Bell, Check } from "lucide-react";
import { DEFAULT_API_BASE } from "@/lib/api";

interface SettingsViewProps {
  apiBase: string;
  pollIntervalMs: number;
  connected: boolean;
  onSaveConfig: (apiBase: string, pollIntervalMs: number) => void;
}

export function SettingsView({
  apiBase,
  pollIntervalMs,
  connected,
  onSaveConfig,
}: SettingsViewProps) {
  const [urlInput, setUrlInput] = useState(apiBase);
  const [intervalInput, setIntervalInput] = useState(pollIntervalMs);
  const [savedBanner, setSavedBanner] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim() || DEFAULT_API_BASE;
    onSaveConfig(cleaned, intervalInput);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  const integrations = [
    {
      name: "FastAPI Backend",
      detail: apiBase,
      status: connected ? "Connected" : "Offline",
      active: connected,
    },
    {
      name: "SIEM (e.g., Splunk, ELK)",
      detail: "Not yet implemented in backend",
      status: "Not Configured",
      active: false,
    },
    {
      name: "Threat Intelligence (e.g., MISP)",
      detail: "Not yet implemented in backend",
      status: "Not Configured",
      active: false,
    },
    {
      name: "Webhook / Alert Dispatch",
      detail: "Not yet implemented in backend",
      status: "Not Configured",
      active: false,
    },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
      <div className="lg:col-span-7 space-y-gutter-lg">
        {/* General Connection Config */}
        <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex items-center gap-gutter-sm mb-gutter-lg">
            <SettingsIcon className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Dashboard Connection Settings
            </h2>
          </header>

          <form onSubmit={handleSave} className="space-y-gutter-md text-body-md">
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
              <label
                htmlFor="api-base"
                className="sm:col-span-4 text-on-surface-subtle"
              >
                Backend API URL
              </label>
              <input
                id="api-base"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className="sm:col-span-8 rounded border border-border-subtle bg-surface-card px-gutter-md py-2 text-body-md font-mono text-mono-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-traffic-blue/30"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2">
              <label
                htmlFor="poll-interval"
                className="sm:col-span-4 text-on-surface-subtle"
              >
                Auto-Refresh Interval
              </label>
              <select
                id="poll-interval"
                value={intervalInput}
                onChange={(e) => setIntervalInput(Number(e.target.value))}
                className="sm:col-span-8 rounded border border-border-subtle bg-surface-card px-gutter-md py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-traffic-blue/30"
              >
                <option value={3000}>Every 3 seconds</option>
                <option value={5000}>Every 5 seconds (Default)</option>
                <option value={10000}>Every 10 seconds</option>
                <option value={30000}>Every 30 seconds</option>
              </select>
            </div>

            <div className="flex items-center justify-between pt-gutter-sm">
              <span className="text-body-sm text-on-surface-muted">
                Saved locally in browser storage.
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 transition-opacity"
              >
                {savedBanner ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Saved</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </article>

        {/* Integrations */}
        <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex items-center gap-gutter-sm mb-gutter-md">
            <Link2 className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Integrations
            </h2>
          </header>

          <div className="divide-y divide-border-subtle text-body-md">
            {integrations.map((intg) => (
              <div
                key={intg.name}
                className="py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="font-medium text-on-surface">{intg.name}</div>
                  <div className="text-body-sm text-on-surface-muted font-mono">
                    {intg.detail}
                  </div>
                </div>
                <span
                  className={`px-gutter-md py-0.5 rounded-full text-label-sm ${
                    intg.active
                      ? "bg-status-green-soft text-on-status-green-soft"
                      : "bg-surface-muted text-on-surface-muted"
                  }`}
                >
                  {intg.status}
                </span>
              </div>
            ))}
          </div>
        </article>
      </div>

      {/* Right Column: Notification / Status Notes */}
      <div className="lg:col-span-5 space-y-gutter-lg">
        <article className="bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl">
          <header className="flex items-center gap-gutter-sm mb-gutter-md">
            <Bell className="w-[18px] h-[18px] text-on-surface" />
            <h2 className="font-title text-title-md text-on-surface">
              Backend Capabilities
            </h2>
          </header>
          <p className="text-body-sm text-on-surface-subtle leading-relaxed mb-4">
            Authentication, RBAC, email alert dispatch, and database retention
            policies are not yet exposed by the current FastAPI backend. Those
            controls are intentionally omitted until corresponding server
            endpoints are added.
          </p>
          <div className="rounded-md bg-surface-subtle border border-border-subtle p-gutter-md text-body-sm space-y-1.5">
            <div className="font-semibold text-on-surface">Active Endpoints</div>
            <div className="font-mono text-[11px] text-on-surface-subtle">
              GET /api/health
              <br />
              GET /api/dashboard
              <br />
              GET /api/traffic
              <br />
              GET /api/threats
              <br />
              GET /api/alerts
              <br />
              GET /api/tls
              <br />
              POST /api/alerts/generate
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
