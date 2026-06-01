import { useEffect, useRef } from "react";
import { Switch, Route, Redirect, useLocation, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n";
import { ThemeProvider } from "@/lib/theme-context";
import { ClerkProvider, SignIn, SignUp, Show, useClerk } from "@clerk/react";
import { shadcn } from "@clerk/themes";

import { AppLayout } from "@/components/layout/AppLayout";
import Dashboard from "@/pages/Dashboard";
import Calendar from "@/pages/Calendar";
import StrategyAssets from "@/pages/StrategyAssets";
import Heatmaps from "@/pages/Heatmaps";
import DayView from "@/pages/DayView";
import Trades from "@/pages/Trades";
import Behavior from "@/pages/Behavior";
import Risk from "@/pages/Risk";
import PnlBreakdown from "@/pages/PnlBreakdown";
import Trends from "@/pages/Trends";
import Import from "@/pages/Import";
import IncomeStatement from "@/pages/IncomeStatement";
import Reports from "@/pages/Reports";
import News from "@/pages/News";
import Fundamentals from "@/pages/Fundamentals";
import SourceHealth from "@/pages/SourceHealth";
import Settings from "@/pages/Settings";
import Positions from "@/pages/Positions";
import Backtest from "@/pages/Backtest";
import Plans from "@/pages/Plans";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string;

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY");
}

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#1961D5",
    colorForeground: "#f0f6ff",
    colorMutedForeground: "#8b97a9",
    colorDanger: "#ef4444",
    colorBackground: "#0d1117",
    colorInput: "#1a2233",
    colorInputForeground: "#f0f6ff",
    colorNeutral: "#2a3444",
    fontFamily: "Inter, system-ui, sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#0d1117] border border-[#2a3444] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-2xl",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-white font-bold",
    headerSubtitle: "text-[#8b97a9]",
    socialButtonsBlockButtonText: "text-white",
    formFieldLabel: "text-[#8b97a9] text-sm",
    footerActionLink: "text-[#1961D5] hover:text-[#4a8af4]",
    footerActionText: "text-[#8b97a9]",
    dividerText: "text-[#8b97a9]",
    identityPreviewEditButton: "text-[#1961D5]",
    formFieldSuccessText: "text-emerald-400",
    alertText: "text-white",
    logoBox: "flex justify-center py-2",
    logoImage: "h-10 w-auto",
    socialButtonsBlockButton: "border border-[#2a3444] bg-[#1a2233] hover:bg-[#2a3444] text-white",
    formButtonPrimary: "bg-[#1961D5] hover:bg-[#1553b8] text-white",
    formFieldInput: "bg-[#1a2233] border-[#2a3444] text-white",
    footerAction: "bg-transparent",
    dividerLine: "bg-[#2a3444]",
    alert: "bg-[#1a2233] border-[#2a3444]",
    otpCodeFieldInput: "bg-[#1a2233] border-[#2a3444] text-white",
    formFieldRow: "gap-2",
    main: "gap-4",
  },
};

function SignInPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0d1117] px-4">
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </div>
  );
}

function SignUpPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0d1117] px-4">
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </div>
  );
}

function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0d1117] px-6 text-center">
      <div className="space-y-8 max-w-lg">
        <div className="flex justify-center">
          <img src={`${basePath}/logo.svg`} alt="TraderBoard" className="h-16 w-auto" />
        </div>
        <div className="space-y-3">
          <h1 className="text-5xl font-bold text-white tracking-tight">TraderBoard</h1>
          <p className="text-[#8b97a9] text-lg leading-relaxed">
            Behavioral analytics and performance tracking for serious traders.
            Understand your edge, fix your leaks, grow consistently.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-4 py-2">
          {[
            { label: "Track P&L", desc: "Gross, net, fees" },
            { label: "Behavior AI", desc: "Patterns & coaching" },
            { label: "Multi-Exchange", desc: "Binance, Bybit, OKX" },
          ].map(item => (
            <div key={item.label} className="p-3 rounded-xl border border-[#2a3444] bg-[#1a2233] space-y-1">
              <p className="text-white text-sm font-semibold">{item.label}</p>
              <p className="text-[#8b97a9] text-xs">{item.desc}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-3 justify-center">
          <a
            href={`${basePath}/sign-up`}
            className="px-6 py-3 rounded-xl bg-[#1961D5] text-white font-semibold hover:bg-[#1553b8] transition-colors"
          >
            Get Started — Free
          </a>
          <a
            href={`${basePath}/sign-in`}
            className="px-6 py-3 rounded-xl border border-[#2a3444] text-[#f0f6ff] font-semibold hover:bg-[#1a2233] transition-colors"
          >
            Sign In
          </a>
        </div>
      </div>
    </div>
  );
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const unsub = addListener(({ user }) => {
      const id = user?.id ?? null;
      if (prevRef.current !== undefined && prevRef.current !== id) qc.clear();
      prevRef.current = id;
    });
    return unsub;
  }, [addListener, qc]);
  return null;
}

function AppRoutes() {
  return (
    <>
      <Show when="signed-in">
        <AppLayout>
          <Switch>
            <Route path="/" component={Dashboard} />
            <Route path="/calendar" component={Calendar} />
            <Route path="/strategy" component={StrategyAssets} />
            <Route path="/heatmaps" component={Heatmaps} />
            <Route path="/day/:date" component={DayView} />
            <Route path="/trades" component={Trades} />
            <Route path="/behavior" component={Behavior} />
            <Route path="/risk" component={Risk} />
            <Route path="/pnl-breakdown" component={PnlBreakdown} />
            <Route path="/income" component={IncomeStatement} />
            <Route path="/trends" component={Trends} />
            <Route path="/import" component={Import} />
            <Route path="/reports" component={Reports} />
            <Route path="/news" component={News} />
            <Route path="/fundamentals" component={Fundamentals} />
            <Route path="/health" component={SourceHealth} />
            <Route path="/settings" component={Settings} />
            <Route path="/positions" component={Positions} />
            <Route path="/backtest" component={Backtest} />
            <Route path="/plans" component={Plans} />
            <Route component={NotFound} />
          </Switch>
        </AppLayout>
      </Show>
      <Show when="signed-out">
        <Switch>
          <Route path="/" component={LandingPage} />
          <Route component={() => <Redirect to="/sign-in" />} />
        </Switch>
      </Show>
    </>
  );
}

function ClerkProviderWrapper() {
  const [, setLocation] = useLocation();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: { title: "Welcome back", subtitle: "Sign in to your trading account" },
        },
        signUp: {
          start: { title: "Create your account", subtitle: "Start tracking your trading performance" },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <TooltipProvider>
          <Switch>
            <Route path="/sign-in/*?" component={SignInPage} />
            <Route path="/sign-up/*?" component={SignUpPage} />
            <Route component={AppRoutes} />
          </Switch>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <WouterRouter base={basePath}>
          <ClerkProviderWrapper />
        </WouterRouter>
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
