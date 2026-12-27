// "You earned this week" on a tech's Money. My week's read and words, without a page of its own.
// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes (3)
import { isRefused, type OwnWeek } from "@jovi/shared";
import { t } from "../../i18n";
import { exact, type Read, staleLine } from "./own-pay";

export interface WeekEarned {
  /** Null while the week loads. */
  amount: string | null;
  line: string;
}

/** Null: no card. A week that can't be read says nothing here, as the balance under it says why. */
export function weekEarned({ data, errorCode, isPending }: Read<OwnWeek>): WeekEarned | null {
  if (isRefused(data)) return null;
  if (!data) return isPending ? { amount: null, line: t("myMonth.loading") } : null;
  const { earningsCents, jobsDone } = data;
  const jobs = jobsDone === 0 ? t("myWeek.noJobsYet") : t("myMonth.jobs", { count: jobsDone });
  return {
    amount: exact(earningsCents),
    // Kept from an earlier read: it may be old.
    line: staleLine(errorCode) ?? jobs,
  };
}
