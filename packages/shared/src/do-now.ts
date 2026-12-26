// "Do it now" on Today (B764), the same in both apps: who may, and what a refusal means. The API decides.
import type { JobStatus } from "./contract/jobs";

/** A taken job nobody set off to: for someone who edits jobs, or the tech on their own. */
export const mayDoNow = (
  { status, techId }: { status: JobStatus; techId: string | null },
  actions: readonly string[],
  userId: string | null,
): boolean =>
  status === "accepted" &&
  techId !== null &&
  ((actions.includes("job.create") && actions.includes("job.view_all")) ||
    (techId === userId && actions.includes("job.update_status")));

export type DoNowProblem = "busy" | "changed" | "offline" | "failed";

/** `changed`: the job is not as it showed, so Today must be read again. The others can be sent again. */
export function doNowProblem(code: string | null): DoNowProblem {
  switch (code) {
    case "tech_busy":
      return "busy";
    case "illegal_status_change":
    case "job_tech_changed":
    case "not_found":
    case "permission_denied":
      return "changed";
    case "service_unavailable":
      return "offline";
    default:
      return "failed";
  }
}
