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
import { whenWords } from "../job-page";
import { commas, lateLine, moneyText } from "../job-words";
import { jobNow } from "./job-now";
import type { JobHolder, OwnerJobContext } from "./owner-job";

/** A row and what its blue word does. */
type Fact = Pick<FactRow, "key" | "label" | "value" | "isTotal">;

/** Under the customer's name: who should be there by now (never the reader), that nobody has it, or what and where. */
export function subtitleOf(
  job: JobDetail,
  ctx: OwnerJobContext,
  me: string | null,
): { text: string; isLate: boolean } {
  if (waitsForTech(job.status)) {
    if (job.status === "new" && !job.declinedTechIds.length) {
      return { text: t("jobPage.nobody"), isLate: false };
    }
    const { title, line } = jobNow(job, ctx, false);
    return { text: line ?? title, isLate: false };
  }
  const start = job.scheduledAt ?? job.createdAt;
  const late = lateLine(
    {
      tech: firstNameOf(job.techName) || t("person.removed"),
      status: job.status,
      start,
      lateSince: job.lateSince ?? null,
    },
    ctx.now,
  );
  if (late && job.techId !== me) return { text: late.line, isLate: late.tone === "error" };
  return { text: commas([job.jobType.name, job.customer?.address ?? null]), isLate: false };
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
            label: t("jobPage.tech"),
            value: techId === me ? t("day.you") : (techName ?? t("person.removed")),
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
