import { useGetTbaSourceHealth } from "@workspace/api-client-react";
import { format } from "date-fns";
import { CheckCircle2, AlertTriangle, XCircle, Activity, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";

export default function SourceHealth() {
  const { t } = useI18n();
  const { data, isLoading } = useGetTbaSourceHealth();

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t("sourceHealth.title")}</h1>
        <p className="text-muted-foreground">{t("sourceHealth.subtitle")}</p>
      </div>

      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : data ? (
        <div className={`p-4 rounded-lg border flex items-center gap-4 ${
          data.overallStatus === 'operational' ? 'bg-green-500/10 border-green-500/20 text-green-600 dark:text-green-400' :
          data.overallStatus === 'degraded' ? 'bg-yellow-500/10 border-yellow-500/20 text-yellow-600 dark:text-yellow-400' :
          'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400'
        }`}>
          {data.overallStatus === 'operational' ? <CheckCircle2 className="h-8 w-8" /> :
           data.overallStatus === 'degraded' ? <AlertTriangle className="h-8 w-8" /> :
           <XCircle className="h-8 w-8" />}
          <div>
            <h2 className="text-lg font-bold capitalize">{t("sourceHealth.systemIs")} {data.overallStatus}</h2>
            <p className="text-sm opacity-80">{t("sourceHealth.lastChecked")} {format(new Date(data.checkedAt), "PPpp")}</p>
          </div>
        </div>
      ) : null}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-40 w-full" />)
        ) : data?.sources?.map(source => (
          <Card key={source.name} className="flex flex-col">
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span>{source.name}</span>
                  {source.isPrimary && (
                    <Badge variant="outline" className="text-[10px] px-1 h-4">{t("sourceHealth.primary")}</Badge>
                  )}
                </div>
                <div className={`w-2.5 h-2.5 rounded-full ${
                  source.status === 'operational' ? 'bg-green-500' :
                  ['degraded', 'delayed', 'stale'].includes(source.status) ? 'bg-yellow-500' :
                  'bg-red-500'
                }`} />
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 flex-1 flex flex-col">
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground">{t("sourceHealth.status")}</span>
                <span className="font-medium capitalize">{source.status.replace('_', ' ')}</span>
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-border pt-4 mt-auto">
                <div>
                  <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                    <Activity className="h-3 w-3" /> {t("sourceHealth.latency")}
                  </p>
                  <p className="font-medium text-sm">{source.latencyMs ? `${source.latencyMs}ms` : '--'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {t("sourceHealth.delay")}
                  </p>
                  <p className="font-medium text-sm">{source.dataDelay || t("sourceHealth.realtime")}</p>
                </div>
              </div>

              {source.note && (
                <div className="text-xs bg-muted p-2 rounded text-muted-foreground mt-2">
                  {source.note}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
