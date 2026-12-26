// Who gets it, as plain data: the choices, who is free now or at the chosen time, and what the main button
// says. The API decides who may get the job; this only shows it.
// Specs: agent-os/specs/2026-12-23-0017-web-new-job-short, 2026-12-23-2115-who-is-free-later
import type { TechFreeAt, TodayTech } from "@jovi/shared";
import { personName, t } from "../../i18n";
import { offThroughText, timeText } from "../ui";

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

/** Whose job it is after create; null: no one's yet, as with an offer. */
export const takerOf = (who: Who, ids: { me: string; one: string | undefined }): string | null =>
  (who === "me" || who === "one" ? ids[who] : null) ?? null;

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

const freeText = (freeUntil: string | null, timeZone: string) =>
  freeUntil
    ? t("calendar.assign.freeUntil", { time: timeText(new Date(freeUntil), timeZone) })
    : t("calendar.assign.free");

/** "Free", "Free until 5:15 PM", "On a job now", "Not taking offers". */
export function techLine(tech: TodayTech, timeZone: string): string {
  if (tech.now) return t("newJob.tech.onJob");
  if (tech.offUntil) return offThroughText(tech.offUntil);
  if (!tech.available) return t("newJob.tech.off");
  return freeText(tech.freeUntil, timeZone);
}

/** The same at a chosen time (B499): "Free", "Free until 5:15 PM", "Busy then", "Not taking offers". */
export function techThenLine(then: TechFreeAt, timeZone: string): string {
  if (then.offUntil) return offThroughText(then.offUntil);
  if (!then.isFree) return t("jobs.who.busy");
  if (then.takesOffers === false) return t("newJob.tech.off");
  return freeText(then.freeUntil, timeZone);
}

/** The main button: what the press does. `free` null: not known. */
export function mainLabel(input: {
  who: Who;
  free: number | null;
  techName: string | null | undefined;
}): string {
  const { who, free, techName } = input;
  if (who === "free" && free === null) return t("newJob.sendFree");
  if (who === "free" && free !== 0) return t("newJob.sendFreeCount", { count: free ?? 0 });
  if (who === "one") {
    if (techName === undefined) return t("newJob.pickTech");
    const name = personName(techName);
    return t("newJob.assignTo", { name: name.split(" ")[0] ?? name });
  }
  return t("newJob.create");
}
