import { useI18n } from "@/lib/i18n";

  export default function PnlBreakdown() {
    const { t } = useI18n();
    const labelKey = "nav.pnlBreakdown";
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold tracking-tight">{t(labelKey)}</h1>
        <div className="card p-8 flex items-center justify-center min-h-[400px]">
          <p className="text-muted-foreground">Coming Soon</p>
        </div>
      </div>
    );
  }
  