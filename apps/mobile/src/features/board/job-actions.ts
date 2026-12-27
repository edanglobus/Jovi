// What Job actions shows for a job of the board (B220). The sheet only draws this; the cancel itself is
// features/cancel-job. Spec: agent-os/specs/2026-12-15-1805-cancel-taken-job-app
import { type BoardJob, statusWord } from "@jovi/shared";
import { personName, t } from "../../i18n";
import { jobRowRoute, type Me } from "../job-words";

/**
 * Job actions: "{job type} · {tech}", the status, then Open the job and Cancel job, each only when
 * the person may (display only). Null when they may do neither: the row is no button.
 */
export function jobActions(
  job: BoardJob,
  businessId: string,
  businesses: Readonly<Record<string, readonly string[]>>,
  me: Me,
) {
  const actions = businesses[businessId] ?? [];
  const href = jobRowRoute(job, actions, businessId, me);
  const mayCancel = actions.includes("job.cancel");
  if (!href && !mayCancel) return null;
  return {
    title: job.techId
      ? t("board.actions.title", { jobType: job.jobType.name, tech: personName(job.techName) })
      : job.jobType.name,
    status: t(`status.${statusWord(job.status)}`),
    open: href ? { title: t("board.actions.open"), href } : null,
    cancel: mayCancel
      ? { title: t("board.actions.cancel"), subtitle: t("board.actions.cancelHint") }
      : null,
  };
}
