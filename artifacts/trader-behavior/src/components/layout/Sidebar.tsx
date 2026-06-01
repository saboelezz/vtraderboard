import { useEffect, useState, useRef } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard, ListOrdered, BrainCircuit, Download,
  Activity, Settings as SettingsIcon, Menu, X,
  ChevronLeft, ChevronRight, PanelLeft, LayoutTemplate,
  TrendingUp, TrendingDown,
  ShieldAlert, PieChart, LineChart, FileText, Newspaper, Info,
  CalendarDays, Target, LayoutGrid, Receipt, LogOut,
  Layers, FlaskConical, Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useClerk } from "@clerk/react";
import type { NavMode } from "./AppLayout";

interface SidebarProps {
  navMode: NavMode;
  collapsed: boolean;
  onToggleNavMode: () => void;
  onToggleCollapsed: () => void;
}

const NAV_GROUPS = [
  {
    groupLabel: "nav.analytics",
    items: [
      { href: "/",         labelKey: "nav.dashboard",     icon: LayoutDashboard },
      { href: "/calendar", labelKey: "nav.calendar",      icon: CalendarDays },
      { href: "/strategy", labelKey: "nav.strategyAssets", icon: Target },
      { href: "/heatmaps", labelKey: "nav.heatmaps",      icon: LayoutGrid },
    ]
  },
  {
    groupLabel: "nav.trading",
    items: [
      { href: "/trades", labelKey: "nav.trades", icon: ListOrdered },
      { href: "/behavior", labelKey: "nav.behavior", icon: BrainCircuit },
      { href: "/risk", labelKey: "nav.risk", icon: ShieldAlert },
      { href: "/pnl-breakdown", labelKey: "nav.pnlBreakdown", icon: PieChart },
      { href: "/income",        labelKey: "nav.incomeStatement", icon: Receipt },
      { href: "/trends", labelKey: "nav.trends", icon: LineChart },
    ]
  },
  {
    groupLabel: "nav.data",
    items: [
      { href: "/import", labelKey: "nav.import", icon: Download },
      { href: "/health", labelKey: "nav.sourceHealth", icon: Activity },
    ]
  },
  {
    groupLabel: "nav.portfolio",
    items: [
      { href: "/positions", labelKey: "nav.positions", icon: Layers },
      { href: "/backtest", labelKey: "nav.backtest", icon: FlaskConical },
      { href: "/plans", labelKey: "nav.plans", icon: Zap },
    ]
  },
  {
    groupLabel: "nav.other",
    items: [
      { href: "/reports", labelKey: "nav.reports", icon: FileText },
      { href: "/news", labelKey: "nav.news", icon: Newspaper },
      { href: "/fundamentals", labelKey: "nav.fundamentals", icon: Info },
      { href: "/settings", labelKey: "nav.settings", icon: SettingsIcon },
    ]
  }
];



// ── Candlestick logo icon ─────────────────────────────────────────────────────

function TraderBoardIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="32" height="32" rx="7" fill="#032670"/>
      <line x1="7.5" y1="7" x2="7.5" y2="23" stroke="#f87171" strokeWidth="1.5" strokeLinecap="round"/>
      <rect x="5" y="11" width="5" height="8" rx="1" fill="#f87171"/>
      <line x1="16" y1="5" x2="16" y2="22" stroke="#4ade80" strokeWidth="1.5" strokeLinecap="round"/>
      <rect x="13.5" y="8" width="5" height="9" rx="1" fill="#4ade80"/>
      <line x1="24.5" y1="8" x2="24.5" y2="25" stroke="#60A5FA" strokeWidth="1.5" strokeLinecap="round"/>
      <rect x="22" y="13" width="5" height="7" rx="1" fill="#60A5FA"/>
    </svg>
  );
}

function BrandLogo({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <TraderBoardIcon size={28} />
      {!collapsed && (
        <span className="font-bold text-sm tracking-tight truncate">
          <span className="text-sidebar-foreground">Trader</span>
          <span style={{ color: '#60A5FA' }}>Board</span>
        </span>
      )}
    </div>
  );
}


// ── Live stat chips (banner mode only) ───────────────────────────────────────

function TodayStatChip() {
  const today = new Date().toISOString().split("T")[0];
  const { data: dayData } = useQuery({
    queryKey: ["banner-today", today],
    queryFn: () => fetch(`/api/tba/day/${today}`).then(r => r.json()),
    staleTime: 3 * 60 * 1000, retry: false,
  });
  const { data: behaviorData } = useQuery({
    queryKey: ["banner-behavior"],
    queryFn: () => fetch("/api/tba/behavior?period=month").then(r => r.json()),
    staleTime: 5 * 60 * 1000, retry: false,
  });

  const pnl   = dayData?.summary?.netPnl as number | undefined;
  const score = behaviorData?.overallScore as number | undefined;

  if (pnl == null && score == null) return null;

  return (
    <div className="hidden lg:flex items-center gap-1.5 me-1">
      {pnl != null && (
        <div className={cn(
          "flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border",
          pnl > 0  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
          : pnl < 0 ? "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20"
          : "bg-muted/50 text-muted-foreground border-border"
        )}>
          {pnl >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          <span className="text-[9px] opacity-60 me-0.5">Today</span>
          {pnl >= 0 ? "+" : ""}{pnl.toFixed(0)}
        </div>
      )}
      {score != null && (
        <div className={cn(
          "flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border",
          score >= 75 ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
          : score >= 50 ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
          : "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20"
        )}>
          <BrainCircuit className="h-3 w-3" />
          <span className="text-[9px] opacity-60 me-0.5">Score</span>
          {score}
        </div>
      )}
    </div>
  );
}

// ── Sidebar nav item ──────────────────────────────────────────────────────────

function SideNavItem({ href, labelKey, icon: Icon, active, collapsed }: {
  href: string; labelKey: string; icon: React.ElementType;
  active: boolean; collapsed: boolean;
}) {
  const { t } = useI18n();
  return (
    <Link href={href}>
      <div
        title={collapsed ? t(labelKey) : undefined}
        className={cn(
          "flex items-center gap-3 px-3 py-2 rounded-md transition-colors cursor-pointer mb-0.5 text-sm relative",
          collapsed && "justify-center px-2",
          active
            ? "bg-sidebar-primary/20 text-sidebar-primary font-semibold"
            : "text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        )}
      >
        {active && !collapsed && (
          <span className="absolute start-0 top-1/2 -translate-y-1/2 w-0.5 h-4 bg-sidebar-primary rounded-full" />
        )}
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span>{t(labelKey)}</span>}
      </div>
    </Link>
  );
}

// ── Main Sidebar export ───────────────────────────────────────────────────────

export function Sidebar({ navMode, collapsed, onToggleNavMode, onToggleCollapsed }: SidebarProps) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(
    () => new Set(NAV_GROUPS.map(g => g.groupLabel))
  );
  const { t, dir } = useI18n();
  const { signOut } = useClerk();

  const toggleGroup = (label: string) => setExpandedGroups(prev => {
    const next = new Set(prev);
    if (next.has(label)) next.delete(label); else next.add(label);
    return next;
  });

  const isRTL = dir === "rtl";
  const CollapseIcon = isRTL
    ? (collapsed ? ChevronLeft : ChevronRight)
    : (collapsed ? ChevronRight : ChevronLeft);

  const sidebarFooterBtn = cn(
    "flex items-center gap-3 px-3 py-2 rounded-md w-full text-sm transition-colors",
    "text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
  );

  /* ── Mobile drawer (navy, same as sidebar) ─────────────────────────────── */
  const MobileDrawer = mobileOpen ? (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm md:hidden"
      onClick={() => setMobileOpen(false)}
    >
      <div
        className="fixed inset-y-0 start-0 w-72 max-w-xs bg-sidebar border-e border-sidebar-border p-5 flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <BrandLogo />
          <button
            onClick={() => setMobileOpen(false)}
            className="h-7 w-7 flex items-center justify-center rounded-md text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto">
          {NAV_GROUPS.map((group) => {
            const isExpanded = expandedGroups.has(group.groupLabel);
            return (
              <div key={group.groupLabel} className="mb-1">
                <button
                  onClick={() => toggleGroup(group.groupLabel)}
                  className="flex items-center justify-between w-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-sidebar-foreground/35 hover:text-sidebar-foreground/60 transition-colors rounded-md"
                >
                  <span>{t(group.groupLabel)}</span>
                  <ChevronRight className={cn("h-3 w-3 transition-transform duration-200 shrink-0", isExpanded && "rotate-90")} />
                </button>
                {isExpanded && group.items.map(({ href, labelKey, icon }) => (
                  <div key={href} onClick={() => setMobileOpen(false)}>
                    <SideNavItem href={href} labelKey={labelKey} icon={icon} active={location === href} collapsed={false} />
                  </div>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="mt-auto pt-4 border-t border-sidebar-border/50 space-y-0.5">
          <button
            onClick={() => signOut()}
            className="flex items-center gap-3 w-full px-3 py-2 rounded-md text-sm text-rose-400 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  ) : null;

  /* ── BANNER MODE ───────────────────────────────────────────────────────── */
  if (navMode === "banner") {
    return (
      <>
        {/* Mobile banner header */}
        <header className="md:hidden sticky top-0 z-40 bg-sidebar border-b border-sidebar-border px-4 h-14 flex items-center justify-between">
          <BrandLogo />
          <button
            onClick={() => setMobileOpen(true)}
            className="h-8 w-8 flex items-center justify-center rounded-md text-sidebar-foreground/70 hover:bg-sidebar-accent transition-colors"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        {/* Desktop banner */}
        <header className="hidden md:block sticky top-0 z-40 bg-sidebar/95 backdrop-blur-sm border-b border-sidebar-border shadow-md">
          <div className="flex items-stretch h-14 px-5 gap-2">
            <div className="flex items-center gap-2.5 pe-4 border-e border-sidebar-border/50 me-1 shrink-0">
              <BrandLogo />
            </div>

            <div className="flex-1" />
            <div className="flex items-center gap-1">
              <TodayStatChip />
              <button
                onClick={onToggleNavMode}
                title={t("nav.sidebarMode")}
                className="flex items-center justify-center h-8 w-8 rounded-md text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {MobileDrawer}
      </>
    );
  }

  /* ── SIDEBAR MODE ──────────────────────────────────────────────────────── */
  return (
    <>
      {/* Mobile header (navy) */}
      <div className="md:hidden sticky top-0 z-40 px-4 h-14 flex items-center justify-between border-b border-sidebar-border bg-sidebar">
        <BrandLogo />
        <button
          onClick={() => setMobileOpen(true)}
          className="h-8 w-8 flex items-center justify-center rounded-md text-sidebar-foreground/70 hover:bg-sidebar-accent transition-colors"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {MobileDrawer}

      {/* Desktop sidebar (always navy) */}
      <aside className={cn(
        "hidden md:flex flex-col border-e border-sidebar-border bg-sidebar h-screen sticky top-0 transition-all duration-200 overflow-hidden",
        collapsed ? "w-[60px]" : "w-60"
      )}>
        {/* Logo + collapse */}
        <div className={cn(
          "flex items-center border-b border-sidebar-border/60 h-14 px-3 shrink-0",
          collapsed ? "justify-center" : "justify-between"
        )}>
          <BrandLogo collapsed={collapsed} />
          {!collapsed && (
            <button
              onClick={onToggleCollapsed}
              title={t("nav.collapse")}
              className="h-7 w-7 flex items-center justify-center rounded-md text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors shrink-0 ms-1"
            >
              <CollapseIcon className="h-3.5 w-3.5" />
            </button>
          )}
          {collapsed && (
            <button
              onClick={onToggleCollapsed}
              title={t("nav.expand")}
              className="absolute bottom-auto mt-1 h-7 w-7 flex items-center justify-center rounded-md text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
              style={{ position: "relative" }}
            >
              <CollapseIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Nav groups */}
        <nav className="flex-1 p-2 overflow-y-auto overflow-x-hidden">
          {NAV_GROUPS.map((group) => {
            const isExpanded = expandedGroups.has(group.groupLabel);
            return (
              <div key={group.groupLabel} className="mb-1">
                {collapsed ? (
                  <div className="border-t border-sidebar-border/30 my-2" />
                ) : (
                  <button
                    onClick={() => toggleGroup(group.groupLabel)}
                    className="flex items-center justify-between w-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-sidebar-foreground/35 hover:text-sidebar-foreground/60 transition-colors rounded-md"
                  >
                    <span>{t(group.groupLabel)}</span>
                    <ChevronRight className={cn("h-3 w-3 transition-transform duration-200 shrink-0", isExpanded && "rotate-90")} />
                  </button>
                )}
                {(collapsed || isExpanded) && group.items.map(({ href, labelKey, icon }) => (
                  <SideNavItem
                    key={href}
                    href={href}
                    labelKey={labelKey}
                    icon={icon}
                    active={location === href}
                    collapsed={collapsed}
                  />
                ))}
              </div>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="border-t border-sidebar-border/50 p-2 space-y-0.5 shrink-0">
          <button
            onClick={onToggleNavMode}
            title={collapsed ? t("nav.bannerMode") : undefined}
            className={cn(sidebarFooterBtn, collapsed && "justify-center px-2")}
          >
            <LayoutTemplate className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{t("nav.bannerMode")}</span>}
          </button>
          <button
            onClick={() => signOut()}
            title={collapsed ? "Sign Out" : undefined}
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md w-full text-sm transition-colors",
              "text-rose-400 hover:bg-rose-500/10",
              collapsed && "justify-center px-2"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
