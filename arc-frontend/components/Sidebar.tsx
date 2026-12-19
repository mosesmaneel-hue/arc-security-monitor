"use client";

import React from "react";
import {
  Home,
  Shield,
  Network,
  Radar,
  UserCog,
  ShieldCheck,
  BellRing,
  Activity,
  PlusCircle,
  Settings,
  ChevronDown,
  X,
} from "lucide-react";
import { NAV_ITEMS, type NavItemConfig } from "@/lib/navigation";
import type { NavSectionId } from "@/lib/types";

interface SidebarProps {
  activeSection: NavSectionId;
  onSelect: (id: NavSectionId) => void;
  connected: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  alertCount: number;
}

const ICON_MAP: Record<NavItemConfig["icon"], React.ComponentType<{ className?: string }>> = {
  home: Home,
  security: Shield,
  hub: Network,
  radar: Radar,
  manage_accounts: UserCog,
  verified_user: ShieldCheck,
  notifications_active: BellRing,
  monitoring: Activity,
  add_circle: PlusCircle,
  settings: Settings,
};

export function Sidebar({
  activeSection,
  onSelect,
  connected,
  mobileOpen,
  onCloseMobile,
  alertCount,
}: SidebarProps) {
  const handleSelect = (id: NavSectionId) => {
    onSelect(id);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-ink-dark/30 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-surface-card border-r border-border-subtle flex flex-col px-gutter-lg py-page-margin overflow-y-auto transition-transform duration-surface-enter ease-surface-enter lg:z-30 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-label="ARC Sidebar"
      >
        {/* Brand Block */}
        <div className="flex items-start justify-between gap-gutter-sm px-gutter-xs pb-gutter-xl mb-gutter-lg border-b border-border-subtle">
          <button
            type="button"
            onClick={() => handleSelect("overview")}
            className="flex items-start gap-gutter-md text-left min-w-0"
          >
            <div className="w-11 h-11 rounded-md bg-ink-dark text-on-ink-dark flex items-center justify-center shrink-0">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 4L4.5 20H7.8L9.5 16.2H14.5L16.2 20H19.5L12 4ZM10.6 13.6L12 10.4L13.4 13.6H10.6Z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="font-headline text-headline-lg text-on-surface leading-tight">
                ARC
              </div>
              <div className="font-body text-body-sm font-medium text-on-surface-subtle leading-snug mt-0.5">
                Adaptive Resource Creators
              </div>
              <div className="font-body text-label-sm text-on-surface-muted leading-snug mt-0.5">
                Unidirectional AI Security
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden p-1 rounded text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 flex flex-col gap-1.5" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = ICON_MAP[item.icon];
            const isActive = activeSection === item.id;
            const showAlertBadge =
              item.id === "alerts-analytics" && alertCount > 0 && !isActive;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`w-full flex items-center justify-between px-gutter-md py-2.5 rounded text-left transition-colors duration-state-change ease-state-change ${
                  isActive
                    ? "bg-surface-muted border border-border-subtle card-shadow text-on-surface font-semibold"
                    : "border border-transparent text-on-surface-subtle hover:bg-surface-subtle hover:text-on-surface"
                }`}
              >
                <span className="flex items-center gap-gutter-md min-w-0">
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive ? "text-on-surface" : "text-on-surface-subtle"
                    }`}
                  />
                  <span
                    className={`font-label text-[14px] leading-5 truncate ${
                      isActive ? "font-semibold" : "font-medium"
                    }`}
                  >
                    {item.label}
                  </span>
                </span>

                <span className="flex items-center gap-1.5 shrink-0">
                  {showAlertBadge && (
                    <span className="px-1.5 py-0.5 rounded-full bg-accent-soft text-on-accent-soft text-[11px] font-semibold tabular-nums leading-none">
                      {alertCount > 99 ? "99+" : alertCount}
                    </span>
                  )}
                  {item.expandable && !isActive && (
                    <ChevronDown className="w-4 h-4 text-on-surface-muted" />
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Subtle Status Footer */}
        <div className="mt-6 pt-gutter-lg border-t border-border-subtle px-gutter-xs">
          <div className="flex items-center justify-between text-body-sm">
            <span className="flex items-center gap-2 text-on-surface-subtle">
              <span
                className={`w-2 h-2 rounded-full ${
                  connected ? "bg-status-green" : "bg-status-red"
                }`}
              />
              <span className="font-medium text-on-surface">
                {connected ? "API Connected" : "API Offline"}
              </span>
            </span>
            <span className="font-mono text-[11px] text-on-surface-muted">
              v1.0.0
            </span>
          </div>
          <p className="mt-1 text-[11px] text-on-surface-muted leading-snug">
            FastAPI · SQLite Metadata Store
          </p>
        </div>
      </aside>
    </>
  );
}
