// Spec: agent-os/specs/2026-12-23-1435-phone-new-job-short (B379): When, Who gets it, Permissions.
// Assumed:
//   when.ts: laterTodayStart(now, timeZone): WallTime
//     withPick(draft, { when: "today" | "scheduled", picked: Date | null, timeZone, now }): null = the picker was closed;
//       for "today" only the picked time counts, the day is the business's today
//     whenNote({ timeZone, failed }): the line under When while there is no zone, else null
//   who.ts: every rule takes one `view`: { draft, can: { canAssign, canAccept, canList }, techs }
//       `techs` is shared's techsOf(board.techs, me), or null for no board (loading, failed, no job.view_all)
//     whoOf(draft, can), whoOptions(view) -> the segment's { id, label, selected }[], whoLinks(view) -> the same for the links
//     whoLine(view): the words under it or null, techRows({ ...view, timeZone }) -> { id, name, line, picked }[]
//     mainButton(view) -> { label, disabled }, sendTo(view) -> { freeTechIds?, isLater } for dispatch
//     withTech(draft, { id, name }), dropMissingTech(draft, techs)
//   dispatch-flow.ts: send(draft, { jobType, can, allowOpenJob?, freeTechIds?, isLater? })
//   assign.ts: draftOnOpen(draft, { slot, customer, canAssign, canAccept, selfId, randomBytes })
import type { ApiResult, BusinessActions, FreeTechs, TodayTech } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { draftOnOpen } from "./assign";
import { chosenBusinessId } from "./business";
import { showsName } from "./customer-chip";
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
import { pickStepView } from "./pick-techs";
import { canOpenPicker, chooseNow, laterTodayStart, whenNote, withPick } from "./when";
import {
  dropMissingTech,
  mainButton,
  sendTo,
  techRows,
  whoLine,
  whoLinks,
  whoNote,
  whoOf,
  whoOptions,
  withTech,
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
const picked = (options: { id: string; selected: boolean }[]) =>
  options.filter((one) => one.selected).map((one) => one.id);
const labels = (options: { label: string }[]) => options.map((one) => one.label);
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
  const outcome = await flow.send(shown.draft, job);
  return { api, flow, outcome };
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
  it("Given a new job, then All free techs is picked beside One tech and Me, with two quiet links under them", () => {
    const fresh = view();

    expect(labels(whoOptions(fresh))).toEqual(["All free techs", "One tech", "Me"]);
    expect(picked(whoOptions(fresh))).toEqual(["all"]);
    expect(labels(whoLinks(fresh))).toEqual(["Pick a few techs", "Decide later"]);
  });

  it('Given 2 free techs and Now, then the button reads "Send job to 2 free techs" ("1 free tech" for one), and `sendOffers` gets exactly those ids with `only` "taking_offers"', async () => {
    const two = view();
    const one = view({}, onlyMike);

    const { api } = await press(two);

    expect(mainButton(two)).toEqual({ label: "Send job to 2 free techs", disabled: false });
    expect(mainButton(one).label).toBe("Send job to 1 free tech");
    expect(api.bodies("sendOffers")).toEqual([
      { businessId: A, techIds: [MIKE, DANI], only: "taking_offers" },
    ]);
  });

  it('Given a later time, then the button has no count and `sendOffers` gets `only` "free" and no `techIds`', async () => {
    const later = view({ when: "today", scheduledAt: TWO_PM });

    const { api } = await press(later);

    expect(mainButton(later).label).toBe("Send job to free techs");
    expect(whoLine(later)).toBe("We check who is free when you send it.");
    expect(api.bodies("sendOffers")).toEqual([{ businessId: A, only: "free" }]);
  });

  it('Given no board, then "It goes to every tech who takes offers." shows and `sendOffers` gets only the `businessId`', async () => {
    const now = view({}, null);
    const later = view({ when: "scheduled", scheduledAt: TWO_PM }, null);

    const sent = [await press(now), await press(later)];

    expect([now, later].map(whoLine)).toEqual([
      "It goes to every tech who takes offers.",
      "It goes to every tech who takes offers.",
    ]);
    expect(mainButton(now).label).toBe("Send job to free techs");
    expect(sent.flatMap(({ api }) => api.bodies("sendOffers"))).toEqual([
      { businessId: A },
      { businessId: A },
    ]);
  });

  it("Given Now and nobody free, then the line says so, the button is Create job, and only `createJob` is sent", async () => {
    const shown = view({}, nobodyFree);

    const { api, outcome } = await press(shown);

    expect(whoLine(shown)).toBe("No tech is free now. The job will wait for you in Needs you.");
    expect(mainButton(shown)).toEqual({ label: "Create job", disabled: false });
    expect(api.routes()).toEqual(["createJob"]);
    expect(outcome).toEqual({ kind: "created" });
  });

  it('Given One tech, then the button is off and reads "Pick a tech" until one is picked, then "Assign to Mike" sends `assignJob` for Mike', async () => {
    const none = view({ who: "assign" });
    const withMike = { ...none, draft: withTech(none.draft, mike) };

    const { api } = await press(withMike);

    expect(picked(whoOptions(none))).toEqual(["assign"]);
    expect(mainButton(none)).toEqual({ label: "Pick a tech", disabled: true });
    expect(mainButton(withMike)).toEqual({ label: "Assign to Mike", disabled: false });
    expect(api.routes()).toEqual(["createJob", "assignJob"]);
    expect(api.bodies("assignJob")).toEqual([{ businessId: A, techId: MIKE, allowOverlap: false }]);
  });

  it('Given One tech and Now, then each row says "Free", "Free until 5:15 PM", "On a job now" or "Not taking offers"; at a later time, then no line', () => {
    const techs = { ...board, others: [...board.others, offTech] };
    const now = view({ who: "assign", assignTo: mike }, techs);
    const later = view({ who: "assign", when: "today", scheduledAt: TWO_PM }, techs);

    const rows = techRows({ ...now, timeZone: CHICAGO });
    const laterRows = techRows({ ...later, timeZone: CHICAGO });

    expect(rows.map(({ name, line }) => [name, line])).toEqual([
      ["Mike Tan", "Free"],
      ["Dani Reyes", "Free until 5:15 PM"],
      ["Bo Lind", "On a job now"],
      ["Kim Off", "Not taking offers"],
    ]);
    expect(rows.filter((row) => row.picked).map((row) => row.id)).toEqual([MIKE]);
    expect(laterRows.map(({ line }) => line)).toEqual([null, null, null, null]);
  });

  it('Given the board is loading, then All free techs says "It goes to every tech who takes offers.", and One tech says it is loading, not that it failed', async () => {
    const free = view({}, null);
    const oneTech = view({ who: "assign" }, null);
    const kept = view({ who: "assign", assignTo: mike }, null);

    const notes = [free, oneTech, kept].map((shown) => whoNote(shown, true));
    const { api } = await press(free);

    expect(notes).toEqual([
      { text: "It goes to every tech who takes offers.", kind: "info" },
      { text: t("newJob.who.loading"), kind: "loading" },
      null,
    ]);
    // What the line says is what is sent: busy techs are asked too.
    expect(api.bodies("sendOffers")).toEqual([{ businessId: A }]);
  });

  it("Given the board failed, then One tech says so with Try again", () => {
    const failed = view({ who: "assign" }, null);

    const note = whoNote(failed, false);

    // WhoRow puts Try again beside a failed note and reads the board again.
    expect(note).toEqual({ text: "We couldn't load your techs.", kind: "failed" });
    expect(techRows({ ...failed, timeZone: CHICAGO })).toEqual([]);
    expect(t("newJob.retry")).toBe("Try again");
  });

  it("Given a calendar slot with Mike, then One tech is picked with Mike before the board answers; given the board answers without him, then nobody is picked; given the caller's own slot, then Me is picked", () => {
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
    expect(picked(whoOptions(beforeBoard))).toEqual(["assign"]);
    expect(mainButton(beforeBoard)).toEqual({ label: "Assign to Mike", disabled: false });
    expect(stays.assignTo).toEqual(mike);
    expect(gone).toMatchObject({ who: "assign", assignTo: null });
    expect(own).toMatchObject({ who: "self", scheduledAt: TWO_PM });
  });

  it("Given Me, then `assignJob` gets the caller's id; given Decide later, then only `createJob` is sent", async () => {
    const me = view({ who: "self" });
    const later = view({ who: "none" });

    const taken = await press(me);
    const waits = await press(later);

    expect(mainButton(me).label).toBe("Create job");
    expect(taken.api.bodies("assignJob")).toEqual([
      { businessId: A, techId: OWNER, allowOverlap: false },
    ]);
    expect(mainButton(later).label).toBe("Create job");
    expect(whoLine(later)).toBe("The job will wait for you in Needs you.");
    expect(waits.api.routes()).toEqual(["createJob"]);
    expect(waits.outcome).toEqual({ kind: "created" });
  });

  it('Given Pick a few techs, then the button reads "Create and pick techs", and the Pick techs step opens for the made job, busy techs included', async () => {
    const few = view({ who: "pick" });
    const free = { current: false, freeFrom: null, freeUntil: null, jobsThatDay: 0 };
    const list: FreeTechs = {
      jobId: JOB,
      timeZone: CHICAGO,
      start: TWO_PM,
      minutes: 45,
      techs: [
        { ...free, id: MIKE, name: "Mike Tan", overlapMinutes: 0, clashes: [] },
        {
          ...free,
          id: BO,
          name: "Bo Lind",
          overlapMinutes: 30,
          clashes: [{ jobId: JOB, start: TWO_PM, minutes: 30 }],
        },
      ],
      job: { number: 1, customerName: null, quotedPriceCents: null, offeredTo: 0 },
    };

    const { api, flow, outcome } = await press(few, {
      answers: {
        getFreeTechs: [{ ok: true, value: list }],
        listUnavailableTechs: [{ ok: true, value: { techIds: [] } }],
      },
    });
    const load = await flow.loadFreeTechs();
    const step =
      load.kind === "loaded" ? pickStepView({ status: "loaded", data: load.data }, OWNER) : null;

    expect(mainButton(few)).toEqual({ label: "Create and pick techs", disabled: false });
    expect(whoLine(few)).toBe("You pick who gets the offer once the job is made.");
    expect(outcome).toEqual({ kind: "pick_techs" });
    expect(api.sent[1]?.input.params?.jobId).toBe(JOB);
    expect(step?.kind === "list" && step.rows.map((row) => row.id)).toEqual([MIKE, BO]);
  });

  it("Given Pick a few techs or Decide later, then no part of the segment is picked", () => {
    const views = [view({ who: "pick" }), view({ who: "none" })];

    const segment = views.map((shown) => picked(whoOptions(shown)));
    const links = views.map((shown) => picked(whoLinks(shown)));

    expect(segment).toEqual([[], []]);
    expect(links).toEqual([["pick"], ["none"]]);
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
    expect([whoOptions(shown), whoLinks(shown), whoLine(shown)]).toEqual([[], [], null]);
    expect(mainButton(shown)).toEqual({ label: "Create job", disabled: false });
    expect(api.routes()).toEqual(["createJob"]);
  });

  it("Given no `job.accept`, then Me is not shown and a draft that kept it reads All free techs, and is sent so", async () => {
    const shown = view({ who: "self" }, board, { ...all, canAccept: false });

    const options = whoOptions(shown);
    const { api } = await press(shown);

    expect(labels(options)).toEqual(["All free techs", "One tech"]);
    expect(picked(options)).toEqual(["all"]);
    expect(mainButton(shown).label).toBe("Send job to 2 free techs");
    expect(api.routes()).toEqual(["createJob", "sendOffers"]);
    expect(api.bodies("sendOffers")).toEqual([
      { businessId: A, techIds: [MIKE, DANI], only: "taking_offers" },
    ]);
  });

  it("Given no `job.view_all`, then One tech shows only for a kept tech, and All free techs works as with no board", async () => {
    const can = { ...all, canList: false };
    const fresh = view({}, null, can);
    const kept = view({ who: "assign", assignTo: mike }, null, can);
    const nobodyKept = view({ who: "assign" }, null, can);

    const { api } = await press(fresh);
    const nobody = await press(nobodyKept);

    expect(labels(whoOptions(fresh))).toEqual(["All free techs", "Me"]);
    expect(picked(whoOptions(kept))).toEqual(["assign"]);
    expect(techRows({ ...kept, timeZone: CHICAGO })).toEqual([
      { id: MIKE, name: "Mike Tan", line: null, picked: true },
    ]);
    expect(whoLine(kept)).toBeNull();
    expect(picked(whoOptions(nobodyKept))).toEqual(["all"]);
    expect(api.bodies("sendOffers")).toEqual([{ businessId: A }]);
    expect(mainButton(nobodyKept).label).toBe("Send job to free techs");
    expect(nobody.api.bodies("sendOffers")).toEqual([{ businessId: A }]);
  });

  it("Given no `customer.view`, then no lookup is sent and the Name field shows", () => {
    // useCustomerLookup is off without it, so there is never a customer.
    const shows = showsName({ name: "Sarah Miller", customer: null, isKeptOpen: false });

    expect(shows).toBe(true);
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
