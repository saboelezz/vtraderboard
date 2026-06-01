import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { FileUp, CheckCircle2, AlertCircle, Link2, Loader2, Key } from "lucide-react";
import { useImportTrades, ImportTradesRequestExchange, ImportTradesRequestInstrumentType } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Tab = "csv" | "api";

type ApiResult = { imported: number; failed: number; errors: string[] };

const apiConnectSchema = z.object({
  exchange:       z.enum(["binance", "bybit", "okx"]),
  instrumentType: z.enum(["spot", "futures", "inverse"]),
  apiKey:         z.string().min(8, "API key is required"),
  apiSecret:      z.string().min(8, "API secret is required"),
  passphrase:     z.string().optional(),
  startDate:      z.string().optional(),
  endDate:        z.string().optional(),
  symbols:        z.string().optional(),
});

function CsvImportTab() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [result, setResult] = useState<ApiResult | null>(null);
  const importMutation = useImportTrades();

  const importSchema = z.object({
    exchange:       z.nativeEnum(ImportTradesRequestExchange),
    instrumentType: z.nativeEnum(ImportTradesRequestInstrumentType),
    csvData:        z.string().min(10, t("import.csvTooShort")),
  });

  const form = useForm<z.infer<typeof importSchema>>({
    resolver: zodResolver(importSchema),
    defaultValues: { exchange: "binance", instrumentType: "spot", csvData: "" },
  });

  const onSubmit = (data: z.infer<typeof importSchema>) => {
    setResult(null);
    importMutation.mutate(
      { data },
      {
        onSuccess: (res) => {
          setResult(res);
          toast({ title: t("import.complete"), description: `${res.imported} ${t("import.imported")}.` });
          if (res.failed === 0 && res.imported > 0) form.reset({ csvData: "" });
        },
        onError: () => {
          toast({ title: t("import.importFailed"), description: t("import.importFailedDesc"), variant: "destructive" });
        },
      },
    );
  };

  const csvValue = form.watch("csvData");
  const previewLines = csvValue ? csvValue.split("\n").slice(0, 3).join("\n") : "";

  return (
    <div className="grid md:grid-cols-3 gap-6">
      <div className="md:col-span-2 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("import.pasteTitle")}</CardTitle>
            <CardDescription>{t("import.pasteDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="exchange"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("import.exchange")}</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="binance">Binance</SelectItem>
                            <SelectItem value="bybit">Bybit</SelectItem>
                            <SelectItem value="okx">OKX</SelectItem>
                            <SelectItem value="manual">Manual Format</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="instrumentType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("import.instrumentType")}</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="spot">{t("import.spot")}</SelectItem>
                            <SelectItem value="futures">{t("import.futures")}</SelectItem>
                            <SelectItem value="options">{t("import.options")}</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="csvData"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("import.csvContent")}</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="timestamp,symbol,side,price,amount,fee..."
                          className="font-mono text-xs min-h-[200px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {previewLines && (
                  <div className="p-3 bg-muted/30 rounded border border-border">
                    <p className="text-xs font-semibold mb-1 text-muted-foreground">{t("import.preview")}</p>
                    <pre className="text-[10px] overflow-x-auto whitespace-pre-wrap">{previewLines}</pre>
                  </div>
                )}
                <Button type="submit" className="w-full gap-2" disabled={importMutation.isPending}>
                  <FileUp className="h-4 w-4" />
                  {importMutation.isPending ? t("import.processing") : t("import.importBtn")}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
        {result && (
          <Alert variant={result.failed > 0 ? "destructive" : "default"} className={result.failed === 0 ? "border-green-500 text-green-600 bg-green-500/10" : ""}>
            {result.failed === 0 ? <CheckCircle2 className="h-4 w-4 stroke-current" /> : <AlertCircle className="h-4 w-4" />}
            <AlertTitle>{result.failed === 0 ? t("import.success") : t("import.withErrors")}</AlertTitle>
            <AlertDescription className="mt-2 text-foreground">
              <p><strong>{result.imported}</strong> {t("import.imported")}.</p>
              {result.failed > 0 && <p><strong>{result.failed}</strong> {t("import.failed")}.</p>}
              {result.errors.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs space-y-1">
                  {result.errors.map((err, i) => <li key={i}>{err}</li>)}
                </ul>
              )}
            </AlertDescription>
          </Alert>
        )}
      </div>
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-lg">{t("import.instrTitle")}</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-4 text-muted-foreground">
            <p>{t("import.instrText")}</p>
            <div className="space-y-2">
              <p className="font-medium text-foreground">{t("import.instrCols")}</p>
              <ul className="list-disc pl-5 space-y-1">
                <li><code>timestamp</code> (ISO or YYYY-MM-DD HH:mm:ss)</li>
                <li><code>symbol</code> (e.g. BTCUSDT)</li>
                <li><code>direction</code> (buy/sell or open_long, close_long...)</li>
                <li><code>positionSize</code> (amount)</li>
                <li><code>entryPrice</code></li>
                <li><code>exitPrice</code> (optional)</li>
                <li><code>fees</code></li>
                <li><code>realizedPnl</code> (optional)</li>
              </ul>
            </div>
            <div className="bg-primary/10 border border-primary/20 p-3 rounded text-foreground text-xs leading-relaxed">
              {t("import.instrAuto")}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ApiConnectTab() {
  const { toast } = useToast();
  const [result, setResult] = useState<ApiResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<z.infer<typeof apiConnectSchema>>({
    resolver: zodResolver(apiConnectSchema),
    defaultValues: {
      exchange:       "binance",
      instrumentType: "spot",
      apiKey:         "",
      apiSecret:      "",
      passphrase:     "",
      startDate:      "",
      endDate:        "",
      symbols:        "",
    },
  });

  const exchange = form.watch("exchange");

  const onSubmit = async (data: z.infer<typeof apiConnectSchema>) => {
    setResult(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/tba/import/exchange-api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Import failed");
      setResult(json);
      toast({ title: "Import complete", description: `${json.imported} trades imported.` });
    } catch (err: any) {
      toast({ title: "Import failed", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid md:grid-cols-3 gap-6">
      <div className="md:col-span-2 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="h-4 w-4 text-primary" />
              Exchange API Connect
            </CardTitle>
            <CardDescription>
              Connect directly to your exchange using read-only API keys. Your keys are never stored.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="exchange"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Exchange</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="binance">Binance</SelectItem>
                            <SelectItem value="bybit">Bybit</SelectItem>
                            <SelectItem value="okx">OKX</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="instrumentType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Market Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                          <SelectContent>
                            <SelectItem value="spot">Spot</SelectItem>
                            <SelectItem value="futures">Futures (Linear)</SelectItem>
                            <SelectItem value="inverse">Futures (Inverse)</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="apiKey"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>API Key</FormLabel>
                      <FormControl>
                        <Input placeholder="Your read-only API key" type="password" autoComplete="off" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="apiSecret"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>API Secret</FormLabel>
                      <FormControl>
                        <Input placeholder="Your API secret" type="password" autoComplete="off" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {exchange === "okx" && (
                  <FormField
                    control={form.control}
                    name="passphrase"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Passphrase <span className="text-muted-foreground text-xs">(OKX only)</span></FormLabel>
                        <FormControl>
                          <Input placeholder="Your API passphrase" type="password" autoComplete="off" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="startDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>From Date <span className="text-muted-foreground text-xs">(optional)</span></FormLabel>
                        <FormControl><Input type="date" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="endDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>To Date <span className="text-muted-foreground text-xs">(optional)</span></FormLabel>
                        <FormControl><Input type="date" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="symbols"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Symbols <span className="text-muted-foreground text-xs">(optional, comma-separated — e.g. BTCUSDT,ETHUSDT)</span>
                      </FormLabel>
                      <FormControl>
                        <Input placeholder="Leave blank to fetch all available symbols" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button type="submit" className="w-full gap-2" disabled={isLoading}>
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                  {isLoading ? "Importing from exchange..." : "Import Trades via API"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        {result && (
          <Alert variant={result.failed > 0 ? "destructive" : "default"} className={result.failed === 0 ? "border-green-500 text-green-600 bg-green-500/10" : ""}>
            {result.failed === 0 ? <CheckCircle2 className="h-4 w-4 stroke-current" /> : <AlertCircle className="h-4 w-4" />}
            <AlertTitle>{result.failed === 0 ? "Import successful" : "Imported with errors"}</AlertTitle>
            <AlertDescription className="mt-2 text-foreground">
              <p><strong>{result.imported}</strong> trades imported.</p>
              {result.failed > 0 && <p><strong>{result.failed}</strong> failed.</p>}
              {result.errors.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-xs space-y-1 max-h-32 overflow-y-auto">
                  {result.errors.slice(0, 10).map((err, i) => <li key={i}>{err}</li>)}
                  {result.errors.length > 10 && <li>...and {result.errors.length - 10} more</li>}
                </ul>
              )}
            </AlertDescription>
          </Alert>
        )}
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-lg">Security Notice</CardTitle></CardHeader>
          <CardContent className="text-sm space-y-4 text-muted-foreground">
            <div className="bg-amber-500/10 border border-amber-500/30 p-3 rounded text-amber-600 dark:text-amber-400 text-xs space-y-2">
              <p className="font-semibold">Use read-only API keys only</p>
              <p>Create API keys with read-only permissions (no trading, no withdrawals). Your keys are used for this request only and are never stored on our servers.</p>
            </div>
            <div className="space-y-3">
              <div>
                <p className="font-medium text-foreground text-xs uppercase tracking-wider mb-1">Binance</p>
                <p className="text-xs">API Management → Create API → Enable "Read Info" only. Disable "Enable Spot & Margin Trading" and "Enable Withdrawals".</p>
              </div>
              <div>
                <p className="font-medium text-foreground text-xs uppercase tracking-wider mb-1">Bybit</p>
                <p className="text-xs">Account → API → Create New Key → Read-Only permission only.</p>
              </div>
              <div>
                <p className="font-medium text-foreground text-xs uppercase tracking-wider mb-1">OKX</p>
                <p className="text-xs">Profile → API → Create → Read permission only. Copy the passphrase you set.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function Import() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("csv");

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t("import.title")}</h1>
        <p className="text-muted-foreground">{t("import.subtitle")}</p>
      </div>

      {/* Tab switcher */}
      <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-1 self-start w-fit">
        {([
          { key: "csv" as Tab, label: "CSV Import",   icon: FileUp },
          { key: "api" as Tab, label: "API Connect",  icon: Link2  },
        ]).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors",
              tab === key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === "csv" ? <CsvImportTab /> : <ApiConnectTab />}
    </div>
  );
}
