// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379): When, Who gets it, Permissions.
// Assumed:
//   when.ts: laterTodayStart(now, timeZone): WallTime
//     withPick(draft, { when: "today" | "scheduled", picked: Date | null, timeZone, now }): null = the picker was closed;
//       for "today" only the picked time counts, the day is the business's today
//     whenNote({ timeZone, failed }): the line under When while there is no zone, else null
//   who.ts: every rule takes one `view`: { draft, can: { canAssign, canAccept, canList }, techs }
//       `techs` is shared's techsOf(board.techs, me), or null for no board (loading, failed, no job.view_all)
//     whoCard(view, isLoading): the card's band, rows and choices (2026-12-27-1120-new-job-any-order, B858)
//     mainButton(view) -> { label, disabled }, sendTo(view) -> { freeTechIds?, isLater } for dispatch
//   dispatch-flow.ts: send(draft, { jobType, can, allowOpenJob?, freeTechIds?, isLater? })
//   assign.ts: draftOnOpen(draft, { slot, customer, canAssign, canAccept, selfId, randomBytes })
import type { ApiResult, BusinessActions, TechFreeAt, TodayTech } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { draftOnOpen } from "./assign";
import { chosenBusinessId } from "./business";
import { createDispatchFlow } from "./dispatch-flow";
import { createDraftStore } from "./draft-store";
import {
  A,
  assigned,
  B,
  BO,
  board,
  CHICAGO,
  created,
  DANI,
  fakeCall,
  filled,
  JOB,
  lockout,
  MIKE,
  memoryStorage,
  NOW,
  nobodyFree,
  OWNER,
  offered,
  offTech,
  onlyMike,
  TWO_PM,
} from "./fake-new-job";
import { emptyDraft, formProblems, type NewJobDraft, toCreateBody } from "./form";
import { canOpenPicker, chooseNow, laterTodayStart, whenNote, withPick } from "./when";
import {
  dropMissingTech,
  isWhoMissing,
  mainButton,
  pickedTechs,
  sendTo,
  settledDraft,
  tapped,
  techRows,
  whoCard,
  whoOf,
  withWho,
} from "./who";
import { newJobZoneOptions } from "./zone-read";

const all = { canAssign: true, canAccept: true, canList: true };
type Techs = { others: TodayTech[]; freeNow: TodayTech[] };
const mike = { id: MIKE, name: "Mike Tan" };
const view = (parts: Partial<NewJobDraft> = {}, techs: Techs | null = board, can = all) => ({
  draft: filled(parts),
  can,
  techs,
});
const dani = { id: DANI, name: "Dani Reyes" };
const bo = { id: BO, name: "Bo Lind" };
const kim = { id: offTech.id, name: "Kim Off" };
type View = ReturnType<typeof view>;
const cardOf = (shown: View) => whoCard(shown, false);
const bandOf = (shown: View) => cardOf(shown)?.band ?? null;
/** The names whose rows are picked. */
const picked = (shown: View) =>
  techRows(shown).flatMap((row) => (row.picked ? [row.tech.name] : []));
/** Presses these rows, one after the other. */
const tapAll = (shown: View, ...techs: { id: string; name: string }[]): View =>
  techs.reduce((now, tech) => ({ ...now, draft: tapped(now, tech) }), shown);
const bodyOf = (draft: NewJobDraft) => toCreateBody(draft, { businessId: A, jobType: lockout });

/** Presses the main button; gives what was sent. */
async function press(
  shown: ReturnType<typeof view>,
  { businessId = A, answers = {} as Record<string, ApiResult<unknown>[]> } = {},
) {
  const api = fakeCall({
    createJob: [created],
    sendOffers: [offered(1)],
    assignJob: [assigned],
    ...answers,
  });
  const flow = createDispatchFlow({
    call: api.call,
    newKey: () => "key",
    businessId,
    selfId: OWNER,
  });
  const job = { jobType: lockout, can: shown.can, ...sendTo(shown) };
  const outcome = await flow.send(settledDraft(shown), job);
  return { api, outcome };
}

describe("When", () => {
  const later = { when: "today", timeZone: CHICAGO, now: NOW } as const;

  it("Given Now, then no `scheduledAt` is sent, even after a time was picked", () => {
    const pickedTime = withPick(filled(), { ...later, picked: new Date(2026, 11, 15, 14, 0) });

    const now = chooseNow(pickedTime);

    expect(bodyOf(pickedTime).scheduledAt).toBe(TWO_PM);
    expect(bodyOf(now)).not.toHaveProperty("scheduledAt");
  });

  it("Given Later today and 2:00 PM for a Chicago business on a phone in New York, then `scheduledAt` is 2:00 PM of the business's today in UTC", () => {
    // The picker's Date only carries wall-clock fields; a time picker's day may be any day.
    const draft = withPick(filled(), { ...later, picked: new Date(2026, 11, 20, 14, 0) });

    expect(draft).toMatchObject({ when: "today", scheduledAt: TWO_PM });
    expect(bodyOf(draft).scheduledAt).toBe(TWO_PM);
  });

  it("Given Later today at 11:52 PM in the business, then the picker starts at 11:45 PM the same day", () => {
    const lateEvening = new Date("2026-12-16T05:52:00.000Z");

    const start = laterTodayStart(lateEvening, CHICAGO);

    expect(start).toEqual({ day: "2026-12-15", minute: 23 * 60 + 45 });
    expect(laterTodayStart(NOW, CHICAGO)).toEqual({ day: "2026-12-15", minute: 9 * 60 + 15 });
  });

  it("Given Later today, when the picker is closed without a pick, then When is what it was", () => {
    const now = filled();
    const aDay = filled({ when: "scheduled", scheduledAt: "2026-12-18T20:00:00.000Z" });

    const after = [now, aDay].map((draft) => withPick(draft, { ...later, picked: null }));

    expect(after).toEqual([now, aDay]);
  });

  it("Given Pick a day, then the day and time are sent as UTC of the business's zone", () => {
    const pick = { ...later, when: "scheduled", picked: new Date(2026, 11, 18, 9, 30) } as const;

    const draft = withPick(filled(), pick);

    expect(draft.when).toBe("scheduled");
    expect(bodyOf(draft).scheduledAt).toBe("2026-12-18T15:30:00.000Z");
  });

  it('Given a time that has passed, or a Later today draft from yesterday, then "Pick a time later than now" shows and nothing is sent', () => {
    const passed = withPick(filled(), { ...later, picked: new Date(2026, 11, 15, 9, 0) });
    const yesterday = filled({ when: "today", scheduledAt: "2026-12-14T23:00:00.000Z" });
    const noTime = filled({ when: "today", scheduledAt: null });

    const problems = [passed, yesterday, noTime].map(
      (draft) => formProblems(draft, lockout, NOW).scheduledAt,
    );

    expect(problems).toEqual(["scheduledPast", "scheduledPast", "required"]);
    expect(t("newJob.problem.scheduledPast")).toBe("Pick a time later than now");
  });

  it("Given the time zone is loading or failed, then neither picker opens, the note says why, and Now still works", () => {
    const loading = whenNote({ timeZone: undefined, failed: false });
    const failed = whenNote({ timeZone: undefined, failed: true });

    expect(canOpenPicker(undefined)).toBe(false);
    expect(loading).toBe(t("newJob.zoneLoading"));
    expect(failed).toBe("Couldn't get the business time zone. Now still works.");
    expect(whenNote({ timeZone: CHICAGO, failed: false })).toBeNull();
    expect(formProblems(chooseNow(filled()), lockout, NOW)).toEqual({});
  });
});

describe("Who gets it", () => {
  const withKim = { ...board, others: [offTech, ...board.others] };

  it("Given a new job, then Everyone free is picked with their names, over each tech, Me and Decide later", () => {
    const card = cardOf(view());

    expect(card?.everyone).toEqual({ title: "Everyone free", line: "Mike and Dani", picked: true });
    expect(card?.rows.map(({ tech }) => tech.name)).toEqual(["Mike Tan", "Dani Reyes", "Bo Lind"]);
    expect(card?.others.map(({ label }) => label)).toEqual(["I'll do it", "Decide later"]);
    expect(card?.band).toEqual({ text: "First to accept takes it", isWarning: false });
  });

  it("Given techs, then free ones are first, then busy, then off, each with their status", () => {
    const rows = techRows({ ...view({}, withKim), timeZone: CHICAGO });

    expect(rows.map(({ tech, line, state }) => [tech.name, line, state])).toEqual([
      ["Mike Tan", "Free now", "free"],
      ["Dani Reyes", "Free until 5:15 PM", "free"],
      ["Bo Lind", "On a job now", "busy"],
      ["Kim Off", "Not taking offers", "off"],
    ]);
  });

  it('Given 2 free techs and Now, then the button reads "Send to 2 free techs", and `sendOffers` gets exactly those ids with `only` "taking_offers"', async () => {
    const shown = view();

    const { api } = await press(shown);

    expect(mainButton(shown)).toEqual({ label: "Send to 2 free techs", disabled: false });
    expect(api.bodies("sendOffers")).toEqual([
      { businessId: A, techIds: [MIKE, DANI], only: "taking_offers" },
    ]);
  });

  it('Given a later time nobody was asked about, then the button has no count and `sendOffers` gets `only` "free" and no `techIds`', async () => {
    const later = view({ when: "today", scheduledAt: TWO_PM });

    const { api } = await press(later);

    expect(mainButton(later).label).toBe("Send to free techs");
    expect(cardOf(later)?.everyone?.line).toBe("We check who is free when you send it.");
    expect(api.bodies("sendOffers")).toEqual([{ businessId: A, only: "free" }]);
  });

  it('Given no board, then "It goes to every tech who takes offers." shows and `sendOffers` gets only the `businessId`; while it loads it says so', async () => {
    const now = view({}, null);
    const later = view({ when: "scheduled", scheduledAt: TWO_PM }, null);

    const sent = [await press(now), await press(later)];

    expect([now, later].map((shown) => cardOf(shown)?.everyone?.line)).toEqual([
      "It goes to every tech who takes offers.",
      "It goes to every tech who takes offers.",
    ]);
    expect(whoCard(now, true)?.everyone?.line).toBe(t("newJob.who.loading"));
    expect(mainButton(now).label).toBe("Send to free techs");
    expect(sent.flatMap(({ api }) => api.bodies("sendOffers"))).toEqual([
      { businessId: A },
      { businessId: A },
    ]);
  });

  it("Given one tech is pressed, then the job goes straight to them; given a second, then both get the offer; given the last one off again, then Everyone free", async () => {
    const one = tapAll(view(), mike);
    const two = tapAll(one, bo);
    const none = tapAll(two, mike, bo);

    const assign = await press(one);
    const offers = await press(two);

    expect(mainButton(one)).toEqual({ label: "Send to Mike", disabled: false });
    expect(bandOf(one)?.text).toBe("Goes straight to Mike");
    expect(assign.api.routes()).toEqual(["createJob", "assignJob"]);
    expect(assign.api.bodies("assignJob")).toEqual([
      { businessId: A, techId: MIKE, allowOverlap: false },
    ]);
    expect(mainButton(two).label).toBe("Send to Mike and Bo");
    expect(bandOf(two)?.text).toBe("First to accept takes it");
    // Busy Bo too: the owner picked them by name.
    expect(offers.api.bodies("sendOffers")).toEqual([{ businessId: A, techIds: [MIKE, BO] }]);
    expect(mainButton(tapAll(two, dani)).label).toBe("Send to 3 techs");
    expect(cardOf(none)?.everyone?.picked).toBe(true);
  });

  it("Given a tech who takes no offers, when pressed, then they are alone; when another is pressed after, then they go", () => {
    const shown = tapAll(view({}, withKim), mike, dani, kim);

    expect(picked(shown)).toEqual(["Kim Off"]);
    expect(picked(tapAll(shown, mike))).toEqual(["Mike Tan"]);
  });

  it("Given one tech who is free, then they are picked from the start; given that tech is busy, then nobody is and the button asks who gets it", async () => {
    const free = view({}, onlyMike);
    const busy = view({}, nobodyFree);

    const { api } = await press(free);

    expect(picked(free)).toEqual(["Mike Tan"]);
    expect(cardOf(free)?.everyone).toBeNull();
    expect(api.bodies("assignJob")).toEqual([{ businessId: A, techId: MIKE, allowOverlap: false }]);
    expect(picked(busy)).toEqual([]);
    expect(isWhoMissing(busy)).toBe(true);
    expect(mainButton(busy)).toEqual({ label: "Next: who gets it?", disabled: true });
  });

  it("Given no tech but the caller, then the caller is picked; without `job.accept`, Decide later", () => {
    const nobody = { others: [], freeNow: [] };

    const alone = view({}, nobody);
    const office = view({}, nobody, { ...all, canAccept: false });

    expect(cardOf(alone)).toMatchObject({ isAlone: true, everyone: null, rows: [] });
    expect(mainButton(alone).label).toBe("Take it myself");
    expect(bandOf(office)?.text).toBe("Stays under Needs a tech");
  });

  it("Given nobody of two is free, then the card says so and can't be sent, and a busy one can be picked with a warning", () => {
    const [, second] = board.others;
    if (!second) throw new Error("the board has three");
    const busyDani = { ...second, now: nobodyFree.others[0]?.now ?? null };
    const shown = view({}, { others: [...nobodyFree.others, busyDani], freeNow: [] });

    const anyway = tapAll(shown, bo);

    expect(cardOf(shown)?.everyone).toMatchObject({ title: "Nobody is free now", picked: null });
    expect(isWhoMissing(shown)).toBe(true);
    expect(bandOf(anyway)).toEqual({ text: "Bo is busy now", isWarning: true });
    expect(isWhoMissing(anyway)).toBe(false);
  });

  it("Given two picked techs, when one is busy at the new time, then the band says so; when one is off then, then only the other gets it", () => {
    const free = { isFree: true, freeUntil: null, takesOffers: true };
    const two = tapAll(view(), mike, dani);
    const then = (parts: Partial<TechFreeAt>) => ({
      ...two,
      draft: { ...two.draft, when: "today" as const },
      later: {
        isAsking: false,
        techs: [
          { ...free, techId: MIKE },
          { ...free, techId: DANI, ...parts },
        ],
      },
    });
    const busy = then({ isFree: false });
    const off = then({ takesOffers: false });

    expect(bandOf(busy)).toEqual({ text: "Dani is busy then", isWarning: true });
    expect(mainButton(busy).label).toBe("Send to Mike and Dani");
    expect(mainButton(off).label).toBe("Send to Mike");
    expect(settledDraft(off)).toMatchObject({ who: "assign", assignTo: mike });
  });

  it('Given two techs called Chris, then the button says "Chris W." and "Chris B."', () => {
    const [first, second] = board.others;
    if (!first || !second) throw new Error("the board has three");
    const chris = [
      { ...first, name: "Chris Wu" },
      { ...second, name: "Chris Bell" },
    ];
    const shown = view({}, { others: chris, freeNow: chris });

    const one = tapAll(shown, { id: first.id, name: "Chris Wu" });
    const two = tapAll(one, { id: second.id, name: "Chris Bell" });

    expect(mainButton(one).label).toBe("Send to Chris W.");
    expect(mainButton(two).label).toBe("Send to Chris W. and Chris B.");
  });

  it("Given a calendar slot with Mike, then he is picked before the board answers; given the board answers without him, then he goes; given the caller's own slot, then Me is picked", () => {
    const slot = { businessId: A, scheduledAt: TWO_PM, techId: MIKE, techName: "Mike Tan" };
    const open = { canAssign: true, canAccept: true, selfId: OWNER };

    const draft = draftOnOpen(filled(), { ...open, slot });
    const stays = dropMissingTech(draft, board);
    const gone = dropMissingTech(draft, nobodyFree);
    const own = draftOnOpen(filled(), {
      ...open,
      slot: { ...slot, techId: OWNER, techName: "Olive Owner" },
    });

    const beforeBoard = { draft: dropMissingTech(draft, null), can: all, techs: null };
    expect(picked(beforeBoard)).toEqual(["Mike Tan"]);
    expect(mainButton(beforeBoard)).toEqual({ label: "Send to Mike", disabled: false });
    expect(stays.assignTo).toEqual(mike);
    expect(pickedTechs(gone)).toEqual([]);
    expect(own).toMatchObject({ who: "self", scheduledAt: TWO_PM });
  });

  it("Given Me, then `assignJob` gets the caller's id; given Decide later, then only `createJob` is sent", async () => {
    const me = view({ who: "self" });
    const later = view({ who: "none" }, nobodyFree);

    const taken = await press(me);
    const waits = await press(later);

    expect(mainButton(me).label).toBe("Take it myself");
    expect(bandOf(me)?.text).toBe("Goes to your jobs");
    expect(taken.api.bodies("assignJob")).toEqual([
      { businessId: A, techId: OWNER, allowOverlap: false },
    ]);
    expect(mainButton(later)).toEqual({ label: "Create job", disabled: false });
    expect(waits.api.routes()).toEqual(["createJob"]);
    expect(waits.outcome).toEqual({ kind: "created" });
  });
});

describe("Permissions", () => {
  it("Given no `job.create` in any business, then the form does not show", () => {
    const businesses: BusinessActions = { [A]: ["customer.view"], [B]: ["job.assign"] };

    const chosen = chosenBusinessId(businesses, { fixed: A, lastUsed: B });

    expect(chosen).toBeNull();
  });

  it("Given no `job.assign`, then there is no Who gets it, the button is Create job and only `createJob` is sent; a kept tech or choice is dropped", async () => {
    const can = { ...all, canAssign: false };
    const kept = filled({ who: "assign", assignTo: mike });

    const draft = draftOnOpen(kept, { canAssign: false, selfId: OWNER });
    const shown = { draft, can, techs: null };
    const { api } = await press(shown);

    expect(draft.assignTo).toBeNull();
    expect(draftOnOpen(filled({ who: "pick" }), { canAssign: false, selfId: OWNER }).who).toBe(
      "all",
    );
    expect(whoOf(withWho(draft, "self"), can)).toBe("none");
    expect(cardOf(shown)).toBeNull();
    expect(mainButton(shown)).toEqual({ label: "Create job", disabled: false });
    expect(api.routes()).toEqual(["createJob"]);
  });

  it("Given no `job.accept`, then Me is not shown and a draft that kept it reads Everyone free, and is sent so", async () => {
    const shown = view({ who: "self" }, board, { ...all, canAccept: false });

    const card = cardOf(shown);
    const { api } = await press(shown);

    expect(card?.others.map(({ value }) => value)).toEqual(["none"]);
    expect(card?.everyone?.picked).toBe(true);
    expect(mainButton(shown).label).toBe("Send to 2 free techs");
    expect(api.routes()).toEqual(["createJob", "sendOffers"]);
    expect(api.bodies("sendOffers")).toEqual([
      { businessId: A, techIds: [MIKE, DANI], only: "taking_offers" },
    ]);
  });

  it("Given no `job.view_all`, then only a kept tech has a row, and Everyone free works as with no board", async () => {
    const can = { ...all, canList: false };
    const fresh = view({}, null, can);
    const kept = view({ who: "assign", assignTo: mike }, null, can);

    const { api } = await press(fresh);

    expect(cardOf(fresh)?.rows).toEqual([]);
    expect(cardOf(kept)?.rows).toEqual([
      { tech: mike, short: "Mike", line: null, state: "unknown", picked: true },
    ]);
    expect(api.bodies("sendOffers")).toEqual([{ businessId: A }]);
  });

  it("Given businesses A and B, when the job is for B, then its draft, board, lookup, offers and assign are B's", async () => {
    const storage = memoryStorage();
    await createDraftStore(storage, OWNER, A).save(filled({ notes: "For A" }));

    const draftOfB = await createDraftStore(storage, OWNER, B).load();
    const offers = await press(view(), { businessId: B });
    const assign = await press(view({ who: "self" }), { businessId: B });

    expect(draftOfB).toBeNull();
    expect(newJobZoneOptions(B).queryKey).toContain(B);
    expect(offers.api.bodies("createJob")[0]?.businessId).toBe(B);
    expect(offers.api.bodies("sendOffers")[0]).toEqual({
      businessId: B,
      techIds: [MIKE, DANI],
      only: "taking_offers",
    });
    expect(assign.api.bodies("assignJob")[0]?.businessId).toBe(B);
    expect(emptyDraft(JOB).who).toBe("all");
  });
});
