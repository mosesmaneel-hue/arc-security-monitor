import type { NavSectionId } from "./types";

export interface NavItemConfig {
  id: NavSectionId;
  label: string;
  breadcrumb: string;
  subtitle?: string;
  expandable?: boolean;
  icon:
    | "home"
    | "security"
    | "hub"
    | "radar"
    | "manage_accounts"
    | "verified_user"
    | "notifications_active"
    | "monitoring"
    | "add_circle"
    | "settings";
}

export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: "overview",
    label: "Overview Dashboard",
    breadcrumb: "Overview",
    expandable: false,
    icon: "home",
  },
  {
    id: "data-diode",
    label: "Data Diode Monitor",
    breadcrumb: "Data Diode Monitor",
    subtitle: "Monitor the unidirectional data flow and system components.",
    expandable: true,
    icon: "security",
  },
  {
    id: "network-monitoring",
    label: "Network Monitoring",
    breadcrumb: "Network Monitoring",
    subtitle: "Live metadata records, throughput, and protocol breakdown.",
    expandable: true,
    icon: "hub",
  },
  {
    id: "ai-threat-detection",
    label: "AI Threat Detection",
    breadcrumb: "AI Threat Detection",
    subtitle: "Isolation Forest anomaly scoring and rule-based threat classification.",
    expandable: true,
    icon: "radar",
  },
  {
    id: "behavioural-analysis",
    label: "Behavioural Analysis",
    breadcrumb: "Behavioural Analysis",
    subtitle: "Traffic entropy and flow inter-arrival time (IAT) analysis.",
    expandable: true,
    icon: "manage_accounts",
  },
  {
    id: "tls-fingerprinting",
    label: "TLS Fingerprinting",
    breadcrumb: "TLS Fingerprinting",
    subtitle: "ClientHello / ServerHello metadata and JA3 hash fingerprints.",
    expandable: true,
    icon: "verified_user",
  },
  {
    id: "alerts-analytics",
    label: "Alerts & Analytics",
    breadcrumb: "Alerts & Analytics",
    subtitle: "Generated security alerts, severity distribution, and alert history.",
    expandable: true,
    icon: "notifications_active",
  },
  {
    id: "system-health",
    label: "System Health",
    breadcrumb: "System Health",
    subtitle: "Backend API availability, latency, and database diagnostics.",
    expandable: true,
    icon: "monitoring",
  },
  {
    id: "arc-intelligence",
    label: "ARC Intelligence",
    breadcrumb: "ARC Intelligence",
    subtitle: "Automated triage assistant grounded in live backend findings.",
    expandable: false,
    icon: "add_circle",
  },
  {
    id: "settings",
    label: "Settings",
    breadcrumb: "Settings",
    subtitle: "Dashboard polling interval, API endpoint, and data preferences.",
    expandable: false,
    icon: "settings",
  },
];
