import { useState, useEffect } from "react";
import { useParams, Link } from "wouter";
import { format, parseISO } from "date-fns";
import { ArrowLeft, Plus, X, BrainCircuit, BookOpen, Layers } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  useGetTbaDayDetail,
  useGetTbaJournal,
  useUpsertTbaJournal,
  useAddTbaTradeTag,
  useRemoveTbaTradeTag,
  getGetTbaJournalQueryKey,
  getGetTbaDayDetailQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";

const journalSchema = z.object({
  emotionalState: z.enum(["focused", "distracted", "confident", "anxious", "neutral"]).nullable().optional(),
  sleepQuality: z.enum(["good", "average", "poor"]).nullable().optional(),
  planFollowed: z.boolean().nullable().optional(),
  notes: z.string().nullable().optional(),
  marketContext: z.string().nullable().optional(),
});

const EMOTIONAL_STATE_KEYS = [
  { value: "focused",    color: "border-cyan-500/50 bg-cyan-500/10 text-cyan-400 hover:border-cyan-500" },
  { value: "confident",  color: "border-green-500/50 bg-green-500/10 text-green-400 hover:border-green-500" },
  { value: "neutral",    color: "border-border bg-muted/20 text-muted-foreground hover:border-foreground/30" },
  { value: "distracted", color: "border-amber-500/50 bg-amber-500/10 text-amber-400 hover:border-amber-500" },
  { value: "anxious",    color: "border-rose-500/50 bg-rose-500/10 text-rose-400 hover:border-rose-500" },
] as const;

const SLEEP_STATE_KEYS = [
  { value: "good",    color: "border-cyan-500/50 bg-cyan-500/10 text-cyan-400" },
  { value: "average", color: "border-amber-500/50 bg-amber-500/10 text-amber-400" },
  { value: "poor",    color: "border-rose-500/50 bg-rose-500/10 text-rose-400" },
] as const;

const PRESET_TAGS = [
  { tag: "FOMO",          color: "bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500/20" },
  { tag: "Revenge",       color: "bg-rose-500/10 text-rose-400 border-rose-500/30 hover:bg-rose-500/20" },
  { tag: "Oversizing",    color: "bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20" },
  { tag: "Hesitation",    color: "bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20" },
  { tag: "Overconfidence",color: "bg-amber-500/10 text-amber-400 border-amber-500/30 hover:bg-amber-500/20" },
  { tag: "News-driven",   color: "bg-blue-500/10 text-blue-400 border-blue-500/30 hover:bg-blue-500/20" },
  { tag: "Event-driven",  color: "bg-blue-500/10 text-blue-400 border-blue-500/30 hover:bg-blue-500/20" },
  { tag: "Stress",        color: "bg-purple-500/10 text-purple-400 border-purple-500/30 hover:bg-purple-500/20" },
  { tag: "Fatigue",       color: "bg-purple-500/10 text-purple-400 border-purple-500/30 hover:bg-purple-500/20" },
  { tag: "Patient",       color: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30 hover:bg-cyan-500/20" },
  { tag: "Systematic",    color: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30 hover:bg-cyan-500/20" },
  { tag: "Breakout",      color: "bg-muted/30 text-muted-foreground border-border hover:bg-muted/50" },
  { tag: "Mean-rev",      color: "bg-muted/30 text-muted-foreground border-border hover:bg-muted/50" },
] as const;

function behaviorScoreDisplay(score: number | null | undefined) {
  if (score == null) return null;
  const color = score >= 75 ? "text-cyan-400 border-cyan-500/40 bg-cyan-500/10"
    : score >= 55 ? "text-amber-400 border-amber-500/40 bg-amber-500/10"
    : "text-rose-400 border-rose-500/40 bg-rose-500/10";
  return { score, color };
}

export default function DayView() {
  const { date } = useParams<{ date: string }>();
  const { t } = useI18n();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [newTagVal, setNewTagVal] = useState<{ [key: number]: string }>({});
  const [tagTargetId, setTagTargetId] = useState<number | null>(null);

  const { data: dayDetail, isLoading: isLoadingDetail } = useGetTbaDayDetail(date!, {
    query: { enabled: !!date, queryKey: getGetTbaDayDetailQueryKey(date!) },
  });
  const { data: journal, isLoading: isLoadingJournal } = useGetTbaJournal(date!, {
    query: { enabled: !!date, queryKey: getGetTbaJournalQueryKey(date!) },
  });

  const upsertJournal = useUpsertTbaJournal();
  const addTag = useAddTbaTradeTag();
  const removeTag = useRemoveTbaTradeTag();

  const form = useForm<z.infer<typeof journalSchema>>({
    resolver: zodResolver(journalSchema),
    defaultValues: { emotionalState: null, sleepQuality: null, planFollowed: false, notes: "", marketContext: "" },
  });

  useEffect(() => {
    if (journal) {
      form.reset({
        emotionalState: journal.emotionalState || null,
        sleepQuality: journal.sleepQuality || null,
        planFollowed: journal.planFollowed || false,
        notes: journal.notes || "",
        marketContext: journal.marketContext || "",
      });
    }
  }, [journal, form]);

  const watchedState = form.watch("emotionalState");
  const watchedSleep = form.watch("sleepQuality");
  const watchedPlan = form.watch("planFollowed");

  const saveJournal = () => {
    const data = form.getValues();
    upsertJournal.mutate({ date: date!, data }, {
      onSuccess: () => {
        toast({ title: t("dayview.journalSaved") });
        queryClient.invalidateQueries({ queryKey: getGetTbaJournalQueryKey(date!) });
        queryClient.invalidateQueries({ queryKey: getGetTbaDayDetailQueryKey(date!) });
      },
      onError: () => toast({ title: t("settings.error"), description: t("dayview.journalError"), variant: "destructive" }),
    });
  };

  const handleAddTag = (tradeId: number, tagOverride?: string) => {
    const tag = tagOverride ?? newTagVal[tradeId];
    if (!tag?.trim()) return;
    const existingTags = dayDetail?.trades?.find(t => t.id === tradeId)?.tags ?? [];
    if (existingTags.includes(tag.trim())) return;
    addTag.mutate({ id: tradeId, data: { tag: tag.trim() } }, {
      onSuccess: () => {
        if (!tagOverride) setNewTagVal(prev => ({ ...prev, [tradeId]: "" }));
        queryClient.invalidateQueries({ queryKey: getGetTbaDayDetailQueryKey(date!) });
      },
      onError: () => toast({ title: t("settings.error"), description: t("dayview.tagError"), variant: "destructive" }),
    });
  };

  const handleRemoveTag = (tradeId: number, tag: string) => {
    removeTag.mutate({ id: tradeId, tag }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetTbaDayDetailQueryKey(date!) }),
    });
  };

  if (!date) return null;

  const displayDate = format(parseISO(date), "EEEE, MMMM d, yyyy");
  const summary = dayDetail?.summary;
  const scoreDisplay = behaviorScoreDisplay(summary?.behaviorScore);

  const badTags = new Set(["fomo", "revenge", "oversizing", "overconfidence", "stress", "fatigue"]);
  const detectedMistakes = dayDetail?.trades?.flatMap(tr =>
    (tr.tags ?? []).filter(tag => badTags.has(tag.toLowerCase())).map(tag => ({ tradeId: tr.id, symbol: tr.symbol, tag }))
  ) ?? [];

  return (
    <div className="space-y-8 pb-20 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/"><Button variant="outline" size="icon"><ArrowLeft className="h-4 w-4" /></Button></Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight">{displayDate}</h1>
            {summary && (
              <p className="text-sm text-muted-foreground">{summary.tradeCount} trades · {summary.winCount}W {summary.lossCount}L</p>
            )}
          </div>
        </div>
        {scoreDisplay && (
          <div className={`px-4 py-2 rounded-xl border text-2xl font-bold ${scoreDisplay.color}`}>
            {scoreDisplay.score}<span className="text-sm font-normal ml-1 opacity-70">/ 100</span>
          </div>
        )}
      </div>

      {/* 1. AI COACHING REVIEW */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BrainCircuit className="h-4 w-4 text-primary" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-primary">{t("dayview.aiReview")}</h2>
        </div>
        {isLoadingDetail ? (
          <Skeleton className="h-32 w-full" />
        ) : dayDetail?.aiReview ? (
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-6 space-y-3">
            <p className="text-sm leading-loose text-foreground/90">{dayDetail.aiReview}</p>
            {detectedMistakes.length > 0 && (
              <div className="pt-3 border-t border-border/50 space-y-2">
                <p className="text-xs font-semibold text-rose-400 uppercase tracking-wide">{t("dayview.mistakesDetected")}</p>
                <div className="flex flex-wrap gap-2">
                  {detectedMistakes.map((m, i) => (
                    <span key={i} className="text-xs px-2 py-1 rounded-lg border bg-rose-500/10 border-rose-500/30 text-rose-400">
                      {m.symbol} · {m.tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <p className="text-xs text-muted-foreground italic">{t("dayview.disclaimer")}</p>
          </div>
        ) : (
          <div className="bg-muted/10 border border-border rounded-xl p-6 text-center space-y-2">
            <p className="text-sm text-muted-foreground">
              {summary && summary.tradeCount > 0
                ? t("dayview.tagPrompt")
                : t("dayview.noTradesAdd")}
            </p>
          </div>
        )}
      </section>

      {/* 2. JOURNAL */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t("dayview.journal")}</h2>
        </div>
        {isLoadingJournal ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <div className="bg-card border border-border rounded-xl p-6 space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("dayview.moodLabel")}</label>
              <div className="flex flex-wrap gap-2">
                {EMOTIONAL_STATE_KEYS.map(state => (
                  <button key={state.value} type="button"
                    onClick={() => form.setValue("emotionalState", watchedState === state.value ? null : state.value)}
                    className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-all ${state.color} ${watchedState === state.value ? "ring-1 ring-current" : "opacity-60 hover:opacity-100"}`}
                  >{t(`dayview.${state.value}`)}</button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("dayview.sleepLabel")}</label>
              <div className="flex gap-2">
                {SLEEP_STATE_KEYS.map(state => (
                  <button key={state.value} type="button"
                    onClick={() => form.setValue("sleepQuality", watchedSleep === state.value ? null : state.value)}
                    className={`px-3 py-1.5 rounded-lg border text-sm font-medium transition-all ${state.color} ${watchedSleep === state.value ? "ring-1 ring-current" : "opacity-60 hover:opacity-100"}`}
                  >{t(`dayview.${state.value}`)}</button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("dayview.planLabel")}</label>
              <button type="button" onClick={() => form.setValue("planFollowed", !watchedPlan)}
                className={`px-4 py-1.5 rounded-lg border text-sm font-semibold transition-all ${watchedPlan ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-400 ring-1 ring-cyan-500/40" : "border-border bg-muted/10 text-muted-foreground hover:border-foreground/20"}`}
              >{watchedPlan ? t("dayview.yes") : t("dayview.no")}</button>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("dayview.marketLabel")}</label>
              <Input {...form.register("marketContext")} placeholder={t("dayview.marketPlaceholder")} className="bg-background/50" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("dayview.notesLabel")}</label>
              <Textarea {...form.register("notes")} placeholder={t("dayview.notesPlaceholder")} className="min-h-[100px] bg-background/50 resize-none leading-relaxed" />
            </div>
            <Button onClick={saveJournal} disabled={upsertJournal.isPending} className="w-full">
              {upsertJournal.isPending ? t("dayview.saving") : t("dayview.saveJournal")}
            </Button>
          </div>
        )}
      </section>

      {/* 3. TRADE EVIDENCE + TAGGING */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{t("dayview.tradeEvidence")}</h2>
          <span className="text-xs text-muted-foreground ml-auto">{t("dayview.tagHint")}</span>
        </div>

        {isLoadingDetail ? (
          <Skeleton className="h-40 w-full" />
        ) : dayDetail?.trades && dayDetail.trades.length > 0 ? (
          <div className="space-y-3">
            {dayDetail.trades.map(trade => (
              <div key={trade.id} className="bg-card border border-border rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-sm">{trade.symbol}</p>
                    <Badge variant={trade.direction.includes("long") || trade.direction === "buy" ? "default" : "destructive"} className="uppercase text-[9px] px-1.5">
                      {trade.direction.replace("_", " ")}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <p>{t("dayview.entry")} {trade.entryPrice}</p>
                    {trade.exitPrice && <p>{t("dayview.exit")} {trade.exitPrice}</p>}
                  </div>
                  {trade.realizedPnl != null && (
                    <p className={`text-sm font-bold ml-auto ${trade.realizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {trade.realizedPnl >= 0 ? "+" : ""}${trade.realizedPnl.toFixed(2)}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  {tagTargetId === trade.id && (
                    <div className="flex flex-wrap gap-1.5 p-2 rounded-lg bg-muted/10 border border-border/50">
                      {PRESET_TAGS.filter(p => !(trade.tags ?? []).includes(p.tag)).map(preset => (
                        <button
                          key={preset.tag}
                          type="button"
                          onClick={() => { handleAddTag(trade.id, preset.tag); }}
                          className={`text-[11px] px-2 py-1 rounded-lg border font-medium transition-all ${preset.color}`}
                        >
                          + {preset.tag}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(trade.tags ?? []).map(tag => (
                      <span key={tag} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-secondary text-secondary-foreground border border-border">
                        {tag}
                        <button type="button" onClick={() => handleRemoveTag(trade.id, tag)} className="text-muted-foreground hover:text-foreground transition-colors">
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => setTagTargetId(tagTargetId === trade.id ? null : trade.id)}
                      className={`text-xs px-2 py-1 rounded-lg border transition-all ${tagTargetId === trade.id ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"}`}
                    >
                      {tagTargetId === trade.id ? t("dayview.done") : t("dayview.addTag")}
                    </button>
                    {tagTargetId === trade.id && (
                      <div className="flex items-center gap-1">
                        <Input
                          placeholder={t("dayview.customTag")}
                          className="h-7 text-xs px-2 w-28 bg-background/50"
                          value={newTagVal[trade.id] || ""}
                          onChange={e => setNewTagVal(prev => ({ ...prev, [trade.id]: e.target.value }))}
                          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleAddTag(trade.id); } }}
                        />
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleAddTag(trade.id)}>
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-muted/10 border border-border rounded-xl p-8 text-center">
            <p className="text-sm text-muted-foreground">{t("dayview.noTrades")}</p>
          </div>
        )}
      </section>
    </div>
  );
}
