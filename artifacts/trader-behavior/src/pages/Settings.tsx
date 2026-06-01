import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useGetSettings, useUpdateSettings } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";

const settingsSchema = z.object({
  language: z.enum(["en", "es", "ar", "zh", "ru"]),
  theme: z.enum(["light", "dark", "high-contrast"]),
  currency: z.string().min(2).max(5),
  privacyMode: z.boolean(),
  alertUnrealizedPnlThreshold: z.coerce.number().optional().nullable(),
});

export default function Settings() {
  const { t, setLang } = useI18n();
  const { toast } = useToast();
  const { data: settings, isLoading } = useGetSettings();
  const updateSettings = useUpdateSettings();

  const form = useForm<z.infer<typeof settingsSchema>>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      language: "en",
      theme: "dark",
      currency: "USD",
      privacyMode: false,
      alertUnrealizedPnlThreshold: null,
    }
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        language: settings.language as any,
        theme: settings.theme,
        currency: settings.currency,
        privacyMode: settings.privacyMode,
        alertUnrealizedPnlThreshold: settings.alertUnrealizedPnlThreshold,
      });
    }
  }, [settings, form]);

  const onSubmit = (data: z.infer<typeof settingsSchema>) => {
    updateSettings.mutate(
      { data: { ...data, language: data.language as "en" | "es" | "ar" } },
      {
        onSuccess: () => {
          toast({ title: t("settings.saved"), description: t("settings.savedDesc") });
          setLang(data.language as any);
          if (data.theme !== "high-contrast") {
            const root = window.document.documentElement;
            root.classList.remove("light", "dark");
            root.classList.add(data.theme);
            localStorage.setItem("theme", data.theme);
          }
        },
        onError: () => {
          toast({ title: t("settings.error"), description: t("settings.errorDesc"), variant: "destructive" });
        }
      }
    );
  };

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t("settings.title")}</h1>
        <p className="text-muted-foreground">{t("settings.subtitle")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.general")}</CardTitle>
          <CardDescription>{t("settings.generalDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

              <FormField
                control={form.control}
                name="theme"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("settings.theme")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="light">{t("settings.themeLight")}</SelectItem>
                        <SelectItem value="dark">{t("settings.themeDark")}</SelectItem>
                        <SelectItem value="high-contrast">{t("settings.themeHigh")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="language"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("settings.language")}</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="en">{t("lang.en")}</SelectItem>
                          <SelectItem value="es">{t("lang.es")}</SelectItem>
                          <SelectItem value="ar">{t("lang.ar")}</SelectItem>
                          <SelectItem value="zh">{t("lang.zh")}</SelectItem>
                          <SelectItem value="ru">{t("lang.ru")}</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="currency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("settings.currency")}</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="alertUnrealizedPnlThreshold"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("settings.pnlAlert")}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        placeholder="-500"
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>{t("settings.pnlAlertDesc")}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="privacyMode"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                    <div className="space-y-0.5">
                      <FormLabel className="text-base">{t("settings.privacyMode")}</FormLabel>
                      <FormDescription>{t("settings.privacyDesc")}</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <Button type="submit" disabled={updateSettings.isPending}>
                {updateSettings.isPending ? t("settings.saving") : t("settings.save")}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
