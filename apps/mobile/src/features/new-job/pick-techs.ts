// The Pick techs step of New job (B79): rows from `getFreeTechs`, the button and the states.
// Spec: agent-os/specs/2026-12-15-0549-who-gets-it
import { DEFAULT_LOCALE, type FreeTechs, formatTime } from "@jovi/shared";
import { t } from "../../i18n";

export interface PickRow {
  id: string;
  name: string;
  /** "Free now", "Free then" or "On a job · done about 3:30". */
  detail: string;
}

const MINUTE_MS = 60_000;

/** Clock time without the period, as designed ("3:30"). */
const shortTime = (at: number, timeZone: string) =>
  formatTime(new Date(at), { locale: DEFAULT_LOCALE, timeZone }).split(" ")[0] ?? "";

/**
 * One row per tech, without the caller (they have I'll take it) and without a tech who already
 * holds the job. Order as the API sends it (free first).
 */
export function pickRows(
  list: FreeTechs,
  options: { selfId: string; scheduled: boolean },
): PickRow[] {
  return list.techs
    .filter((tech) => tech.id !== options.selfId && !tech.current)
    .map((tech) => {
      if (tech.overlapMinutes === 0 || tech.clashes.length === 0) {
        const detail = t(options.scheduled ? "newJob.pick.freeThen" : "newJob.pick.freeNow");
        return { id: tech.id, name: tech.name, detail };
      }
      const done = Math.max(
        ...tech.clashes.map((clash) => Date.parse(clash.start) + clash.minutes * MINUTE_MS),
      );
      const time = shortTime(done, list.timeZone);
      return { id: tech.id, name: tech.name, detail: t("newJob.pick.onJob", { time }) };
    });
}

/** "Send to 2 techs"; off until someone is ticked. */
export const pickButton = (ticked: readonly string[]) => ({
  label: t("newJob.pick.send", { count: ticked.length }),
  disabled: ticked.length === 0,
});

export type PickLoad =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "offline" }
  | { status: "loaded"; data: FreeTechs };

export type PickStepView =
  | { kind: "loading" }
  | { kind: "error"; title: string; action: string }
  | { kind: "offline"; title: string; action: string }
  | { kind: "empty"; title: string }
  | { kind: "list"; rows: PickRow[] };

/** The designed state of the step (states-new-job, Pick technicians). */
export function pickStepView(load: PickLoad, selfId: string, scheduled = false): PickStepView {
  switch (load.status) {
    case "loading":
      return { kind: "loading" };
    case "failed":
      return { kind: "error", title: t("newJob.pick.error"), action: t("newJob.retry") };
    case "offline":
      return {
        kind: "offline",
        title: t("newJob.pick.offline"),
        action: t("newJob.pick.checkConnection"),
      };
    case "loaded": {
      const rows = pickRows(load.data, { selfId, scheduled });
      return rows.length === 0
        ? { kind: "empty", title: t("newJob.pick.empty") }
        : { kind: "list", rows };
    }
  }
}
