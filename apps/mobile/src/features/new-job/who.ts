// Who gets it on New job (B79, B379): the choices, who the board says is free now, the lines and the
// main button. Every rule takes one `view`. The API decides who may get the job; this only shows it.
// Specs: agent-os/specs/2026-12-15-0549-who-gets-it, 2026-12-23-1435-phone-new-job-short
import { DEFAULT_LOCALE, formatTime, type Techs, type TodayTech } from "@jovi/shared";
import { personName, t } from "../../i18n";
import type { NewJobDraft, Who } from "./form";

export type { Who } from "./form";

export interface WhoCan {
  /** `job.assign`: without it the job is only created. */
  canAssign: boolean;
  /** `job.accept`: may take the job themselves. */
  canAccept: boolean;
  /** `job.view_all`: may read the board, so there is a list to pick from. */
  canList: boolean;
}

export interface WhoView {
  draft: NewJobDraft;
  can: WhoCan;
  /** The board's techs; null for no board (loading, failed, no `job.view_all`). */
  techs: Techs | null;
}

type KeptTech = NonNullable<NewJobDraft["assignTo"]>;

/** What is done after create; a kept choice the person may not make reads as All free techs. */
export function whoOf(draft: NewJobDraft, can: WhoCan): Who {
  if (!can.canAssign) return "none";
  if (draft.who === "self" && !can.canAccept) return "all";
  if (draft.who === "assign" && !hasOneTech(draft, can)) return "all";
  return draft.who;
}

/** One tech needs the list, or a tech kept from a calendar slot. */
const hasOneTech = (draft: NewJobDraft, can: WhoCan): boolean =>
  can.canList || draft.assignTo !== null;

/** Picks a choice. A kept tech stays, so One tech can be chosen again. */
export const withWho = (draft: NewJobDraft, who: Who): NewJobDraft => ({ ...draft, who });

/** One tech with this one picked. */
export const withTech = (draft: NewJobDraft, tech: KeptTech): NewJobDraft => ({
  ...draft,
  who: "assign",
  assignTo: tech,
});

/** The board answered without the kept tech: nobody is picked. With no board the tech stays. */
export function dropMissingTech(draft: NewJobDraft, techs: Techs | null): NewJobDraft {
  const { assignTo } = draft;
  if (!techs || !assignTo || techs.others.some(({ id }) => id === assignTo.id)) return draft;
  return { ...draft, assignTo: null };
}

export interface WhoOption {
  id: Who;
  label: string;
  selected: boolean;
}

const optionsOf = ({ draft, can }: WhoView, choices: [Who, string][]): WhoOption[] => {
  const who = whoOf(draft, can);
  return choices.map(([id, label]) => ({ id, label, selected: id === who }));
};

/** The parts of the segment. None without `job.assign`. */
export function whoOptions(view: WhoView): WhoOption[] {
  const { draft, can } = view;
  if (!can.canAssign) return [];
  return optionsOf(view, [
    ["all", t("newJob.who.all")],
    ...(hasOneTech(draft, can) ? [["assign", t("newJob.who.assign")] as [Who, string]] : []),
    ...(can.canAccept ? [["self", t("newJob.who.self")] as [Who, string]] : []),
  ]);
}

/** The two quiet links under it: five parts don't fit a narrow phone. */
export function whoLinks(view: WhoView): WhoOption[] {
  if (!view.can.canAssign) return [];
  return optionsOf(view, [
    ["pick", t("newJob.who.pick")],
    ["none", t("newJob.who.none")],
  ]);
}

/** The board knows this moment only, so a later job shows no word on who is free. */
const isNow = (draft: NewJobDraft) => draft.when === "now";

function allFreeLine({ draft, techs }: WhoView): string | null {
  if (!techs) return t("newJob.who.everyone");
  if (!isNow(draft)) return t("newJob.who.checkLater");
  return techs.freeNow.length === 0 ? t("newJob.who.noneFree") : null;
}

/** The words under the choice, or null. */
export function whoLine(view: WhoView): string | null {
  const { draft, can, techs } = view;
  if (!can.canAssign) return null;
  switch (whoOf(draft, can)) {
    case "all":
      return allFreeLine(view);
    case "assign":
      if (!techs) return can.canList ? t("newJob.who.failed") : null;
      return techs.others.length === 0 ? t("newJob.who.empty") : null;
    case "pick":
      return t("newJob.who.pick.line");
    case "none":
      return t("newJob.who.none.line");
    case "self":
      return null;
  }
}

export interface WhoNote {
  text: string;
  /** `failed` has Try again beside it. */
  kind: "info" | "loading" | "failed";
}

/** `whoLine`, and for One tech whether its list is on its way or did not come. */
export function whoNote(view: WhoView, isLoading: boolean): WhoNote | null {
  const isOneTech = whoOf(view.draft, view.can) === "assign";
  if (isOneTech && isLoading) {
    return view.draft.assignTo ? null : { text: t("newJob.who.loading"), kind: "loading" };
  }
  const text = whoLine(view);
  if (text === null) return null;
  return { text, kind: isOneTech && !view.techs ? "failed" : "info" };
}

/** "Free", "Free until 5:15 PM", "On a job now", "Not taking offers". */
function techLine(tech: TodayTech, timeZone: string): string {
  if (tech.now) return t("newJob.tech.onJob");
  if (!tech.available) return t("newJob.tech.off");
  if (!tech.freeUntil) return t("newJob.tech.free");
  const time = formatTime(tech.freeUntil, { locale: DEFAULT_LOCALE, timeZone });
  return t("newJob.tech.freeUntil", { time });
}

export interface TechRow {
  id: string;
  name: string;
  line: string | null;
  picked: boolean;
}

/** One tech's rows: every tech but the caller; with no board, only the kept one. */
export function techRows(view: WhoView & { timeZone: string | undefined }): TechRow[] {
  const { draft, techs, timeZone } = view;
  const kept = draft.assignTo;
  if (!techs) return kept ? [{ ...kept, line: null, picked: true }] : [];
  return techs.others.map((tech) => ({
    id: tech.id,
    name: personName(tech.name),
    line: isNow(draft) && timeZone ? techLine(tech, timeZone) : null,
    picked: tech.id === kept?.id,
  }));
}

/** The main button: what the press does. */
export function mainButton(view: WhoView): { label: string; disabled: boolean } {
  const { draft, can, techs } = view;
  const button = (label: string, disabled = false) => ({ label, disabled });
  const freeCount = techs && isNow(draft) ? techs.freeNow.length : null;
  switch (whoOf(draft, can)) {
    case "all":
      if (freeCount === null) return button(t("newJob.sendFree"));
      if (freeCount === 0) return button(t("newJob.create"));
      return button(t("newJob.sendFreeCount", { count: freeCount }));
    case "assign": {
      const name = draft.assignTo?.name;
      if (name === undefined) return button(t("newJob.pickTech"), true);
      return button(t("newJob.assignTo", { name: name.split(" ")[0] ?? name }));
    }
    case "pick":
      return button(t("newJob.createAndPick"));
    default:
      return button(t("newJob.create"));
  }
}

/** What All free techs sends, for `offerTo`: now the ones the button counted, later whom the API finds. */
export function sendTo({ draft, techs }: WhoView): { freeTechIds?: string[]; isLater: boolean } {
  if (!techs) return { isLater: false };
  return isNow(draft)
    ? { freeTechIds: techs.freeNow.map(({ id }) => id), isLater: false }
    : { isLater: true };
}
