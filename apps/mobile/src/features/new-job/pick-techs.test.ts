// Spec: agent-os/specs/2026-12-15-0549-who-gets-it (Pick techs). Logic of the Pick techs step.
import type { ApiResult, FreeTechs, JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createDispatchFlow } from "./dispatch-flow";
import { emptyDraft } from "./form";
import { pickButton, pickRows, pickStepView, tapRow } from "./pick-techs";
import { withWho } from "./who";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const BUSINESS_B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = "0193b6a0-7c00-7000-8000-0000000000a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const CLASH_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const OUTLET = "0193b6a0-7c00-7000-8000-0000000000e1";
const outletRepair: JobType = {
  id: OUTLET,
  key: "outlet_repair",
  name: "Outlet repair",
  icon: "outlet",
  durationMinutes: 60,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
};
const JOB_TYPE = {
  jobType: outletRepair,
  can: { canAssign: true, canAccept: true, canList: true },
};

const tech = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  clashes: [],
  ...extra,
});

// Mike's clash ends 3:30 PM in New York (20:30Z).
const list: FreeTechs = {
  jobId: JOB,
  timeZone: "America/New_York",
  start: "2026-12-11T19:30:00.000Z",
  minutes: 60,
  techs: [
    tech(OWNER, "Olive"),
    tech(DANI, "Dani"),
    tech(MIKE, "Mike", {
      overlapMinutes: 30,
      clashes: [{ jobId: CLASH_JOB, start: "2026-12-11T19:30:00.000Z", minutes: 60 }],
    }),
  ], // B228: the web drawer's header; the app does not show it.
  job: { number: 1852, customerName: null, quotedPriceCents: null, offeredTo: 0 },
};

const ok = (value: unknown): ApiResult<unknown> => ({ ok: true, value });
const fail = (status: number, code: string, message = code): ApiResult<unknown> => ({
  ok: false,
  status,
  error: { code, message },
});
const offline: ApiResult<unknown> = {
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
};
const created = ok({ job: { id: JOB }, customer: null });
const offers = (n: number) =>
  ok({ job: { id: JOB }, offers: Array.from({ length: n }, () => ({})) });

interface Sent {
  route: string;
  input: { params?: unknown; query?: Record<string, unknown>; body?: Record<string, unknown> };
}
function fakeCall(answers: Record<string, ApiResult<unknown>[]>) {
  const sent: Sent[] = [];
  const call = async (route: { id: string }, input: Sent["input"]) => {
    sent.push({ route: route.id, input });
    const next = answers[route.id]?.shift();
    if (!next) throw new Error(`no answer queued for ${route.id}`);
    return next;
  };
  return { call, sent, routes: () => sent.map((s) => s.route) };
}
const sentTo = (fake: ReturnType<typeof fakeCall>, route: string) =>
  fake.sent.find((s) => s.route === route);
/** `listUnavailableTechs` answers no one (B149), for tests about the free techs only. */
const noneUnavailable = { listUnavailableTechs: [ok({ techIds: [] })] };
const draft = {
  ...withWho(emptyDraft(JOB), "pick"),
  phone: "555-123-4567",
  street: "1 Main St",
  jobTypeId: OUTLET,
};
const flowOf = (fake: ReturnType<typeof fakeCall>, businessId = BUSINESS) =>
  createDispatchFlow({ call: fake.call as never, newKey: () => "key", businessId, selfId: OWNER });

describe("Pick techs", () => {
  it("Given Pick techs, when the owner taps Send job, then Create job is sent, then the Pick techs step loads `getFreeTechs` for the new job", async () => {
    const fake = fakeCall({ createJob: [created], getFreeTechs: [ok(list)], ...noneUnavailable });
    const flow = flowOf(fake);

    const outcome = await flow.send(draft, JOB_TYPE);
    await flow.loadFreeTechs();

    expect(outcome).toEqual({ kind: "pick_techs" });
    expect(fake.routes().filter((route) => route !== "listUnavailableTechs")).toEqual([
      "createJob",
      "getFreeTechs",
    ]);
    expect(sentTo(fake, "getFreeTechs")?.input.params).toEqual({ jobId: JOB });
    expect(sentTo(fake, "getFreeTechs")?.input.query).toEqual({ businessId: BUSINESS });
  });

  it('Given the answer lists the owner, Dani (free) and Mike (one clash ending 3:30 PM), when the list shows, then only Dani "Free now" and Mike "On a job · done about 3:30" are rows, none ticked, and the button is off', () => {
    const rows = pickRows(list, { selfId: OWNER, scheduled: false });

    expect(rows).toEqual([
      { id: DANI, name: "Dani", detail: "Free now" },
      { id: MIKE, name: "Mike", detail: "On a job · done about 3:30" },
    ]);
    expect(pickButton([])).toEqual({ label: "Send to 0 techs", disabled: true });
  });

  // Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624)
  it("Given a tech who is off on the job's day, then the row says until when, comes last and can't be ticked", () => {
    const [olive, dani, mike] = list.techs;
    const techs = [olive, { ...dani, offUntil: "2026-12-28" }, mike] as FreeTechs["techs"];

    const rows = pickRows({ ...list, techs }, { selfId: OWNER, scheduled: true });

    expect(rows.map(({ name, detail }) => [name, detail])).toEqual([
      ["Mike", "On a job · done about 3:30"],
      ["Dani", "Off through Dec 28"],
    ]);
    expect(rows[1] && tapRow([], rows[1])).toEqual([]);
  });

  it('Given a scheduled job and a tech with no overlap, when the row shows, then it reads "Free then"', () => {
    const rows = pickRows(list, { selfId: OWNER, scheduled: true });

    expect(rows[0]?.detail).toBe("Free then");
  });

  it('Given Dani and Mike ticked, when the owner looks at the button, then it reads "Send to 2 techs"; with only Dani it reads "Send to 1 tech"', () => {
    expect(pickButton([DANI, MIKE])).toEqual({ label: "Send to 2 techs", disabled: false });
    expect(pickButton([DANI])).toEqual({ label: "Send to 1 tech", disabled: false });
  });

  it('Given Dani and Mike ticked, when the owner taps Send to 2 techs, then `sendOffers` is sent with `techIds` [Dani, Mike]; 201 closes to Today with "Job sent · Offered to 2 · waiting"', async () => {
    const fake = fakeCall({ createJob: [created], sendOffers: [offers(2)] });
    const flow = flowOf(fake);
    await flow.send(draft, JOB_TYPE);

    const outcome = await flow.sendPicked([DANI, MIKE]);

    expect(fake.sent[1]?.input.body).toEqual({ businessId: BUSINESS, techIds: [DANI, MIKE] });
    expect(outcome).toEqual({ kind: "offers_sent", count: 2, jobId: JOB });
  });

  it("Given `sendOffers` answers 400 `validation_failed` for a tech, when it lands, then the API's message shows under the button and the ticks stay", async () => {
    const fake = fakeCall({
      createJob: [created],
      sendOffers: [fail(400, "validation_failed", "Mike is unavailable")],
    });
    const flow = flowOf(fake);
    await flow.send(draft, JOB_TYPE);

    const outcome = await flow.sendPicked([DANI, MIKE]);

    expect(outcome).toEqual({ kind: "offers_invalid", message: "Mike is unavailable" });
  });

  it("Given `sendOffers` failed offline, when the owner taps Send again, then only `sendOffers` is sent (no second job)", async () => {
    const fake = fakeCall({ createJob: [created], sendOffers: [offline, offers(1)] });
    const flow = flowOf(fake);
    await flow.send(draft, JOB_TYPE);
    await flow.sendPicked([DANI]);

    const outcome = await flow.sendPicked([DANI]);

    expect(outcome).toEqual({ kind: "offers_sent", count: 1, jobId: JOB });
    expect(fake.routes()).toEqual(["createJob", "sendOffers", "sendOffers"]);
  });

  it("Given the X on Pick techs, when it is tapped, then no offer is sent and the sheet closes to Today", async () => {
    const fake = fakeCall({ createJob: [created] });
    const flow = flowOf(fake);
    await flow.send(draft, JOB_TYPE);

    const outcome = flow.closePick();

    expect(outcome).toEqual({ kind: "closed" });
    expect(fake.routes()).toEqual(["createJob"]);
  });

  it("Given `getFreeTechs` is loading, fails, answers offline, or lists no one but the owner, when the step shows, then it shows the designed Loading, Error, Offline or Empty state", () => {
    const onlyOwner: FreeTechs = { ...list, techs: [tech(OWNER, "Olive")] };

    expect(pickStepView({ status: "loading" }, OWNER).kind).toBe("loading");
    expect(pickStepView({ status: "failed" }, OWNER)).toEqual({
      kind: "error",
      title: "Offer recipients couldn't load",
      action: "Try again",
    });
    expect(pickStepView({ status: "offline" }, OWNER)).toEqual({
      kind: "offline",
      title: "You're offline",
      action: "Check connection",
    });
    expect(pickStepView({ status: "loaded", data: onlyOwner }, OWNER)).toEqual({
      kind: "empty",
      title: "No eligible technicians",
    });
    expect(pickStepView({ status: "loaded", data: list }, OWNER).kind).toBe("list");
  });

  it("Given Try again or Check connection, when tapped, then the list loads again", async () => {
    const fake = fakeCall({
      createJob: [created],
      getFreeTechs: [fail(500, "internal"), offline, ok(list)],
      listUnavailableTechs: [ok({ techIds: [] }), ok({ techIds: [] }), ok({ techIds: [] })],
    });
    const flow = flowOf(fake);
    await flow.send(draft, JOB_TYPE);

    const first = await flow.loadFreeTechs();
    const second = await flow.loadFreeTechs();
    const third = await flow.loadFreeTechs();

    expect([first.kind, second.kind, third.kind]).toEqual(["failed", "offline", "loaded"]);
  });

  it("Given a person in businesses A and B creating in B, when the Pick techs list loads, then `getFreeTechs` asks with B", async () => {
    const fake = fakeCall({ createJob: [created], getFreeTechs: [ok(list)], ...noneUnavailable });
    const flow = flowOf(fake, BUSINESS_B);
    await flow.send(draft, JOB_TYPE);

    await flow.loadFreeTechs();

    expect(sentTo(fake, "getFreeTechs")?.input.query).toEqual({ businessId: BUSINESS_B });
  });

  it("Given a disabled tech, when the owner picks techs, then that tech is not in the list (B145 `getFreeTechs`, unchanged)", () => {
    const rows = pickRows(
      { ...list, techs: [tech(OWNER, "Olive"), tech(DANI, "Dani")] },
      {
        selfId: OWNER,
        scheduled: false,
      },
    );

    expect(rows.map((r) => r.name)).toEqual(["Dani"]);
  });
});

// Spec: agent-os/specs/2026-12-15-0800-unavailable-mark (acceptance "Send picker (Pick techs)").
describe("Pick techs: unavailable techs (B149)", () => {
  // The API sends Mike first; both are free.
  const bothFree: FreeTechs = {
    ...list,
    techs: [tech(OWNER, "Olive"), tech(MIKE, "Mike"), tech(DANI, "Dani")],
  };

  it('Given Dani free and Mike unavailable, when the Pick techs list shows, then Dani reads "Free now" first and Mike reads "Unavailable" last', () => {
    const rows = pickRows(bothFree, { selfId: OWNER, scheduled: false, unavailableIds: [MIKE] });

    expect(rows.map((row) => [row.name, row.detail])).toEqual([
      ["Dani", "Free now"],
      ["Mike", "Unavailable"],
    ]);
  });

  it('Given an unavailable tech\'s row, when the owner taps it, then it is not ticked and the button stays "Send to 0 techs"', () => {
    const rows = pickRows(bothFree, { selfId: OWNER, scheduled: false, unavailableIds: [MIKE] });
    const mike = rows.find((row) => row.id === MIKE);
    const dani = rows.find((row) => row.id === DANI);
    if (!mike || !dani) throw new Error("rows missing");

    const ticked = tapRow([], mike);

    expect(ticked).toEqual([]);
    expect(pickButton(ticked)).toEqual({ label: "Send to 0 techs", disabled: true });
    expect(tapRow([], dani)).toEqual([DANI]);
  });

  it('Given a tech who is unavailable and on a job, when the row shows, then it reads "Unavailable"', () => {
    const rows = pickRows(list, { selfId: OWNER, scheduled: false, unavailableIds: [MIKE] });

    expect(rows.find((row) => row.id === MIKE)?.detail).toBe("Unavailable");
  });

  it.each([
    ["fails", fail(500, "internal")],
    ["is offline", offline],
  ])(
    "Given the unavailable list fails or the phone is offline (%s), when the free techs load, then the rows show with no mark",
    async (_, answer) => {
      const fake = fakeCall({
        createJob: [created],
        getFreeTechs: [ok(bothFree)],
        listUnavailableTechs: [answer],
      });
      const flow = flowOf(fake);
      await flow.send(draft, JOB_TYPE);

      const load = await flow.loadFreeTechs();

      if (load.kind !== "loaded") throw new Error(`expected loaded, got ${load.kind}`);
      expect(load.unavailableIds).toEqual([]);
      const rows = pickRows(load.data, {
        selfId: OWNER,
        scheduled: false,
        unavailableIds: load.unavailableIds,
      });
      expect(rows.map((row) => [row.name, row.detail])).toEqual([
        ["Mike", "Free now"],
        ["Dani", "Free now"],
      ]);
    },
  );

  it("Given the Pick techs step opens, when it loads, then it asks `getFreeTechs` and `listUnavailableTechs` for the same business", async () => {
    const fake = fakeCall({
      createJob: [created],
      getFreeTechs: [ok(bothFree)],
      listUnavailableTechs: [ok({ techIds: [MIKE] })],
    });
    const flow = flowOf(fake, BUSINESS_B);
    await flow.send(draft, JOB_TYPE);

    const load = await flow.loadFreeTechs();

    expect(sentTo(fake, "getFreeTechs")?.input.query).toEqual({ businessId: BUSINESS_B });
    expect(sentTo(fake, "listUnavailableTechs")?.input.query).toEqual({ businessId: BUSINESS_B });
    expect(load).toMatchObject({ kind: "loaded", unavailableIds: [MIKE] });
  });
});
