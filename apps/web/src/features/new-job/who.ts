// Who gets it, as plain data: the card's rows and words, what a press on a tech does, and what the main button
// says. Every rule takes one `view`. The API decides who may get the job; this only shows it. The phone has the
// same rules in apps/mobile/src/features/new-job/who.ts, over its own draft.
// Specs: agent-os/specs/2026-12-23-2115-who-is-free-later, 2026-12-27-1120-new-job-any-order
import {
  freeThen,
  type PickedTech,
  shortName,
  type TechAt,
  type TechFreeAt,
  type TechState,
  type Techs,
  type TodayTech,
  tapTech,
  techsAt,
} from "@jovi/shared";
import { personName, t } from "../../i18n";
import { offThroughText, timeText } from "../ui";

/** `free` is Everyone free, `one` one tech by name, `few` several. */
export const whoChoices = ["free", "one", "few", "me", "none"] as const;
export type Who = (typeof whoChoices)[number];

/** The part of the draft that says who gets it. */
export interface WhoPick {
  who: Who;
  /** The tech of `one`. */
  techId: string | null;
  /** The techs of `few`. */
  techIds: readonly string[];
}

export interface WhoCan {
  /** `job.assign`: without it the job is only created. */
  canAssign: boolean;
  /** `job.accept`: may take the job themselves. */
  canAccept: boolean;
  /** `job.view_all`: may read the board, so there is a list to pick from. */
  canList: boolean;
}

export interface WhoView {
  pick: WhoPick;
  can: WhoCan;
  isNow: boolean;
  /** The board's techs; null: may not be read, not here yet, or failed. */
  techs: Techs | null;
  /** Who is free at the chosen time; null: not known. */
  freeAt: readonly TechFreeAt[] | null;
  /** The chosen time is being asked about. */
  isAsking: boolean;
  isLoading: boolean;
  timeZone: string;
}

/** One tech gets the job, more get the offer, none is Everyone free. */
export function withTechs(ids: readonly string[]): WhoPick {
  const [first = null] = ids;
  if (ids.length > 1) return { who: "few", techId: null, techIds: [...ids] };
  return { who: first === null ? "free" : "one", techId: first, techIds: [] };
}
export const withWho = (who: Who): WhoPick => ({ ...withTechs([]), who });

const pickedIds = ({ who, techId, techIds }: WhoPick): readonly string[] => {
  if (who === "few") return techIds;
  return who === "one" && techId !== null ? [techId] : [];
};

/** What is done after create; a kept choice the person may not make reads as Everyone free. */
function whoOf(pick: WhoPick, can: WhoCan): Who {
  if (!can.canAssign) return "none";
  if (pick.who === "me" && !can.canAccept) return "free";
  if (pick.who === "one" || pick.who === "few") {
    return can.canList && pickedIds(pick).length > 0 ? pick.who : "free";
  }
  return pick.who;
}

const rowsAt = ({ techs, isNow, freeAt }: Pick<WhoView, "techs" | "isNow" | "freeAt">): TechAt[] =>
  techs ? techsAt(techs, isNow ? "now" : freeAt) : [];

/** On a job this minute, whatever time the new job has. */
export const busyNow = ({ techs }: WhoView): string[] =>
  rowsAt({ techs, isNow: true, freeAt: null })
    .filter(({ state }) => state === "busy")
    .map(({ tech }) => tech.id);

const stateOf = (view: WhoView, id: string): TechState =>
  rowsAt(view).find(({ tech }) => tech.id === id)?.state ?? "unknown";

/** Without who left the team, and without who takes no offers then: with them an offer is refused whole. */
function keptIds(view: WhoView): readonly string[] {
  const { techs, pick } = view;
  const ids = pickedIds(pick).filter((id) => !techs || techs.others.some((one) => one.id === id));
  return ids.length > 1 ? ids.filter((id) => stateOf(view, id) !== "off") : ids;
}

const isOnBoard = (techs: Techs, pick: WhoPick) =>
  techs.others.some(({ id }) => pickedIds(pick).includes(id));

/**
 * The pick with the choice that needs no press: the only tech when they may be free, or the caller when there
 * is no tech. Read by the card, the button and the send, so they always say the same.
 */
export function settledPick(view: WhoView): WhoPick {
  const { pick, can, techs } = view;
  const who = whoOf(pick, can);
  if (who === "me" || who === "none") return withWho(who);
  const ids = who === "free" ? [] : keptIds(view);
  if (ids.length > 0) return withTechs(ids);
  // All of them are off then: never the others instead.
  if (who === "few" && techs && isOnBoard(techs, pick)) return withWho("few");
  if (techs?.others.length === 0) return withWho(can.canAccept ? "me" : "none");
  const [only, ...others] = techs?.others ?? [];
  if (!only || others.length > 0) return withWho("free");
  const state = stateOf(view, only.id);
  return state === "free" || state === "unknown" ? withTechs([only.id]) : withWho("free");
}

/** A press on a tech's row. */
export function tapped(view: WhoView, id: string): WhoPick {
  const picked = pickedIds(settledPick(view)).map((one) => ({ id: one, name: "" }));
  const next = tapTech(picked, { id, name: "" }, (one) => stateOf(view, one) === "off");
  return withTechs(next.map((one) => one.id));
}

/** Who gets the offer to everyone free, now or at the chosen time; null: not known. */
export function freeOf({ techs, isNow, freeAt }: WhoView): TodayTech[] | null {
  if (!techs) return null;
  if (isNow) return techs.freeNow;
  return freeAt ? freeThen(techs.others, freeAt) : null;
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

const pickOf = (tech: TodayTech): PickedTech => ({ id: tech.id, name: personName(tech.name) });

/** "Mike", or "Chris W." when the team has two. */
const shortOf = ({ techs }: WhoView, { name }: PickedTech): string =>
  shortName(name, techs?.others.map((one) => personName(one.name)) ?? [name]);

/** "Mike, Dani and 2 more". */
function namesText(view: WhoView, all: readonly PickedTech[]): string {
  const [first = "", second = "", third = ""] = all.map((one) => shortOf(view, one));
  if (all.length < 2) return first;
  if (all.length === 2) return t("newJob.names.two", { first, second });
  return all.length === 3
    ? t("newJob.names.three", { first, second, third })
    : t("newJob.names.more", { first, second, count: all.length - 2 });
}

/** The techs a pick names, in the order they were pressed. */
export const techsOfPick = ({ techs }: WhoView, pick: WhoPick): PickedTech[] =>
  pickedIds(pick).flatMap((id) => techs?.others.filter((one) => one.id === id).map(pickOf) ?? []);

export interface TechRow {
  tech: PickedTech;
  /** Their word at the chosen time; undefined: not known. */
  line: string | undefined;
  state: TechState;
  picked: boolean;
}

/** Every tech but the caller, free first. */
function techRows(view: WhoView, picked: readonly string[]): TechRow[] {
  return rowsAt(view).map(({ tech, state, thenAnswer }) => ({
    tech: pickOf(tech),
    line: view.isNow
      ? techLine(tech, view.timeZone)
      : thenAnswer
        ? techThenLine(thenAnswer, view.timeZone)
        : undefined,
    state,
    picked: picked.includes(tech.id),
  }));
}

/** The row over the techs: who the offer goes to when nobody is picked by name. */
export interface EveryoneRow {
  title: string;
  line: string;
  /** null: nobody is free, so there is nothing to pick. */
  picked: boolean | null;
}

function everyoneRow(view: WhoView, who: Who): EveryoneRow | null {
  const { techs, isLoading, isAsking, isNow } = view;
  if (techs && techs.others.length < 2) return null;
  const row = (line: string) => ({ title: t("newJob.who.free"), line, picked: who === "free" });
  if (!techs) return row(t(isLoading ? "newJob.who.loading" : "newJob.who.everyone"));
  if (isAsking) return row(t("newJob.who.loading"));
  const free = freeOf(view);
  if (!free) return row(t("newJob.who.checkLater"));
  if (free.length > 0) return row(namesText(view, free.map(pickOf)));
  return {
    title: t(isNow ? "newJob.who.noneFree" : "newJob.who.noneFreeThen"),
    line: t("newJob.who.pickAnyway"),
    picked: null,
  };
}

/** The end of the card's band: what the choice does. */
function bandOf(view: WhoView, pick: WhoPick): { text: string; isWarning: boolean } | null {
  const calm = (text: string) => ({ text, isWarning: false });
  const picked = techsOfPick(view, pick);
  const busy = picked.find(({ id }) => stateOf(view, id) === "busy");
  // Two picked for now: the first to accept takes it, busy or not.
  if (busy && (!view.isNow || pick.who === "one")) {
    const key = view.isNow ? "newJob.band.busyNow" : "newJob.band.busyThen";
    return { text: t(key, { name: shortOf(view, busy) }), isWarning: true };
  }
  switch (pick.who) {
    case "one":
      return picked[0] ? calm(t("newJob.band.assign", { name: shortOf(view, picked[0]) })) : null;
    case "few":
      return picked.length > 0 ? calm(t("newJob.band.first")) : null;
    case "free":
      return (freeOf(view)?.length ?? 0) > 1 ? calm(t("newJob.band.first")) : null;
    case "me":
      return calm(t("newJob.band.self"));
    case "none":
      return calm(t("newJob.band.none"));
  }
}

export interface WhoCard {
  band: { text: string; isWarning: boolean } | null;
  everyone: EveryoneRow | null;
  rows: TechRow[];
  /** No tech but the caller. */
  isAlone: boolean;
  /** Me and Decide later. */
  others: { value: Who; label: string; picked: boolean }[];
}

/** The whole card; null without `job.assign`. */
export function whoCard(view: WhoView): WhoCard | null {
  if (!view.can.canAssign) return null;
  const pick = settledPick(view);
  const choice = (value: "me" | "none") => ({
    value,
    label: t(`newJob.who.${value}`),
    picked: pick.who === value,
  });
  return {
    band: bandOf(view, pick),
    everyone: everyoneRow(view, pick.who),
    rows: techRows(view, pickedIds(pick)),
    isAlone: view.techs?.others.length === 0,
    others: [...(view.can.canAccept ? [choice("me")] : []), choice("none")],
  };
}

/** The owner has to say who gets it: nobody is free, or the picked ones are not on screen (no board). */
export function isWhoMissing(view: WhoView): boolean {
  const pick = settledPick(view);
  if (pick.who === "free") return freeOf(view)?.length === 0;
  return (pick.who === "one" || pick.who === "few") && techsOfPick(view, pick).length === 0;
}

/** New job's one page (B1036): "Ask everyone free", "Send to Chris", "Ask Chris and Dana", "Ask all 3". */
export function askLabel(view: WhoView): string {
  const pick = settledPick(view);
  const ask = (techs: readonly PickedTech[]) =>
    t("newJob.page.ask", { names: namesText(view, techs) });
  if (pick.who === "free") {
    const free = freeOf(view);
    return free?.length === 1 ? ask(free.map(pickOf)) : t("newJob.page.askFree");
  }
  if (pick.who !== "few") return mainLabel(view);
  const picked = techsOfPick(view, pick);
  return picked.length > 2 ? t("newJob.page.askAll", { count: picked.length }) : ask(picked);
}

/** The main button: what the press does. */
export function mainLabel(view: WhoView): string {
  const pick = settledPick(view);
  const picked = techsOfPick(view, pick);
  switch (pick.who) {
    case "free": {
      const free = freeOf(view);
      if (free === null) return t("newJob.sendFree");
      return free.length === 1
        ? t("newJob.sendTo", { names: namesText(view, free.map(pickOf)) })
        : t("newJob.sendFreeCount", { count: free.length });
    }
    case "one":
      return picked[0]
        ? t("newJob.assignTo", { name: shortOf(view, picked[0]) })
        : t("newJob.create");
    case "few":
      return picked.length > 2
        ? t("newJob.sendCount", { count: picked.length })
        : t("newJob.sendTo", { names: namesText(view, picked) });
    case "me":
      return t("newJob.takeIt");
    case "none":
      return t("newJob.create");
  }
}
