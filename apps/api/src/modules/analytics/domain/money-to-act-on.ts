// Money to act on (B463): puts unpaid days in ages, adds up, and picks the titles.
// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on
import {
  estimateResults,
  type MoneyToActOn,
  UNPAID_MONTH_DAYS,
  UNPAID_NEW_DAYS,
  unpaidAges,
} from "@jovi/shared";
import { total } from "./numbers";

type Unpaid = MoneyToActOn["unpaid"];
type Estimates = MoneyToActOn["estimates"];
type UnpaidAge = Unpaid["ages"][number]["age"];

/** The unpaid invoices sent this many business days ago. */
export interface UnpaidDay {
  days: number;
  invoices: number;
  totalCents: number;
}
/** One of the last sent estimates. */
export interface SentEstimate {
  result: Estimates["results"][number]["result"];
  totalCents: number;
}

function ageOf(days: number): UnpaidAge {
  if (days <= UNPAID_NEW_DAYS) return "week";
  return days <= UNPAID_MONTH_DAYS ? "month" : "older";
}

function unpaidOf(unpaidDays: readonly UnpaidDay[]): Unpaid {
  const sums = (days: readonly UnpaidDay[]) => ({
    invoices: total(days, (day) => day.invoices),
    totalCents: total(days, (day) => day.totalCents),
  });
  const all = sums(unpaidDays);
  const inAge = (age: UnpaidAge) => sums(unpaidDays.filter((day) => ageOf(day.days) === age));
  return {
    title:
      all.invoices === 0
        ? { kind: "nothing_unpaid" }
        : {
            kind: "waiting",
            totalCents: all.totalCents,
            olderCents: inAge("older").totalCents,
          },
    ...all,
    ages: unpaidAges.map((age) => ({ age, ...inAge(age) })),
  };
}

function estimatesOf(estimates: readonly SentEstimate[]): Estimates {
  const withResult = (result: SentEstimate["result"]) =>
    estimates.filter((estimate) => estimate.result === result);
  return {
    title:
      estimates.length === 0
        ? { kind: "no_estimates" }
        : {
            kind: "became_jobs",
            becameJobs: withResult("became_job").length,
            counted: estimates.length,
          },
    results: estimateResults.map((result) => {
      const rows = withResult(result);
      return {
        result,
        estimates: rows.length,
        totalCents: total(rows, (estimate) => estimate.totalCents),
      };
    }),
  };
}

export const moneyToActOn = ({
  timeZone,
  unpaidDays,
  estimates,
}: {
  timeZone: string;
  unpaidDays: readonly UnpaidDay[];
  estimates: readonly SentEstimate[];
}): MoneyToActOn => ({
  timeZone,
  unpaid: unpaidOf(unpaidDays),
  estimates: estimatesOf(estimates),
});
