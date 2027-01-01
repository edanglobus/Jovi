// What Job actions shows for a job of the board (B220). The sheet only draws this; the cancel itself is
// features/cancel-job. Spec: agent-os/specs/2026-12-15-1805-cancel-taken-job-app
import { type BoardJob, type BusinessActions, statusWord } from "@jovi/shared";
import { personName, t } from "../../i18n";
import { jobRowRoute, type Me } from "../job-routes";
import { commas, jobTitle } from "../job-words";
import { changeTechRoute } from "../who-takes-it";

/**
 * Job actions: the customer and the job type, the status and who has it, then Open the job, Change tech
 * (a tech has it) and Cancel job, each only when the person may (display only). Null when they may neither
 * open nor cancel it: the row is no button.
 */
export function jobActions(job: BoardJob, businessId: string, businesses: BusinessActions, me: Me) {
  const actions = businesses[businessId] ?? [];
  const href = jobRowRoute(job, actions, businessId, me);
  const mayCancel = actions.includes("job.cancel");
  if (!href && !mayCancel) return null;
  const change = changeTechRoute(job, businessId, businesses);
  return {
    title: jobTitle(job),
    status: commas([
      t(`status.${statusWord(job.status)}`),
      job.techId ? personName(job.techName) : null,
    ]),
    open: href ? { title: t("board.actions.open"), href } : null,
    change: change ? { title: t("whoTakesIt.changeTech"), href: change } : null,
    cancel: mayCancel
      ? { title: t("board.actions.cancel"), subtitle: t("board.actions.cancelHint") }
      : null,
  };
}
