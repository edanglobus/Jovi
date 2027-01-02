// What the page that waits for the first yes says (B1035). Plain, so vitest can test it.
// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes
import { type JobDetail, waitsForTech } from "@jovi/shared";
import { t } from "../../i18n";

type Read = Pick<
  JobDetail,
  "status" | "techId" | "techName" | "openOffers" | "declinedTechIds"
> | null;

export interface AskedState {
  /** Under the customer's name. */
  line: string;
  /** Nobody has it yet, so more can be asked. */
  isWaiting: boolean;
}

/** `job` is null until it is read: it was sent just now, so it waits. */
export function askedState(job: Read, isOld: boolean): AskedState {
  if (!job || job.status === "offered" || (isOld && waitsForTech(job.status))) {
    return { line: t("newJob.asked.waiting"), isWaiting: true };
  }
  if (waitsForTech(job.status)) return { line: t("newJob.asked.nobody"), isWaiting: true };
  if (job.status === "canceled" || job.techId === null) {
    return { line: t("newJob.asked.over"), isWaiting: false };
  }
  return {
    line: job.techName
      ? t("newJob.asked.took", { name: job.techName })
      : t("newJob.asked.tookNoName"),
    isWaiting: false,
  };
}

/** "Asked", "Said no", "Said yes", "No answer". `isOld`: read before the last ask, so no offer there says nothing. */
export function askedWord(
  techId: string,
  job: Read,
  isOld: boolean,
): { word: string; tone: "good" | "warning" | "neutral" } {
  if (job?.techId === techId) return { word: t("newJob.asked.yes"), tone: "good" };
  if (job?.declinedTechIds.includes(techId)) {
    return { word: t("newJob.asked.no"), tone: "warning" };
  }
  const isOpen = !job || isOld || job.openOffers.some((offer) => offer.techId === techId);
  return { word: t(isOpen ? "newJob.asked.asked" : "newJob.asked.late"), tone: "neutral" };
}
