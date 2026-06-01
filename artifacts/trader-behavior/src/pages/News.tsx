import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { ExternalLink, Newspaper, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import TimeRangePicker, { useTimeRange } from "@/components/TimeRangePicker";

interface Article {
  id: string;
  title: string;
  body: string;
  url: string;
  imageUrl: string;
  source: string;
  publishedAt: string;
  categories: string[];
  sentiment: "positive" | "negative" | "neutral";
  isRelevant: boolean;
  matchedAssets: string[];
}

interface NewsData {
  articles: Article[];
  activeAssets: string[];
  fetchedAt: string;
  error?: string;
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

const sentimentConfig = {
  positive: { icon: TrendingUp, color: "text-cyan-400 bg-cyan-500/10 border-cyan-500/20", label: "Bullish" },
  negative: { icon: TrendingDown, color: "text-rose-400 bg-rose-500/10 border-rose-500/20", label: "Bearish" },
  neutral: { icon: Minus, color: "text-muted-foreground bg-muted/50 border-border", label: "Neutral" },
};

export default function News() {
  const { t } = useI18n();
  const [timeRange, setTimeRange] = useTimeRange("7d");

  const { data, isLoading, isError } = useQuery<NewsData>({
    queryKey: ["news"],
    queryFn: async () => { const r = await fetch("/api/tba/news"); if (!r.ok) throw new Error("Failed to fetch news"); return r.json(); },
    refetchInterval: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("news.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("news.subtitle")}</p>
        </div>
        <div className="space-y-3">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("news.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("news.subtitle")}</p>
        </div>
        <div className="card p-8 flex items-center justify-center min-h-[300px]">
          <p className="text-destructive">Failed to load news. Please try again later.</p>
        </div>
      </div>
    );
  }

  const allArticles = data?.articles ?? [];
  const articles = useMemo(() =>
    allArticles.filter(a => {
      const pubDate = a.publishedAt.split("T")[0];
      return pubDate >= timeRange.from && pubDate <= timeRange.to;
    }),
    [allArticles, timeRange.from, timeRange.to]
  );
  const activeAssets = data?.activeAssets ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("news.title")}</h1>
          <p className="text-muted-foreground mt-1">{t("news.subtitle")}</p>
        </div>
        <TimeRangePicker
          value={timeRange}
          onChange={setTimeRange}
          presets={["7d", "30d", "3m"]}
          compact
        />
      </div>

      {activeAssets.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground">{t("news.tracking")}:</span>
          {activeAssets.slice(0, 10).map(a => (
            <Badge key={a} variant="outline" className="text-[10px] px-1.5 py-0">{a}</Badge>
          ))}
        </div>
      )}

      {articles.length === 0 ? (
        <div className="card p-8 flex items-center justify-center min-h-[400px]">
          <div className="text-center space-y-2">
            <Newspaper className="h-8 w-8 text-muted-foreground mx-auto" />
            <p className="text-muted-foreground">{t("news.noArticles")}</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {articles.map(article => {
            const sc = sentimentConfig[article.sentiment];
            const SentimentIcon = sc.icon;
            return (
              <a
                key={article.id}
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`card p-4 flex gap-4 hover:bg-muted/30 transition-colors group ${article.isRelevant ? "border-l-2 border-l-primary" : ""}`}
              >
                {article.imageUrl && (
                  <img
                    src={article.imageUrl}
                    alt=""
                    className="w-24 h-20 object-cover rounded-lg flex-shrink-0 bg-muted"
                    loading="lazy"
                    onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                  />
                )}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold leading-tight line-clamp-2 group-hover:text-primary transition-colors">
                      {article.title}
                    </h3>
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{article.body}</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border ${sc.color}`}>
                      <SentimentIcon className="h-2.5 w-2.5" />
                      {sc.label}
                    </span>
                    {article.isRelevant && article.matchedAssets.slice(0, 3).map(a => (
                      <Badge key={a} className="text-[9px] px-1.5 py-0 bg-primary/20 text-primary border-primary/30">{a}</Badge>
                    ))}
                    <span className="text-[10px] text-muted-foreground">{article.source}</span>
                    <span className="text-[10px] text-muted-foreground">·</span>
                    <span className="text-[10px] text-muted-foreground">{timeAgo(article.publishedAt)}</span>
                    {article.categories.slice(0, 2).map(cat => (
                      <Badge key={cat} variant="outline" className="text-[9px] px-1.5 py-0">{cat}</Badge>
                    ))}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
