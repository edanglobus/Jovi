// The Pick techs step of New job (B79): rows from `getFreeTechs`, the button and the states.
// Spec: agent-os/specs/2026-12-15-0549-who-gets-it
import type { FreeTechs } from "@jovi/shared";
import { t } from "../../i18n";
import { shortTime } from "../job-time";
import { offThroughText } from "../time-off";

export interface PickRow {
  id: string;
  name: string;
  /** "Free now", "Free then", "On a job · done about 3:30", "Off through Dec 28" or "Unavailable". */
  detail: string;
  /** They get no offer: new offers turned off (B149), or a day off (B624). The row can't be ticked. */
  unavailable?: true;
}

const MINUTE_MS = 60_000;

/**
 * One row per tech, without the caller (they have I'll take it) and without a tech who already
 * holds the job. Order as the API sends it (free first), who gets no offer last (B149, B624).
 */
export function pickRows(
  list: FreeTechs,
  options: { selfId: string; scheduled: boolean; unavailableIds?: readonly string[] },
): PickRow[] {
  const unavailable = new Set(options.unavailableIds ?? []);
  const rows = list.techs
    .filter((tech) => tech.id !== options.selfId && !tech.current)
    .map((tech): PickRow => {
      if (unavailable.has(tech.id)) {
        return {
          id: tech.id,
          name: tech.name,
          detail: t("newJob.pick.unavailable"),
          unavailable: true,
        };
      }
      if (tech.offUntil) {
        return {
          id: tech.id,
          name: tech.name,
          detail: offThroughText(tech.offUntil),
          unavailable: true,
        };
      }
      if (tech.overlapMinutes === 0 || tech.clashes.length === 0) {
        const detail = t(options.scheduled ? "newJob.pick.freeThen" : "newJob.pick.freeNow");
        return { id: tech.id, name: tech.name, detail };
      }
      const done = Math.max(
        ...tech.clashes.map((clash) => Date.parse(clash.start) + clash.minutes * MINUTE_MS),
      );
      const time = shortTime(new Date(done), list.timeZone);
      return { id: tech.id, name: tech.name, detail: t("newJob.pick.onJob", { time }) };
    });
  return [...rows.filter((row) => !row.unavailable), ...rows.filter((row) => row.unavailable)];
}

/** A tap ticks or unticks a row; an unavailable row changes nothing. */
export function tapRow(ticked: readonly string[], row: PickRow): readonly string[] {
  if (row.unavailable) return ticked;
  if (ticked.includes(row.id)) return ticked.filter((id) => id !== row.id);
  return [...ticked, row.id];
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
  | { status: "loaded"; data: FreeTechs; unavailableIds?: string[] };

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
      const rows = pickRows(load.data, { selfId, scheduled, unavailableIds: load.unavailableIds });
      return rows.length === 0
        ? { kind: "empty", title: t("newJob.pick.empty") }
        : { kind: "list", rows };
    }
  }
}
