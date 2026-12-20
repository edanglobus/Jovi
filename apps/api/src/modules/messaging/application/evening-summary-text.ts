// The words of the evening summary push, shown on a locked phone (B294, Edan on #449).
// Spec: agent-os/specs/2026-12-20-1800-evening-summary
import { type Cents, formatMoney } from "@jovi/shared";
import type { DaySummary } from "./ports";

const money = (cents: Cents) => formatMoney(cents, "en-US", "USD", { trimZeroCents: true });

/** "5 jobs done · $1,240 in: cash $800, card $440 · 3 open · 1 stuck". */
export function eveningSummaryText(
  businessName: string,
  summary: DaySummary,
): { title: string; body: string } {
  const done =
    summary.jobsDone === 0
      ? "No jobs done"
      : `${summary.jobsDone} ${summary.jobsDone === 1 ? "job" : "jobs"} done`;
  const total = summary.moneyIn.reduce((sum, line) => sum + line.cents, 0) as Cents;
  const parts = [
    done,
    summary.moneyIn.length > 0
      ? `${money(total)} in: ${summary.moneyIn.map((line) => `${line.method} ${money(line.cents)}`).join(", ")}`
      : null,
    `${summary.open} open`,
    summary.stuck > 0 ? `${summary.stuck} stuck` : null,
  ];
  return { title: `${businessName} today`, body: parts.filter((part) => part).join(" · ") };
}
