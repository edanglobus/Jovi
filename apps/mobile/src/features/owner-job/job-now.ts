// What is happening with an open job, in a sentence: the owner has the customer on the phone.
// Spec: agent-os/specs/2026-12-27-2100-job-pages (A)
import {
  firstNameOf,
  type JobDetail,
  type JobStatus,
  statusWord,
  waitsForTech,
} from "@jovi/shared";
import { t } from "../../i18n";
import { type OwnerJobContext, whenOf } from "./owner-job";

export interface JobNow {
  title: string;
  /** Since when, and when it was due once that passed. */
  line?: string;
}

type Held = "accepted" | "on_the_way" | "arrived";
const isHeld = (status: JobStatus): status is Held =>
  status === "accepted" || status === "on_the_way" || status === "arrived";

/** `isMine`: the person reading has the job. */
export function jobNow(job: JobDetail, ctx: OwnerJobContext, isMine: boolean): JobNow {
  if (waitsForTech(job.status)) return waiting(job);
  if (!isHeld(job.status)) return { title: t(`status.${statusWord(job.status)}`) };
  const title = isMine
    ? t(`ownerJob.now.me.${job.status}`)
    : t(`ownerJob.now.${job.status}`, { name: firstNameOf(job.techName) || t("person.removed") });
  const line = whenLine(job, ctx);
  return line ? { title, line } : { title };
}

function waiting(job: JobDetail): JobNow {
  const names = job.openOffers.map(({ techName }) => firstNameOf(techName)).filter(Boolean);
  if (job.openOffers.length > 0) {
    return {
      title: t("ownerJob.now.offered"),
      line:
        names.length === job.openOffers.length && names.length < 4
          ? t("ownerJob.now.sentTo", { names: names.join(", ") })
          : t("ownerJob.now.sentToMany", { count: job.openOffers.length }),
    };
  }
  const title = t("ownerJob.now.new");
  // A job that came back says so in its own card.
  if (job.givenBack) return { title };
  return {
    title,
    line: t(job.declinedTechIds?.length ? "ownerJob.now.declined" : "ownerJob.now.notSent"),
  };
}

/** Only the time on the business's today. */
const timeOf = (at: string, ctx: OwnerJobContext) => whenOf(at, ctx, (time) => time);

/** Until the tech is there, a time that passed is what the customer calls about. */
function whenLine(job: JobDetail, ctx: OwnerJobContext): string | null {
  const { status, timeline, scheduledAt } = job;
  const move = timeline.findLast(({ toStatus }) => toStatus === status);
  if (status === "arrived") {
    return move ? t("ownerJob.now.since", { time: timeOf(move.at, ctx) }) : null;
  }
  const isPast = scheduledAt !== null && new Date(scheduledAt) < ctx.now;
  const due = isPast ? timeOf(scheduledAt, ctx) : null;
  // When a tech took the job says nothing: it can be days before.
  const time = move && status === "on_the_way" ? timeOf(move.at, ctx) : null;
  if (due && time) return t("ownerJob.now.dueLeft", { due, time });
  if (time) return t("ownerJob.now.left", { time });
  return due ? t("ownerJob.now.due", { time: due }) : null;
}
