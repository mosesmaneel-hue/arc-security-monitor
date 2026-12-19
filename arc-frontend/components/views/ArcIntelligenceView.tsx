"use client";

import React, { useState } from "react";
import {
  History,
  MessageSquare,
  Plus,
  Send,
  User,
  Info,
} from "lucide-react";
import type { ArcTelemetryState } from "@/lib/types";
import { computeAverageEntropy, countUniqueFlows, formatBytes } from "@/lib/api";

interface ArcIntelligenceViewProps {
  data: ArcTelemetryState;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
}

function buildLocalSummary(prompt: string, data: ArcTelemetryState): string {
  const q = prompt.toLowerCase();
  const flows = data.dashboard?.iat?.flow_count ?? countUniqueFlows(data.traffic);
  const bytes = data.traffic.reduce((s, r) => s + (r.packet_size || 0), 0);
  const avgEntropy = computeAverageEntropy(data.dashboard?.entropy);

  if (q.includes("alert")) {
    if (data.alerts.length === 0) {
      return `There are currently 0 saved alerts in the SQLite database. Try running anomaly detection via the "+" button in the top bar (POST /api/alerts/generate).`;
    }
    const top = data.alerts[0];
    return `Found ${data.alerts.length} alert(s). Most recent: "${top.category}" (${top.severity}) on flow ${top.flow_id}. Status: ${top.status}.`;
  }

  if (q.includes("threat") || q.includes("anomal")) {
    if (data.threats.length === 0) {
      return (
        data.threatsMessage ||
        `No anomalous traffic records are currently flagged by Isolation Forest across ${data.trafficTotal} packet record(s).`
      );
    }
    const top = data.threats[0];
    return `Isolation Forest flagged ${data.threats.length} anomalous record(s). Highest example: "${top.category}" (${top.severity}) from ${top.src_ip} → ${top.dst_ip}, anomaly score ${top.anomaly_score.toFixed(4)}.`;
  }

  if (q.includes("tls") || q.includes("ja3")) {
    return `Observed ${data.tlsTotal} TLS handshake record(s) (ClientHello / ServerHello). ${
      data.tlsHandshakes[0]?.ja3_hash
        ? `Latest JA3 hash: ${data.tlsHandshakes[0].ja3_hash}.`
        : "No JA3 hash metadata present yet."
    }`;
  }

  if (q.includes("health") || q.includes("status")) {
    return data.connected
      ? `Backend API is healthy (${data.health?.service || "ARC Backend"}). Measured round-trip latency: ${data.latencyMs ?? "—"} ms.`
      : `Backend API is currently unreachable. Verify FastAPI is running on 127.0.0.1:8000.`;
  }

  return `Live SQLite snapshot: ${data.trafficTotal} packet record(s) across ${flows} unique flow(s) (${formatBytes(bytes)}), average entropy ${avgEntropy.toFixed(2)}, ${data.threats.length} AI threat anomaly(ies), ${data.alertsTotal} saved alert(s), and ${data.tlsTotal} TLS handshake(s). Ask about "alerts", "threats", "TLS", or "health" for details.`;
}

const QUICK_PROMPTS = [
  "Summarize current alerts",
  "Any AI threat anomalies?",
  "Check TLS fingerprints",
  "Backend health status",
];

export function ArcIntelligenceView({ data }: ArcIntelligenceViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: buildLocalSummary("overview", data),
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [input, setInput] = useState("");

  const sendPrompt = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const now = new Date().toLocaleTimeString();
    const reply = buildLocalSummary(trimmed, data);

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: trimmed, timestamp: now },
      {
        id: `a-${Date.now() + 1}`,
        role: "assistant",
        text: reply,
        timestamp: now,
      },
    ]);
    setInput("");
  };

  return (
    <div className="space-y-gutter-lg">
      <div className="rounded-md border border-border-subtle bg-surface-card px-gutter-lg py-2.5 flex items-center gap-2 text-body-sm text-on-surface-subtle card-shadow">
        <Info className="w-4 h-4 text-traffic-blue shrink-0" />
        <span>
          <strong className="text-on-surface font-semibold">
            LLM Backend Under Development:
          </strong>{" "}
          This assistant currently generates deterministic summaries directly
          from live FastAPI telemetry (no external LLM API connected).
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg min-h-[480px]">
        {/* Quick Prompts Sidebar */}
        <aside className="lg:col-span-3 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-gutter-sm mb-gutter-md">
              <History className="w-4 h-4 text-on-surface" />
              <h2 className="font-title text-title-md text-on-surface">
                Quick Queries
              </h2>
            </div>

            <div className="space-y-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendPrompt(q)}
                  className="w-full text-left p-gutter-sm rounded-md hover:bg-surface-subtle flex items-center gap-2 text-body-md text-on-surface-subtle hover:text-on-surface transition-colors"
                >
                  <MessageSquare className="w-4 h-4 shrink-0 text-on-surface-muted" />
                  <span>{q}</span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              setMessages([
                {
                  id: `reset-${Date.now()}`,
                  role: "assistant",
                  text: buildLocalSummary("overview", data),
                  timestamp: new Date().toLocaleTimeString(),
                },
              ])
            }
            className="mt-gutter-lg w-full py-gutter-sm rounded-md bg-ink-dark text-on-ink-dark font-label text-label-lg flex items-center justify-center gap-2 hover:opacity-90"
          >
            <Plus className="w-4 h-4" />
            <span>Reset Summary</span>
          </button>
        </aside>

        {/* Chat Panel */}
        <section className="lg:col-span-9 bg-surface-card rounded-lg border border-border-subtle card-shadow p-gutter-xl flex flex-col justify-between gap-gutter-lg">
          <div className="space-y-gutter-md overflow-y-auto max-h-[380px] pr-1">
            {messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex flex-col items-end gap-1">
                  <div className="flex items-center gap-2">
                    <div className="px-gutter-lg py-gutter-sm rounded-md bg-traffic-blue-soft text-on-surface text-body-md max-w-xl">
                      {msg.text}
                    </div>
                    <div className="w-8 h-8 rounded-full bg-surface-muted flex items-center justify-center shrink-0">
                      <User className="w-4 h-4 text-on-surface-subtle" />
                    </div>
                  </div>
                  <span className="text-[11px] text-on-surface-muted pr-10 tabular-nums">
                    {msg.timestamp}
                  </span>
                </div>
              ) : (
                <div key={msg.id} className="flex items-start gap-gutter-md">
                  <div className="w-8 h-8 rounded-md bg-ink-dark text-on-ink-dark flex items-center justify-center shrink-0 font-headline text-label-lg">
                    A
                  </div>
                  <div className="flex-1 bg-surface-subtle border border-border-subtle rounded-lg p-gutter-md">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-title text-body-md font-semibold text-on-surface">
                        ARC Telemetry Summary
                      </span>
                      <span className="text-[11px] text-on-surface-muted tabular-nums">
                        {msg.timestamp}
                      </span>
                    </div>
                    <p className="text-body-md text-on-surface-subtle leading-relaxed">
                      {msg.text}
                    </p>
                  </div>
                </div>
              )
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="bg-surface-subtle border border-border-subtle rounded-lg px-gutter-md py-gutter-sm flex items-center gap-gutter-sm"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about alerts, threats, TLS fingerprints, or backend health..."
              className="flex-1 bg-transparent border-0 text-body-md text-on-surface placeholder-on-surface-muted focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send"
              className="w-9 h-9 rounded-md bg-ink-dark text-on-ink-dark flex items-center justify-center hover:opacity-90 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
