// Choose a tech from the job drawer (B255; design calendar-week-and-assign: Assign tech drawer,
// Tech busy, Assign error): when it shows and the Tech busy buttons. The rows, button, busy words
// and error reason are the calendar's, shared from features/ui (B263). Plain, tested in node.
// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras
import type { FreeTech, FreeTechs, JobStatus } from "@jovi/shared";
import { t } from "../../i18n";
import { assignErrorReason, busyText as sharedBusy, mainButton as sharedButton } from "../ui";

export {
  assignErrorReason,
  failureView,
  isNetworkFailure,
  rangeText,
  type TechRow,
  techRows,
} from "../ui";

/** Only a job not taken yet (new, offered), and only with `job.assign` (display only). */
export const chooseTechShown = (status: JobStatus, canAssign: boolean): boolean =>
  canAssign && (status === "new" || status === "offered");

/** "Pick a tech" (off) until a tech is picked, then "Assign to Dani". */
export const mainButton = (pickedName: string | null): { label: string; disabled: boolean } =>
  sharedButton("assign", pickedName);

/** An assign that failed after its list closed: names the job, never the tech (B443). */
export const lateFailure = (
  job: string,
  code: string | null,
): { title: string; reason: string } => ({
  title: t("jobs.assign.lateFailed", { job }),
  reason: code === "tech_busy" ? t("jobs.assign.lateBusy") : assignErrorReason(code),
});

/** The Tech busy check's buttons: pick another first, then assign anyway. */
export const busyButtons = (): { main: string; anyway: string } => ({
  main: t("calendar.assign.pickAnother"),
  anyway: t("jobs.assign.anyway"),
});

/** The Tech busy check's title and body: who, and by how much they overlap (time only). */
export function busyText(tech: FreeTech, free: FreeTechs): { title: string; body: string } {
  const { title, body } = sharedBusy({
    tech,
    techs: free.techs,
    job: free,
    timeZone: free.timeZone,
    jobs: [],
  });
  return { title, body };
}
