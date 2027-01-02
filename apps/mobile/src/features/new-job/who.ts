// Who gets it on New job (B79, B379, B858): the card's rows and words, what a press on a tech does, and the
// main button. Every rule takes one `view`. The API decides who may get the job; this only shows it.
// Specs: agent-os/specs/2026-12-15-0549-who-gets-it, 2026-12-23-2300-phone-who-is-free-later,
// 2026-12-27-1120-new-job-any-order
import {
  DEFAULT_LOCALE,
  formatTime,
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
import { offThroughText } from "../time-off";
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
  /** The business's, for the times by the names and on the button. */
  timeZone?: string | undefined;
  /** Who is free at the chosen time (B567). Left out, or null and not asking: not known. */
  later?: LaterTechs;
}

export interface LaterTechs {
  techs: TechFreeAt[] | null;
  isAsking: boolean;
}

/** What is done after create; a kept choice that can't be made reads as Everyone free. */
export function whoOf(draft: NewJobDraft, can: WhoCan): Who {
  if (!can.canAssign) return "none";
  if (draft.who === "self" && !can.canAccept) return "all";
  if (draft.who === "assign" && !draft.assignTo) return "all";
  // Pick a few techs of before (B79) kept no names.
  if (draft.who === "pick" && draft.offerTo.length === 0) return "all";
  return draft.who;
}

/** The techs the job goes to by name. */
export function pickedTechs(draft: NewJobDraft): readonly PickedTech[] {
  if (draft.who === "pick") return draft.offerTo;
  return draft.who === "assign" && draft.assignTo ? [draft.assignTo] : [];
}

/** One tech gets the job, more get the offer, none is Everyone free. */
export function withPicked(draft: NewJobDraft, picked: readonly PickedTech[]): NewJobDraft {
  const [first, ...rest] = picked;
  if (!first) return { ...draft, who: "all", assignTo: null, offerTo: [] };
  return rest.length === 0
    ? { ...draft, who: "assign", assignTo: first, offerTo: [] }
    : { ...draft, who: "pick", assignTo: null, offerTo: [...picked] };
}

/** Everyone free, Me or Decide later: nobody is picked by name. */
export const withWho = (draft: NewJobDraft, who: Who): NewJobDraft => ({
  ...withPicked(draft, []),
  who,
});

export const withTech = (draft: NewJobDraft, tech: PickedTech): NewJobDraft =>
  withPicked(draft, [tech]);

/** The board answered without a picked tech: they left, so they go. With no board all stay. */
export function dropMissingTech(draft: NewJobDraft, techs: Techs | null): NewJobDraft {
  const picked = pickedTechs(draft);
  if (!techs || picked.length === 0) return draft;
  const kept = picked.filter(({ id }) => techs.others.some((tech) => tech.id === id));
  return kept.length === picked.length ? draft : withPicked(draft, kept);
}

/** The board knows this moment only: a later job reads `later`. */
const isNow = (draft: NewJobDraft) => draft.when === "now";

const rowsAt = ({ draft, techs, later }: WhoView): TechAt[] =>
  techs ? techsAt(techs, isNow(draft) ? "now" : (later?.techs ?? null)) : [];

const stateOf = (view: WhoView, id: string): TechState =>
  rowsAt(view).find(({ tech }) => tech.id === id)?.state ?? "unknown";

const pickOf = (tech: TodayTech): PickedTech => ({ id: tech.id, name: personName(tech.name) });

/**
 * The draft with the choice that needs no press: the only tech when they may be free, or the caller when
 * there is no tech; and without the techs an offer can't go to. Read by the card, the button and the send, so they always say the same.
 */
export function settledDraft(view: WhoView): NewJobDraft {
  const { draft, can, techs } = view;
  const who = whoOf(draft, can);
  // An offer with a tech who is off is refused whole, so they are out for as long as they are off.
  if (who === "pick") {
    return withPicked(
      draft,
      draft.offerTo.filter(({ id }) => stateOf(view, id) !== "off"),
    );
  }
  if (who !== "all") return draft;
  if (techs?.others.length === 0) return withWho(draft, can.canAccept ? "self" : "none");
  const [only, ...others] = techs?.others ?? [];
  if (!only || others.length > 0) return withWho(draft, "all");
  const state = stateOf(view, only.id);
  return state === "free" || state === "unknown" ? withTech(draft, pickOf(only)) : draft;
}

/** A press on a tech's row. */
export function tapped(view: WhoView, tech: PickedTech): NewJobDraft {
  const picked = pickedTechs(settledDraft(view));
  return withPicked(
    view.draft,
    tapTech(picked, tech, (id) => stateOf(view, id) === "off"),
  );
}

/** Who gets the offer to everyone free, now or at the chosen time; null: not known. */
function freeOf({ draft, techs, later }: WhoView): TodayTech[] | null {
  if (!techs) return null;
  if (isNow(draft)) return techs.freeNow;
  return later?.techs ? freeThen(techs.others, later.techs) : null;
}

const isAskingLater = ({ draft, techs, later }: WhoView): boolean =>
  techs !== null && !isNow(draft) && later?.isAsking === true;

function freeText(freeUntil: string | null, timeZone: string, isNowFree = false): string {
  if (!freeUntil) return t(isNowFree ? "newJob.tech.freeNow" : "newJob.tech.free");
  const time = formatTime(freeUntil, { locale: DEFAULT_LOCALE, timeZone });
  return t("newJob.tech.freeUntil", { time });
}

/** "Free now", "Free until 5:15 PM", "On a job now", "Not taking offers". */
function techLine(tech: TodayTech, timeZone: string): string {
  if (tech.now) return t("newJob.tech.onJob");
  if (tech.offUntil) return offThroughText(tech.offUntil);
  if (!tech.available) return t("newJob.tech.off");
  return freeText(tech.freeUntil, timeZone, true);
}

/** The same at the chosen time: "Free", "Free until 5:15 PM", "Busy then", "Not taking offers". */
function techThenLine(then: TechFreeAt, timeZone: string): string {
  if (then.offUntil) return offThroughText(then.offUntil);
  if (!then.isFree) return t("whoTakesIt.busyThen");
  if (then.takesOffers === false) return t("newJob.tech.off");
  return freeText(then.freeUntil, timeZone);
}

export interface TechRow {
  tech: PickedTech;
  /** Their word at the chosen time; null: not known. */
  line: string | null;
  state: TechState;
  picked: boolean;
}

/** Every tech but the caller, free first; with no board, only the kept ones. */
export function techRows(view: WhoView): TechRow[] {
  const { draft, techs, timeZone } = view;
  const picked = pickedTechs(settledDraft(view));
  if (!techs) return picked.map((tech) => ({ tech, line: null, state: "unknown", picked: true }));
  const lineOf = ({ tech, thenAnswer }: TechAt) => {
    if (!timeZone) return null;
    if (isNow(draft)) return techLine(tech, timeZone);
    return thenAnswer && techThenLine(thenAnswer, timeZone);
  };
  return rowsAt(view).map((row) => ({
    tech: pickOf(row.tech),
    line: lineOf(row),
    state: row.state,
    picked: picked.some(({ id }) => id === row.tech.id),
  }));
}

/** "Mike", or "Chris W." when the team has two. */
const shortOf = ({ techs }: WhoView, { name }: PickedTech): string =>
  shortName(name, techs?.others.map((tech) => personName(tech.name)) ?? [name]);

/** "Mike, Dani and 2 more". */
function namesText(view: WhoView, all: readonly PickedTech[]): string {
  const [first = "", second = "", third = ""] = all.map((tech) => shortOf(view, tech));
  if (all.length < 2) return first;
  if (all.length === 2) return t("newJob.names.two", { first, second });
  return all.length === 3
    ? t("newJob.names.three", { first, second, third })
    : t("newJob.names.more", { first, second, count: all.length - 2 });
}

/** The row over the techs: who the offer goes to when nobody is picked by name. */
export interface EveryoneRow {
  title: string;
  line: string;
  /** null: nobody is free, so there is nothing to pick. */
  picked: boolean | null;
}

function everyoneRow(view: WhoView, isLoading: boolean): EveryoneRow | null {
  const { techs } = view;
  if (techs && techs.others.length < 2) return null;
  const title = t("newJob.who.all");
  const picked = whoOf(settledDraft(view), view.can) === "all";
  if (!techs) {
    return { title, line: t(isLoading ? "newJob.who.loading" : "newJob.who.everyone"), picked };
  }
  if (isAskingLater(view)) return { title, line: t("newJob.who.loading"), picked };
  const free = freeOf(view);
  if (!free) return { title, line: t("newJob.who.checkLater"), picked };
  if (free.length > 0) return { title, line: namesText(view, free.map(pickOf)), picked };
  return {
    title: t(isNow(view.draft) ? "newJob.who.noneFree" : "newJob.who.noneFreeThen"),
    line: t("newJob.who.pickAnyway"),
    picked: null,
  };
}

/** The end of the card's band: what the choice does. */
function bandOf(view: WhoView): { text: string; isWarning: boolean } | null {
  const draft = settledDraft(view);
  const [first] = pickedTechs(draft);
  const calm = (text: string) => ({ text, isWarning: false });
  const busy = pickedTechs(draft).find(({ id }) => stateOf(view, id) === "busy");
  // Two picked for now: the first to accept takes it, busy or not.
  if (busy && (!isNow(draft) || draft.who === "assign")) {
    const key = isNow(draft) ? "newJob.band.busyNow" : "newJob.band.busyThen";
    return { text: t(key, { name: shortOf(view, busy) }), isWarning: true };
  }
  switch (whoOf(draft, view.can)) {
    case "assign":
      return first ? calm(t("newJob.band.assign", { name: shortOf(view, first) })) : null;
    case "pick":
      return calm(t("newJob.band.first"));
    case "all":
      return (freeOf(view)?.length ?? 0) > 1 ? calm(t("newJob.band.first")) : null;
    case "self":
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

function everyoneGoes(view: WhoView, isLoading: boolean) {
  const everyone = everyoneRow(view, isLoading);
  if (everyone && everyone.picked !== null) {
    return { title: t("newJob.goes.everyone"), line: everyone.line, isWarning: false };
  }
  // The only tech has no row of everyone, and is not free: else they would be picked.
  const title = t(isNow(view.draft) ? "newJob.who.noneFree" : "newJob.who.noneFreeThen");
  return { title, line: t("newJob.goes.pick"), isWarning: true };
}

/** One line in the new look (B956): who goes, and why they can or what is in the way; null without `job.assign`. */
export function whoGoes(
  view: WhoView,
  isLoading: boolean,
): { title: string; line: string; isWarning: boolean } | null {
  if (!view.can.canAssign) return null;
  const draft = settledDraft(view);
  const band = bandOf(view);
  const isWarning = band?.isWarning ?? false;
  const bandText = band?.text ?? "";
  switch (whoOf(draft, view.can)) {
    case "assign": {
      const [tech] = pickedTechs(draft);
      const state = techRows(view).find(({ picked }) => picked)?.line;
      const name = tech ? shortOf(view, tech) : "";
      return {
        title: t("newJob.goes.one", { name }),
        line: isWarning ? bandText : (state ?? bandText),
        isWarning,
      };
    }
    case "pick":
      return {
        title: t("newJob.goes.asked", { names: namesText(view, pickedTechs(draft)) }),
        line: bandText,
        isWarning,
      };
    case "all":
      return everyoneGoes(view, isLoading);
    case "self":
      return { title: t("newJob.goes.self"), line: bandText, isWarning };
    case "none":
      return { title: t("newJob.goes.none"), line: bandText, isWarning };
  }
}

/** The whole card; null without `job.assign`. */
export function whoCard(view: WhoView, isLoading: boolean): WhoCard | null {
  const { can, techs } = view;
  if (!can.canAssign) return null;
  const who = whoOf(settledDraft(view), can);
  const choice = (value: Who, label: string) => ({ value, label, picked: who === value });
  return {
    band: bandOf(view),
    everyone: everyoneRow(view, isLoading),
    rows: techRows(view),
    isAlone: techs?.others.length === 0,
    others: [
      ...(can.canAccept ? [choice("self", t("newJob.who.self"))] : []),
      choice("none", t("newJob.who.none")),
    ],
  };
}

/** Nobody is free and nobody is picked: the owner has to say who gets it. */
export function isWhoMissing(view: WhoView): boolean {
  if (whoOf(settledDraft(view), view.can) !== "all") return false;
  return freeOf(view)?.length === 0;
}

/** "Assign to Mike", with the time of a job for later today. */
function assignLabel(view: WhoView, tech: PickedTech): string {
  const { draft, timeZone } = view;
  const name = shortOf(view, tech);
  if (draft.when !== "today" || !draft.scheduledAt || !timeZone)
    return t("newJob.assignTo", { name });
  const time = formatTime(draft.scheduledAt, { locale: DEFAULT_LOCALE, timeZone });
  return t("newJob.assignToAt", { name, time });
}

/** The main button: what the press does. */
export function mainButton(view: WhoView): { label: string; disabled: boolean } {
  const draft = settledDraft(view);
  const picked = pickedTechs(draft);
  const button = (label: string) => ({ label, disabled: false });
  switch (whoOf(draft, view.can)) {
    case "all": {
      const free = freeOf(view);
      if (free === null) return button(t("newJob.sendFree"));
      if (free.length === 0) return { label: t("newJob.next.who"), disabled: true };
      return button(
        free.length === 1
          ? t("newJob.sendTo", { names: namesText(view, free.map(pickOf)) })
          : t("newJob.sendFreeCount", { count: free.length }),
      );
    }
    case "assign":
      return button(picked[0] ? assignLabel(view, picked[0]) : t("newJob.create"));
    case "pick":
      return button(
        picked.length > 2
          ? t("newJob.sendCount", { count: picked.length })
          : t("newJob.sendTo", { names: namesText(view, picked) }),
      );
    case "self":
      return button(t("newJob.takeIt"));
    case "none":
      return button(t("newJob.create"));
  }
}

/** The button while it is on its way: to whom. */
export function sendingLabel(view: WhoView): string {
  const draft = settledDraft(view);
  const mode = whoOf(draft, view.can);
  if (mode === "self" || mode === "none") return t("working.creating");
  const picked = mode === "all" ? freeOf(view)?.map(pickOf) : pickedTechs(draft);
  if (!picked || picked.length === 0) return t("working.sending");
  return picked.length > 2
    ? t("newJob.sendingCount", { count: picked.length })
    : t("newJob.sendingTo", { names: namesText(view, picked) });
}

/** What Everyone free sends, for `offerTo`: the ones the button counted; not known, whom the API finds. */
export function sendTo(view: WhoView): { freeTechIds?: string[]; isLater: boolean } {
  const isLater = view.techs !== null && !isNow(view.draft);
  const free = freeOf(view);
  return free ? { freeTechIds: free.map(({ id }) => id), isLater } : { isLater };
}

/** One choice of who goes, in a row of tiles (B1000). */
export interface WhoTile {
  id: string;
  title: string;
  line: string;
  /** In place of letters: everyone, or nobody yet. */
  icon?: "users" | "clock";
  isFree: boolean;
  picked: boolean;
  /** What a press picks. */
  pick: { tech: PickedTech } | { who: Who };
}

/** Everyone free, each tech, You and Later; null without `job.assign`. */
export function whoTiles(view: WhoView, isLoading: boolean): WhoTile[] | null {
  const card = whoCard(view, isLoading);
  if (!card) return null;
  const { everyone, rows, others } = card;
  const choice = (one: Omit<WhoTile, "id" | "pick">, who: Who): WhoTile => ({
    ...one,
    id: who,
    pick: { who },
  });
  const self = others.find(({ value }) => value === "self");
  const none = others.find(({ value }) => value === "none");
  return [
    ...(everyone && everyone.picked !== null
      ? [
          choice(
            {
              title: everyone.title,
              line: everyone.line,
              icon: "users",
              isFree: false,
              picked: everyone.picked,
            },
            "all",
          ),
        ]
      : []),
    ...rows.map(({ tech, line, state, picked }) => ({
      id: tech.id,
      title: shortOf(view, tech),
      line: line ?? "",
      isFree: state === "free",
      picked,
      pick: { tech },
    })),
    ...(self
      ? [
          choice(
            {
              title: t("newJob.goes.you"),
              line: t("newJob.band.self"),
              isFree: false,
              picked: self.picked,
            },
            "self",
          ),
        ]
      : []),
    choice(
      {
        title: t("newJob.goes.later"),
        line: t(view.techs?.others.length === 0 ? "day.notTakenYet" : "newJob.goes.none"),
        icon: "clock",
        isFree: false,
        picked: none?.picked ?? false,
      },
      "none",
    ),
  ];
}

/** Under the tiles: what is in the way, like "Chris is busy now"; null: nothing. */
export function whoWarning(view: WhoView, isLoading: boolean): string | null {
  const goes = whoGoes(view, isLoading);
  if (!goes?.isWarning) return null;
  return whoOf(settledDraft(view), view.can) === "all" ? goes.title : goes.line;
}
