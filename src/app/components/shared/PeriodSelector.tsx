import { ChevronLeft, ChevronRight, CalendarRange } from "lucide-react";
import {
  buildPeriod,
  shiftPeriod,
  today,
  PERIOD_KINDS,
  type AccountingPeriod,
  type PeriodKind,
} from "../../utils/accountingPeriod";

/**
 * Week / month / quarter / year / financial-year / custom range picker with
 * prev-next stepping, shared by every accounting screen so they all agree on
 * what "this quarter" means.
 */
export function PeriodSelector({
  period,
  onChange,
  className = "",
}: {
  period: AccountingPeriod;
  onChange: (p: AccountingPeriod) => void;
  className?: string;
}) {
  const steppable = period.kind !== "custom" && period.kind !== "all";

  const setKind = (kind: PeriodKind) => {
    if (kind === "custom") {
      // Seed the custom range with whatever is on screen, so switching to it
      // doesn't blank the report.
      const start = period.start || today();
      const end = period.end || today();
      onChange(buildPeriod("custom", start, start, end));
      return;
    }
    onChange(buildPeriod(kind, period.anchor || today()));
  };

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 text-text-muted shrink-0">
          <CalendarRange className="w-4 h-4" />
          <span className="text-[13px] font-medium">Period</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PERIOD_KINDS.map((k) => (
            <button
              key={k.value}
              onClick={() => setKind(k.value)}
              className={`px-3 py-1.5 rounded-lg text-[13px] whitespace-nowrap transition-colors cursor-pointer ${
                period.kind === k.value
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-text-secondary hover:bg-border"
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {steppable && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => onChange(shiftPeriod(period, -1))}
              className="w-8 h-8 rounded-lg flex items-center justify-center border border-border hover:bg-muted text-text-secondary transition-colors cursor-pointer"
              title="Previous period"
              aria-label="Previous period"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => onChange(shiftPeriod(period, 1))}
              className="w-8 h-8 rounded-lg flex items-center justify-center border border-border hover:bg-muted text-text-secondary transition-colors cursor-pointer"
              title="Next period"
              aria-label="Next period"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {period.kind === "custom" ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <label className="text-[12px] text-text-muted block">From</label>
              <input
                type="date"
                value={period.start}
                max={period.end || undefined}
                onChange={(e) => onChange(buildPeriod("custom", e.target.value, e.target.value, period.end))}
                className="px-3 py-1.5 rounded-lg border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] text-text-muted block">To</label>
              <input
                type="date"
                value={period.end}
                min={period.start || undefined}
                onChange={(e) => onChange(buildPeriod("custom", period.start, period.start, e.target.value))}
                className="px-3 py-1.5 rounded-lg border border-border bg-card text-text-primary text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              />
            </div>
          </div>
        ) : (
          <span className="text-[14px] text-text-primary font-medium">{period.label}</span>
        )}

        {steppable && (
          <button
            onClick={() => onChange(buildPeriod(period.kind, today()))}
            className="text-[12px] text-primary hover:underline cursor-pointer"
          >
            Today
          </button>
        )}
      </div>
    </div>
  );
}
