// The words of the job's panel in the new look (B905, design/v4/servlex-look/14-web.webp and
// 36-questions-and-side-panels-web.webp). What both apps say is `job-page.ts` of @jovi/shared.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The job page)
import {
  closedJobLine,
  closedJobZone,
  dayMoneyText,
  firstNameOf,
  isJobOpen,
  type JobDetail,
  type JobPageZone,
  jobTimeOrDay,
  jobWhenText,
  lateNote,
  taxPercentText,
  waitsForTech,
} from "@jovi/shared";
import type { DrawerFact } from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { aboutLength } from "./head";
import { jobTitle } from "./jobs";
import { offeredNames } from "./offers";
import { spanSince } from "./table";

/** "Today" is now, and of a closed job the day it closed. */
export const zoneOf = (job: JobDetail, timeZone: string, now: Date): JobPageZone =>
  job.status === "done" ? closedJobZone(job, timeZone) : { timeZone, now };

function lateLine(job: JobDetail, me: string | null, now: Date): string | null {
  const note = lateNote(
    {
      status: job.status,
      start: job.scheduledAt ?? job.createdAt,
      lateSince: job.lateSince ?? null,
    },
    now,
  );
  // Before the start a long drive is only on the way, not late (B482): the step line says that.
  if (note?.kind !== "late") return null;
  const time = spanSince(note.since, now);
  if (job.techId === me) return t("day.lateYou", { time });
  return t("day.late", { name: firstNameOf(job.techName) || personName(null), time });
}

/** Under the name: who is late, that nobody has it, when it closed or was canceled, or what and when. */
export function headLine(
  job: JobDetail,
  { me, timeZone, now }: { me: string | null; timeZone: string; now: Date },
): { text: string; isLate: boolean } {
  const zone = zoneOf(job, timeZone, now);
  const late = lateLine(job, me, now);
  if (late) return { text: late, isLate: true };
  if (job.status === "done" || job.status === "canceled")
    return { text: closedJobLine(job, zone, t), isLate: false };
  const what = `${job.jobType.name}, ${jobTimeOrDay(job.scheduledAt ?? job.createdAt, zone)}`;
  return {
    text: waitsForTech(job.status) ? `${t("jobPage.nobody")}. ${what}` : what,
    isLate: false,
  };
}

export const taxFact = ({ taxBasisPoints }: JobDetail): { label: string; value: string } | null =>
  taxBasisPoints == null
    ? null
    : {
        label: t("priced.tax"),
        value: taxBasisPoints === 0 ? t("priced.noTax") : taxPercentText(taxBasisPoints),
      };

export const priceFact = ({ quotedPriceCents: price }: JobDetail): DrawerFact => ({
  label: t("jobPage.price"),
  value: price === null ? t("jobPage.noPrice") : dayMoneyText(price),
});

/** What a job is, before where and who to call. `tech.end` is Change. */
export function leadFacts(
  job: JobDetail,
  {
    me,
    timeZone,
    now,
    techEnd,
  }: { me: string | null; timeZone: string; now: Date; techEnd: DrawerFact["end"] },
): DrawerFact[] {
  const { techId } = job;
  const start = jobWhenText(job.scheduledAt ?? job.createdAt, { timeZone, now }, t);
  const asked = job.status === "offered" ? offeredNames(job.openOffers) : null;
  const tax = taxFact(job);
  const about = isJobOpen(job.status) ? aboutLength(job) : null;
  return [
    { label: t("jobPage.job"), value: jobTitle(job) },
    {
      label: t("jobPage.time"),
      value: about === null ? start : `${start}, ${about}`,
    },
    ...(techId === null
      ? []
      : [
          {
            label: t(techId === me ? "jobPage.who" : "jobPage.tech"),
            value: techId === me ? t("day.ownedByYou") : personName(job.techName),
            end: techEnd,
          },
        ]),
    ...(asked === null ? [] : [{ label: t("jobs.panel.asked"), value: asked }]),
    ...(job.cancelReason ? [{ label: t("jobPage.why"), value: job.cancelReason }] : []),
    priceFact(job),
    ...(tax ? [tax] : []),
  ];
}
