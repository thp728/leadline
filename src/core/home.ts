// The home view's read model (ADR-0004): what's due today. Pure, with today as
// an argument, so the CLI's bare `leadline` and M2's server (ADR-0009) return
// the same document.
import { daysBetween } from "./dates.ts";
import { openOpportunityOf, type Pursued } from "./opportunity.ts";

/**
 * One thing due: an open Opportunity's Next action dated today or earlier, or a
 * parked Opportunity whose return date has arrived, as "parked until <date>".
 */
export interface DueItem {
  readonly slug: string;
  readonly action: string;
  readonly date: string;
  /** 0 when due today. */
  readonly daysOverdue: number;
}

export interface HomeView {
  /** Oldest first. */
  readonly due: readonly DueItem[];
}

/** What's due on `today`, `YYYY-MM-DD`, across `companies`. Closed Opportunities are skipped. */
export function homeView(
  companies: readonly Pursued[],
  today: string,
): HomeView {
  const due: DueItem[] = [];
  for (const { slug, opportunities } of companies) {
    const open = openOpportunityOf({ slug, opportunities });
    if (!open) continue;
    const add = (action: string, date: string) => {
      const daysOverdue = daysBetween(date, today);
      if (daysOverdue >= 0) due.push({ slug, action, date, daysOverdue });
    };
    if (open.parkedUntil)
      add(`parked until ${open.parkedUntil}`, open.parkedUntil);
    if (open.nextAction) add(open.nextAction.action, open.nextAction.date);
  }
  due.sort(
    (a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug),
  );
  return { due };
}
