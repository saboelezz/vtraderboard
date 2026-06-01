import { useState, useMemo } from "react";
import { format, subDays, subMonths, subYears, startOfYear } from "date-fns";
import { CalendarIcon, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { DateRange } from "react-day-picker";

export type PresetKey = "7d" | "30d" | "3m" | "6m" | "1y" | "ytd" | "all";

export interface TimeRange {
  from: string;
  to: string;
  preset: PresetKey | "custom";
}

interface TimeRangePickerProps {
  value: TimeRange;
  onChange: (range: TimeRange) => void;
  presets?: PresetKey[];
  className?: string;
  compact?: boolean;
}

function computePresetRange(key: PresetKey): { from: string; to: string } {
  const now = new Date();
  const to = format(now, "yyyy-MM-dd");
  switch (key) {
    case "7d": return { from: format(subDays(now, 7), "yyyy-MM-dd"), to };
    case "30d": return { from: format(subDays(now, 30), "yyyy-MM-dd"), to };
    case "3m": return { from: format(subMonths(now, 3), "yyyy-MM-dd"), to };
    case "6m": return { from: format(subMonths(now, 6), "yyyy-MM-dd"), to };
    case "1y": return { from: format(subYears(now, 1), "yyyy-MM-dd"), to };
    case "ytd": return { from: format(startOfYear(now), "yyyy-MM-dd"), to };
    case "all": return { from: "2000-01-01", to };
  }
}

const DEFAULT_PRESETS: PresetKey[] = ["7d", "30d", "3m", "6m", "1y", "ytd", "all"];

export function useTimeRange(initialPreset: PresetKey = "30d"): [TimeRange, (r: TimeRange) => void] {
  const initial = computePresetRange(initialPreset);
  const [range, setRange] = useState<TimeRange>({ ...initial, preset: initialPreset });
  return [range, setRange];
}

export function buildRangeQuery(range: TimeRange): string {
  return `from=${range.from}&to=${range.to}`;
}

export default function TimeRangePicker({
  value,
  onChange,
  presets = DEFAULT_PRESETS,
  className,
  compact = false,
}: TimeRangePickerProps) {
  const { t } = useI18n();
  const [calendarOpen, setCalendarOpen] = useState(false);

  const presetLabels: Record<PresetKey, string> = useMemo(() => ({
    "7d": t("timeRange.7d"),
    "30d": t("timeRange.30d"),
    "3m": t("timeRange.3m"),
    "6m": t("timeRange.6m"),
    "1y": t("timeRange.1y"),
    "ytd": t("timeRange.ytd"),
    "all": t("timeRange.all"),
  }), [t]);

  const handlePreset = (key: PresetKey) => {
    const range = computePresetRange(key);
    onChange({ ...range, preset: key });
  };

  const handleCalendarSelect = (dateRange: DateRange | undefined) => {
    if (dateRange?.from) {
      const from = format(dateRange.from, "yyyy-MM-dd");
      const to = dateRange.to ? format(dateRange.to, "yyyy-MM-dd") : from;
      onChange({ from, to, preset: "custom" });
      if (dateRange.to) setCalendarOpen(false);
    }
  };

  const calendarValue: DateRange | undefined = useMemo(() => {
    if (!value.from) return undefined;
    return {
      from: new Date(value.from + "T12:00:00"),
      to: value.to ? new Date(value.to + "T12:00:00") : undefined,
    };
  }, [value.from, value.to]);

  const displayLabel = value.preset !== "custom"
    ? presetLabels[value.preset as PresetKey]
    : `${value.from} – ${value.to}`;

  if (compact) {
    return (
      <div className={cn("flex items-center gap-1", className)}>
        <div className="flex items-center gap-0.5 bg-muted/50 rounded-lg p-0.5">
          {presets.map(key => (
            <button
              key={key}
              onClick={() => handlePreset(key)}
              className={cn(
                "px-2 py-1 rounded-md text-xs font-medium transition-colors",
                value.preset === key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {presetLabels[key]}
            </button>
          ))}
        </div>
        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <PopoverTrigger asChild>
            <button
              className={cn(
                "p-1.5 rounded-md transition-colors",
                value.preset === "custom"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
              )}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="end">
            <Calendar
              mode="range"
              selected={calendarValue}
              onSelect={handleCalendarSelect}
              numberOfMonths={2}
              disabled={{ after: new Date() }}
            />
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-1.5 flex-wrap", className)}>
      <div className="flex items-center gap-0.5 bg-muted/50 rounded-lg p-0.5">
        {presets.map(key => (
          <button
            key={key}
            onClick={() => handlePreset(key)}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
              value.preset === key
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {presetLabels[key]}
          </button>
        ))}
      </div>
      <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
        <PopoverTrigger asChild>
          <Button
            variant={value.preset === "custom" ? "default" : "outline"}
            size="sm"
            className={cn("gap-1.5 text-xs h-8", value.preset === "custom" && "font-semibold")}
          >
            <CalendarIcon className="h-3.5 w-3.5" />
            {value.preset === "custom" ? displayLabel : t("timeRange.custom")}
            <ChevronDown className="h-3 w-3 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="range"
            selected={calendarValue}
            onSelect={handleCalendarSelect}
            numberOfMonths={2}
            disabled={{ after: new Date() }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
