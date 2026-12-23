// Who gets it, as plain data: the choices, who the board says is free now, and what the main button
// says. The API decides who may get the job; this only shows it.
// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short
import type { TodayTech } from "@jovi/shared";
import { personName, t } from "../../i18n";
import { timeText } from "../ui";

export const whoChoices = ["free", "one", "me", "none"] as const;
export type Who = (typeof whoChoices)[number];

export interface WhoCan {
  /** `job.assign`: without it the job is only created. */
  canAssign: boolean;
  /** `job.accept`: may take the job themselves. */
  canAccept?: boolean;
  /** `job.view_all`: may read the board, so there is a list to pick from. */
  canList?: boolean;
}

/** What is done after create; a kept choice the person may not make reads as All free techs. */
export function whoOf(draft: { who: Who }, can: WhoCan): Who {
  if (!can.canAssign) return "none";
  if (draft.who === "me" && can.canAccept === false) return "free";
  if (draft.who === "one" && can.canList === false) return "free";
  return draft.who;
}

export interface WhoOption {
  id: Who;
  selected: boolean;
}

/** The Who gets it choices: none without `job.assign`. */
export function whoOptions({ who, ...can }: WhoCan & { who: Who }): WhoOption[] {
  if (!can.canAssign) return [];
  const picked = whoOf({ who }, can);
  return whoChoices
    .filter((id) => whoOf({ who: id }, can) === id)
    .map((id) => ({ id, selected: id === picked }));
}

/** On the board, taking offers and on no job. */
const isFreeNow = (tech: TodayTech) => tech.available && tech.now === null;

export interface Techs {
  /** Everyone but the caller. */
  others: TodayTech[];
  /** Those of them free at this moment. */
  freeNow: TodayTech[];
  /** Never in an offer that is worked out after create: the caller, and who takes no offers. */
  leaveOut: string[];
}

export function techsOf(techs: readonly TodayTech[], me: string): Techs {
  const others = techs.filter((tech) => tech.id !== me);
  return {
    others,
    freeNow: others.filter(isFreeNow),
    leaveOut: [me, ...others.filter((tech) => !tech.available).map((tech) => tech.id)],
  };
}

/** "Free", "Free until 5:15 PM", "On a job now", "Not taking offers". */
export function techLine(tech: TodayTech, timeZone: string): string {
  if (tech.now) return t("newJob.tech.onJob");
  if (!tech.available) return t("newJob.tech.off");
  return tech.freeUntil
    ? t("calendar.assign.freeUntil", { time: timeText(new Date(tech.freeUntil), timeZone) })
    : t("calendar.assign.free");
}

/** The main button: what the press does. `freeNow` null: not known before the job exists. */
export function mainLabel(input: {
  who: Who;
  freeNow: number | null;
  techName: string | null | undefined;
}): string {
  const { who, freeNow, techName } = input;
  if (who === "free" && freeNow === null) return t("newJob.sendFree");
  if (who === "free" && freeNow !== 0) return t("newJob.sendFreeCount", { count: freeNow ?? 0 });
  if (who === "one") {
    if (techName === undefined) return t("newJob.pickTech");
    const name = personName(techName);
    return t("newJob.assignTo", { name: name.split(" ")[0] ?? name });
  }
  return t("newJob.create");
}
