// What a send that did not end well says: in the drawer's footer, or on the page when the business
// changed before the answer (B519).
// Spec: agent-os/specs/2026-12-23-1530-new-job-business-change
import { t } from "../../i18n";
import type { SendOutcome } from "./dispatch";
import type { Who } from "./who";

/** Outcomes after Create job succeeded. */
const JOB_EXISTS: ReadonlySet<SendOutcome["kind"]> = new Set([
  "no_techs",
  "tech_busy",
  "dispatch_offline",
  "dispatch_failed",
]);

export const isMade = (outcome: SendOutcome | null): boolean =>
  outcome !== null && JOB_EXISTS.has(outcome.kind);

/** The footer's line, or null: the other outcomes show elsewhere in the drawer. */
export function outcomeLine(outcome: SendOutcome | null, who: Who): string | null {
  const isAssign = who === "one" || who === "me";
  switch (outcome?.kind) {
    case "offline":
      return t("newJob.offline");
    case "failed":
      return t("newJob.failed", { message: outcome.message });
    case "no_techs":
      return t("newJob.offers.noTechs");
    case "dispatch_offline":
      return t(isAssign ? "newJob.assign.offline" : "newJob.offers.offline");
    case "dispatch_failed":
      return t(isAssign ? "newJob.assign.failed" : "newJob.offers.failed", {
        message: outcome.message,
      });
    default:
      return null;
  }
}

/** A send that failed after its form went, for the page's banner. */
export type LateJob = { jobId: string; title: string; line: string };

/** The drawer's words, where they don't point at the drawer. */
function lateLine(outcome: SendOutcome, who: Who): string {
  switch (outcome.kind) {
    case "offline":
      return t("newJob.late.offline");
    case "open_job": {
      const name = t("newJob.openJob.someone");
      return t("newJob.failed", { message: t("newJob.openJob.title", { name }) });
    }
    case "invalid":
      return t("newJob.failed", { message: t("newJob.late.invalid") });
    case "tech_busy":
      return t("newJob.busy.body");
    default:
      return outcomeLine(outcome, who) ?? "";
  }
}

/** Names the job and its business, never the customer: the page shows another business now. */
export function lateJob(
  outcome: SendOutcome,
  job: {
    id: string;
    type: string;
    /** null: the job was not made. */
    number: number | null;
    business: string | undefined;
    who: Who;
  },
): LateJob {
  const { id, type, number, business, who } = job;
  const name = number === null ? type : t("jobs.rowTitle", { type, number });
  return {
    jobId: id,
    title: business ? `${name} · ${business}` : name,
    line: lateLine(outcome, who),
  };
}
