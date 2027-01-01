// The owner's open job in the new look (B902, design/v4/servlex-look 6-jobs): the words of its four tabs. The job and its
// money are the API's; nothing is worked out here.
import {
  firstNameOf,
  type JobDetail,
  type JobPercentPreview,
  openJobMoney,
  TECH_SHARE_ROW,
  taxPercentText,
  waitsForTech,
} from "@jovi/shared";
import type { FactRow } from "@jovi/ui";
import { t } from "../../i18n";
import { stepTimes, timeOrDay, whenWords } from "../job-page";
import { commas, lateLine, moneyText } from "../job-words";
import { jobNow } from "./job-now";
import type { JobHolder, OwnerJobContext } from "./owner-job";

/** A row and what its blue word does. */
type Fact = Pick<FactRow, "key" | "label" | "value" | "isTotal">;

/** Under the customer's name: that nobody has it, or what and where. Who is late has its own card (`lateOf`). */
export function subtitleOf(job: JobDetail, ctx: OwnerJobContext): string {
  if (!waitsForTech(job.status)) {
    return commas([job.jobType.name, job.customer?.address ?? null]);
  }
  if (job.status === "new" && !job.declinedTechIds.length) return t("jobPage.nobody");
  const { title, line } = jobNow(job, ctx, false);
  return line ?? title;
}

/** "Chris is 25 min late", and since when; null when they are not, or for the reader's own job. */
export function lateOf(
  job: JobDetail,
  { timeZone, now }: OwnerJobContext,
  me: string | null,
): { title: string; line: string; isOnTheWay: boolean } | null {
  if (waitsForTech(job.status) || job.techId === me) return null;
  const tech = firstNameOf(job.techName) || t("person.removed");
  const start = job.scheduledAt ?? job.createdAt;
  const { status, lateSince = null } = job;
  const late = lateLine({ tech, status, start, lateSince }, now);
  if (late?.tone !== "error") return null;
  const left = status === "on_the_way" && stepTimes(job.timeline).find(({ to }) => to === status);
  const due = t("jobPage.late.due", { time: timeOrDay(start, { timeZone, now }) });
  const since = left
    ? t("jobPage.late.left", { name: tech, time: timeOrDay(left.at, { timeZone, now }) })
    : t("jobPage.late.notLeft", { name: tech });
  return { title: late.line, line: `${due} ${since}`, isOnTheWay: Boolean(left) };
}

/** What a job is, before where and who to call. */
export function jobFacts(
  job: JobDetail,
  ctx: OwnerJobContext,
  me: string | null,
): Record<"job" | "time" | "price", Fact> & { tech: Fact | null; tax: Fact | null } {
  const { jobType, number, urgent, scheduledAt, createdAt, techId, techName } = job;
  const name = t("pastJob.title", { jobType: jobType.name, number });
  return {
    job: {
      key: "job",
      label: t("jobPage.job"),
      value: urgent ? t("jobPage.urgent", { job: name }) : name,
    },
    time: {
      key: "time",
      label: t("jobPage.time"),
      value: whenWords(scheduledAt ?? createdAt, ctx),
    },
    tech:
      techId === null
        ? null
        : {
            key: "tech",
            label: t(techId === me ? "jobPage.who" : "jobPage.tech"),
            value: techId === me ? t("day.ownedByYou") : (techName ?? t("person.removed")),
          },
    price: priceFact(job),
    tax: taxFact(job),
  };
}

const priceFact = ({ quotedPriceCents }: JobDetail): Fact => ({
  key: "price",
  label: t("jobPage.price"),
  value: quotedPriceCents === null ? t("jobPage.noPrice") : moneyText(quotedPriceCents),
});

const taxFact = ({ taxBasisPoints }: JobDetail): Fact | null =>
  taxBasisPoints == null
    ? null
    : {
        key: "tax",
        label: t("priced.tax"),
        value:
          taxBasisPoints === 0
            ? t("priced.noTax")
            : t("ownerJob.taxOnTop", { rate: taxPercentText(taxBasisPoints) }),
      };

/** The row of the tech's share, where Change stands. */
export const SHARE = TECH_SHARE_ROW;

export const moneyTab = (job: JobDetail, share: JobPercentPreview, holder: JobHolder) =>
  openJobMoney({ quotedPriceCents: job.quotedPriceCents, tax: taxFact(job), share, holder }, t);

/** The main button until the tech is there: the person who can say when. */
export const callTechLabel = ({ techName }: Pick<JobDetail, "techName">): string => {
  const name = firstNameOf(techName);
  return name ? t("jobPage.call", { name }) : t("jobPage.callTech");
};
