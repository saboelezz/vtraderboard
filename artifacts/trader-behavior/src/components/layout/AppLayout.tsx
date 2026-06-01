import { ReactNode, useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useI18n, Lang } from "@/lib/i18n";
import { useTheme } from "@/lib/theme-context";
import { Sidebar } from "./Sidebar";
import { cn } from "@/lib/utils";
import {
  Globe, Moon, Sun, ChevronDown, X, Settings, Pencil, LogOut,
} from "lucide-react";
import { useClerk, useUser } from "@clerk/react";

export type NavMode = "sidebar" | "banner";

function getStoredNavMode(): NavMode {
  return (localStorage.getItem("tb_nav_mode") as NavMode) === "banner" ? "banner" : "sidebar";
}

// ── Language picker (top bar variant) ────────────────────────────────────────

const LANGUAGES: { code: Lang; flag: string; label: string }[] = [
  { code: "en", flag: "🇬🇧", label: "English" },
  { code: "es", flag: "🇪🇸", label: "Español" },
  { code: "ar", flag: "🇸🇦", label: "العربية" },
  { code: "zh", flag: "🇨🇳", label: "中文" },
  { code: "ru", flag: "🇷🇺", label: "Русский" },
];

function TopLangPicker() {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGUAGES.find(l => l.code === lang)!;

  useEffect(() => {
    function onOut(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onOut);
    return () => document.removeEventListener("mousedown", onOut);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
      >
        <Globe className="h-3.5 w-3.5" />
        <span>{current.flag}</span>
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute end-0 top-full mt-1 z-50 bg-popover border border-border rounded-lg shadow-lg overflow-hidden py-1 w-40">
          {LANGUAGES.map(({ code, flag, label }) => (
            <button
              key={code}
              onClick={() => { setLang(code); setOpen(false); }}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 w-full text-xs hover:bg-muted transition-colors",
                lang === code ? "text-primary font-medium" : "text-foreground"
              )}
            >
              <span>{flag}</span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Account slide-over panel ──────────────────────────────────────────────────

function AccountPanel({ onClose }: { onClose: () => void }) {
  const { signOut } = useClerk();
  const { user } = useUser();

  const clerkName = user?.fullName || user?.firstName || user?.primaryEmailAddress?.emailAddress || null;
  const clerkEmail = user?.primaryEmailAddress?.emailAddress || null;

  const [name, setName] = useState(() =>
    typeof window !== "undefined" ? (localStorage.getItem("tb_account_name") || "Demo Account") : "Demo Account"
  );
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  const save = () => {
    const v = draft.trim() || "Demo Account";
    setName(v);
    localStorage.setItem("tb_account_name", v);
    setEditing(false);
  };

  const displayName = clerkName || name;
  const initials = displayName.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]" onClick={onClose} />
      <div className="fixed inset-y-0 end-0 z-50 w-72 bg-card border-s border-border shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-border shrink-0">
          <h3 className="text-sm font-semibold text-foreground">Account</h3>
          <button
            onClick={onClose}
            className="h-7 w-7 flex items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-5 flex-1 overflow-y-auto">
          <div className="flex flex-col items-center gap-3 py-4">
            <div className="h-14 w-14 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg select-none">
              {initials}
            </div>
            {clerkName ? (
              <div className="flex flex-col items-center gap-1">
                <span className="font-semibold text-foreground text-sm">{displayName}</span>
                {clerkEmail && <span className="text-[11px] text-muted-foreground">{clerkEmail}</span>}
              </div>
            ) : editing ? (
              <div className="flex items-center gap-2 w-full max-w-[200px]">
                <input
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
                  autoFocus
                  className="flex-1 text-sm text-center bg-background border border-border rounded px-2 py-1 outline-none focus:ring-1 focus:ring-primary"
                />
                <button onClick={save} className="text-xs text-primary hover:underline font-medium shrink-0">Save</button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-foreground text-sm">{name}</span>
                <button
                  onClick={() => { setDraft(name); setEditing(true); }}
                  className="text-muted-foreground hover:text-foreground transition-colors"
                  title="Edit name"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <span className="text-[11px] text-muted-foreground px-2 py-0.5 rounded-full bg-muted/50 border border-border">
              TraderBoard Account
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "Account Type", value: "Demo" },
              { label: "Currency",     value: "USDT" },
              { label: "Broker",       value: "—" },
              { label: "Since",        value: "2026" },
            ].map(({ label, value }) => (
              <div key={label} className="bg-muted/40 rounded-lg px-3 py-2">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">{label}</p>
                <p className="text-sm font-semibold text-foreground mt-0.5">{value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-border p-3 shrink-0 space-y-0.5">
          <Link href="/settings" onClick={onClose}>
            <div className="flex items-center gap-2 px-3 py-2 rounded-md text-sm text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer">
              <Settings className="h-4 w-4" />
              <span>Account Settings</span>
            </div>
          </Link>
          <button
            onClick={() => signOut()}
            className="flex items-center gap-2 px-3 py-2 w-full rounded-md text-sm text-rose-500 hover:bg-rose-500/10 hover:text-rose-400 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </>
  );
}

// ── Top bar ───────────────────────────────────────────────────────────────────

function TopBar() {
  const { theme, toggle } = useTheme();
  const { t } = useI18n();
  const { user } = useUser();
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountName, setAccountName] = useState(() =>
    typeof window !== "undefined" ? (localStorage.getItem("tb_account_name") || "Demo Account") : "Demo Account"
  );

  useEffect(() => {
    const onStorage = () => setAccountName(localStorage.getItem("tb_account_name") || "Demo Account");
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const displayName = user?.fullName || user?.firstName || accountName;
  const initials = displayName.split(" ").map((w: string) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <>
      <div className="sticky top-0 z-30 h-11 bg-background/95 border-b border-border/50 backdrop-blur-sm flex items-center justify-end px-4 md:px-8 gap-1 shrink-0">
        <TopLangPicker />
        <button
          onClick={toggle}
          title={theme === "light" ? t("common.darkMode") : t("common.lightMode")}
          className="flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={() => setAccountOpen(true)}
          className="flex items-center gap-2 h-8 ps-1.5 pe-2.5 rounded-md hover:bg-muted transition-colors ms-0.5"
        >
          <div className="h-6 w-6 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-[10px] font-bold shrink-0 select-none">
            {initials}
          </div>
          <span className="hidden sm:block text-xs font-medium text-foreground">{displayName}</span>
          <ChevronDown className="h-3 w-3 text-muted-foreground hidden sm:block" />
        </button>
      </div>
      {accountOpen && <AccountPanel onClose={() => setAccountOpen(false)} />}
    </>
  );
}

// ── AppLayout ─────────────────────────────────────────────────────────────────

export function AppLayout({ children }: { children: ReactNode }) {
  const { dir } = useI18n();
  const [navMode, setNavMode] = useState<NavMode>(getStoredNavMode);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("tb_nav_collapsed") === "true");

  const toggleNavMode = () => {
    const next: NavMode = navMode === "sidebar" ? "banner" : "sidebar";
    setNavMode(next);
    localStorage.setItem("tb_nav_mode", next);
  };

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem("tb_nav_collapsed", String(next));
  };

  const isBanner = navMode === "banner";

  return (
    <div
      dir={dir}
      className={`flex min-h-[100dvh] bg-background text-foreground ${
        isBanner ? "flex-col" : dir === "rtl" ? "flex-row-reverse" : "flex-row"
      }`}
    >
      <Sidebar
        navMode={navMode}
        collapsed={collapsed}
        onToggleNavMode={toggleNavMode}
        onToggleCollapsed={toggleCollapsed}
      />
      <div className="flex-1 min-w-0 overflow-x-hidden flex flex-col">
        <TopBar />
        <main className="flex-1 p-4 md:p-8">
          <div className="mx-auto max-w-6xl w-full h-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
