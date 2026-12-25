// What the Unpaid and Estimates cards of Insights say (B463), as of today. The API decides every number.
// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on
import { type BusinessActions, insightHead, insightSizes, type MoneyToActOn } from "@jovi/shared";
import type { BarListRow, ChartTone } from "@jovi/ui/web";
import { t } from "../../i18n";
import { viewAllBusiness } from "../ui";
import { showNumber } from "./insights";
import { money } from "./owner";

type Age = MoneyToActOn["unpaid"]["ages"][number]["age"];
type EstimateResult = MoneyToActOn["estimates"]["results"][number]["result"];

const AGE_TONES: Record<Age, ChartTone> = { week: "light", month: "solid", older: "late" };
const RESULT_TONES: Record<EstimateResult, ChartTone> = {
  became_job: "solid",
  waiting: "striped",
  declined: "gray",
};

/** Jobs must show this business, and without job.close it says nothing of invoices and estimates. */
export const canSeeMoneyJobs = (businesses: BusinessActions, businessId: string) =>
  viewAllBusiness(businesses) === businessId &&
  Boolean(businesses[businessId]?.includes("job.close"));

const countedRow = (row: {
  id: string;
  label: string;
  tone: ChartTone;
  count: number;
  cents: number;
}): BarListRow => ({
  id: row.id,
  label: row.label,
  tone: row.tone,
  line: showNumber("count", row.count),
  value: money(row.cents),
});

/** No bar and rows: nothing is unpaid. `earlier`: the page shows a month before this one. */
export function unpaidCard({ unpaid: { title, ages } }: MoneyToActOn, earlier: boolean) {
  const topic = t(earlier ? "insights.unpaidToday" : "insights.unpaid");
  if (title.kind === "nothing_unpaid") {
    return { head: insightHead(topic, t("insights.nothingUnpaid")) };
  }
  const amount = money(title.totalCents);
  const rows = ages.map(({ age, invoices, totalCents }) =>
    countedRow({
      id: age,
      label: t(`insights.unpaidAge.${age}`),
      tone: AGE_TONES[age],
      count: invoices,
      cents: totalCents,
    }),
  );
  const size = insightSizes([title.totalCents]);
  return {
    head: insightHead(
      topic,
      title.olderCents > 0
        ? t("insights.waitingLong", { amount, older: money(title.olderCents) })
        : t("insights.waiting", { amount }),
    ),
    parts: ages.map(({ age, totalCents }, index) => ({
      id: age,
      label: rows[index]?.label ?? "",
      value: money(totalCents),
      size: size(totalCents),
      tone: AGE_TONES[age],
    })),
    rows,
  };
}

/** No squares and rows: nothing was sent yet. */
export function estimatesCard({ estimates: { title, results } }: MoneyToActOn, earlier: boolean) {
  const topic = t(earlier ? "insights.estimatesToday" : "insights.estimates");
  if (title.kind === "no_estimates") {
    return { head: insightHead(topic, t("insights.noEstimates")) };
  }
  const only = title.counted === 1 && results.find((row) => row.estimates > 0);
  return {
    waiting: results.find((row) => row.result === "waiting")?.estimates ?? 0,
    head: insightHead(
      topic,
      only
        ? t(`insights.oneEstimate.${only.result}`)
        : t("insights.becameJobs", { count: title.becameJobs, counted: title.counted }),
    ),
    squares: results.flatMap((row) =>
      Array<ChartTone>(row.estimates).fill(RESULT_TONES[row.result]),
    ),
    rows: results.map(({ result, estimates, totalCents }) =>
      countedRow({
        id: result,
        label: t(`insights.estimateResult.${result}`),
        tone: RESULT_TONES[result],
        count: estimates,
        cents: totalCents,
      }),
    ),
  };
}
