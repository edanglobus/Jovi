// Spec: agent-os/specs/2026-12-15-0110-calendar-slot-new-job (New job from a slot, Overlap dialog,
// Assign failed otherwise, Permissions). No component runner: these test the logic New job calls.
import type { ApiResult, Calendar, CalendarJob, JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  assignFailedNote,
  createAssignFlow,
  customerFromParams,
  draftFromSlot,
  draftOnOpen,
  overlapDialog,
} from "./assign";
import { createDraftStore, type DraftStorage } from "./draft-store";
import { draftLength, emptyDraft, type NewJobDraft } from "./form";

const NY = "America/New_York";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSY_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const UNKNOWN_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const OUTLET = "0193b6a0-7c00-7000-8000-0000000000e1";
// 5:00 PM in New York on Dec 11.
const FIVE_PM = "2026-12-11T22:00:00.000Z";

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

const slotParams = { businessId: BUSINESS, scheduledAt: FIVE_PM, techId: MIKE, techName: "Mike" };

const mikesJob: NewJobDraft = {
  ...emptyDraft(JOB),
  phone: "555-123-4567",
  street: "1 Main St",
  jobTypeId: OUTLET,
  when: "scheduled",
  scheduledAt: FIVE_PM,
  assignTo: { id: MIKE, name: "Mike" },
};

const busyJob: CalendarJob = {
  id: BUSY_JOB,
  status: "accepted",
  urgent: false,
  techId: MIKE,
  jobType: { name: "Outlet repair", icon: "outlet" },
  address: "9 Oak St",
  // 4:30 PM in New York, one hour.
  start: "2026-12-11T21:30:00.000Z",
  minutes: 60,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
};

const heldCalendar: Calendar = {
  timeZone: NY,
  from: "2026-12-11",
  days: 1,
  techs: [
    { id: ANN, name: "Ann" },
    { id: MIKE, name: "Mike" },
  ],
  jobs: [busyJob],
};

const created: ApiResult<unknown> = { ok: true, value: { job: { id: JOB }, customer: null } };
const assigned: ApiResult<unknown> = { ok: true, value: { job: { id: JOB } } };
const techBusy = (ids: string[]): ApiResult<unknown> => ({
  ok: false,
  status: 409,
  error: {
    code: "tech_busy",
    message: "The tech is busy then",
    details: ids.map((id) => ({ path: "busyJobIds", message: id })),
  },
});
const offline: ApiResult<unknown> = {
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
};

interface Sent {
  route: string;
  input: { params?: { jobId?: string }; body?: Record<string, unknown> };
}

/** A fake `api.call`: records each call and answers from the queue, by route id. */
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

function memoryStorage(): DraftStorage {
  const values = new Map<string, string>();
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
}

describe("New job from a slot", () => {
  it('Given New job opened from Mike\'s slot, when it shows, then When is "Pick a day" at that time and Who gets it shows "One tech" selected with Mike\'s name', () => {
    const draft = draftFromSlot(emptyDraft(JOB), slotParams);

    expect(draft.when).toBe("scheduled");
    expect(draft.scheduledAt).toBe(FIVE_PM);
    expect(draft).toMatchObject({ who: "assign", assignTo: { id: MIKE, name: "Mike" } });
  });

  it("Given a saved draft with a phone and address, when New job opens from a slot, then the draft's When and tech are replaced by the slot's and the phone and address stay", () => {
    const saved: NewJobDraft = {
      ...emptyDraft(JOB),
      phone: "555-123-4567",
      street: "1 Main St",
      when: "scheduled",
      scheduledAt: "2026-12-12T15:00:00.000Z",
      assignTo: { id: ANN, name: "Ann" },
    };

    const draft = draftFromSlot(saved, slotParams);

    expect(draft).toMatchObject({
      phone: "555-123-4567",
      street: "1 Main St",
      when: "scheduled",
      scheduledAt: FIVE_PM,
      assignTo: { id: MIKE, name: "Mike" },
    });
  });

  it("Given a draft saved before this change (no `assignTo`), when New job opens, then it loads with no tech", async () => {
    const storage = memoryStorage();
    const store = createDraftStore(storage, OLIVE, BUSINESS);
    const { assignTo: _, ...old } = { ...emptyDraft(JOB), phone: "5551234567" } as NewJobDraft;
    await storage.setItem(store.key, JSON.stringify({ savedAt: Date.now(), draft: old }));

    const loaded = await store.load();

    expect(loaded?.phone).toBe("5551234567");
    expect(loaded?.assignTo).toBeNull();
    expect(loaded?.who).toBe("all");
  });

  it("Given no tech in the draft, when the owner taps Create job, then only Create job is sent (no assign)", async () => {
    const api = fakeCall({ createJob: [created] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });
    const draft: NewJobDraft = { ...mikesJob, assignTo: null };

    const outcome = await flow.create(draft, { jobType: outletRepair });

    expect(api.routes()).toEqual(["createJob"]);
    expect(outcome).toEqual({ kind: "created" });
  });

  it("Given a tech in the draft, when Create job succeeds, then `assignJob` is sent for the new job with that `techId`, the same `businessId` and `allowOverlap` false", async () => {
    const api = fakeCall({ createJob: [created], assignJob: [assigned] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });

    await flow.create(mikesJob, { jobType: outletRepair });

    expect(api.routes()).toEqual(["createJob", "assignJob"]);
    expect(api.sent[1]?.input).toEqual({
      params: { jobId: JOB },
      body: { businessId: BUSINESS, techId: MIKE, allowOverlap: false },
    });
  });

  it("Given a draft with its own id, when Create job succeeds, then `assignJob` is sent for the id Create job sent (the draft's id)", async () => {
    const OWN = "0193b6a0-7c00-7000-8000-0000000000c7";
    const api = fakeCall({ createJob: [created], assignJob: [assigned] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });

    await flow.create({ ...mikesJob, id: OWN }, { jobType: outletRepair });

    expect(api.sent[0]?.input.body?.id).toBe(OWN);
    expect(api.sent[1]?.input.params?.jobId).toBe(OWN);
  });

  it("Given assign answers 200, when it lands, then New job closes as after a normal create", async () => {
    const api = fakeCall({ createJob: [created], assignJob: [assigned] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });

    const outcome = await flow.create(mikesJob, { jobType: outletRepair });

    expect(outcome).toEqual({ kind: "created" });
  });
});

describe("Overlap dialog (`tech_busy`)", () => {
  it('Given assign answers 409 `tech_busy` with Mike\'s 4:30-5:30 PM outlet repair in `busyJobIds` and in the held calendar, and this job type lasts 60 min at 5:00 PM, when the dialog shows, then it reads "Mike is busy then", "Mike is booked 4:30–5:30 PM (Outlet repair). This job is about 1 hour, so it overlaps by 30 min.", "Pick another tech" and "Send to Mike anyway"', async () => {
    const api = fakeCall({ createJob: [created], assignJob: [techBusy([BUSY_JOB])] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });

    const outcome = await flow.create(mikesJob, { jobType: outletRepair });
    const dialog = overlapDialog({
      techName: "Mike",
      busyJobIds: outcome.kind === "tech_busy" ? outcome.busyJobIds : [],
      calendar: heldCalendar,
      scheduledAt: FIVE_PM,
      durationMinutes: outletRepair.durationMinutes,
    });

    expect(outcome).toEqual({ kind: "tech_busy", busyJobIds: [BUSY_JOB] });
    expect(dialog).toEqual({
      title: "Mike is busy then",
      body: "Mike is booked 4:30–5:30 PM (Outlet repair). This job is about 1 hour, so it overlaps by 30 min.",
      pickAnother: "Pick another tech",
      anyway: "Send to Mike anyway",
    });
  });

  it('Given a busy job id not in the held calendar, when the dialog shows, then it reads "Mike has another job then."', () => {
    const dialog = overlapDialog({
      techName: "Mike",
      busyJobIds: [UNKNOWN_JOB],
      calendar: heldCalendar,
      scheduledAt: FIVE_PM,
      durationMinutes: outletRepair.durationMinutes,
    });

    expect(dialog.body).toBe("Mike has another job then.");
  });

  it('Given "Send to Mike anyway", when it is tapped, then `assignJob` is sent again for the same job with `allowOverlap` true, and no second Create job is sent', async () => {
    const api = fakeCall({ createJob: [created], assignJob: [techBusy([BUSY_JOB]), assigned] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });
    await flow.create(mikesJob, { jobType: outletRepair });

    const outcome = await flow.assignAnyway();

    expect(api.routes()).toEqual(["createJob", "assignJob", "assignJob"]);
    expect(api.sent[2]?.input).toEqual({
      params: { jobId: JOB },
      body: { businessId: BUSINESS, techId: MIKE, allowOverlap: true },
    });
    expect(outcome).toEqual({ kind: "created" });
  });

  it('Given "Pick another tech", when it is tapped, then the dialog and New job close and the calendar shows, with no assign sent', async () => {
    const api = fakeCall({ createJob: [created], assignJob: [techBusy([BUSY_JOB])] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });
    await flow.create(mikesJob, { jobType: outletRepair });

    const outcome = flow.pickAnotherTech();

    expect(outcome).toEqual({ kind: "closed" });
    expect(api.routes()).toEqual(["createJob", "assignJob"]);
  });
});

describe("Assign failed otherwise", () => {
  it("Given Create job succeeded and assign failed offline, when the owner taps Try again, then only `assignJob` is sent again (no second job)", async () => {
    const api = fakeCall({ createJob: [created], assignJob: [offline, assigned] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });
    const first = await flow.create(mikesJob, { jobType: outletRepair });

    const outcome = await flow.tryAgain();

    expect(first).toEqual({ kind: "assign_offline" });
    expect(api.routes()).toEqual(["createJob", "assignJob", "assignJob"]);
    expect(api.sent[2]?.input).toEqual({
      params: { jobId: JOB },
      body: { businessId: BUSINESS, techId: MIKE, allowOverlap: false },
    });
    expect(outcome).toEqual({ kind: "created" });
  });

  it.each([
    ["job_not_open", 409, "This job is already taken"],
    ["validation_failed", 400, "This person can't take jobs"],
    ["not_found", 404, "No such job"],
  ])(
    "Given assign answers `job_not_open`, `validation_failed` or another error, when it lands, then New job says the job was created but not given to Mike, with the API's message (%s)",
    async (code, status, message) => {
      const failure: ApiResult<unknown> = { ok: false, status, error: { code, message } };
      const api = fakeCall({ createJob: [created], assignJob: [failure] });
      const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });

      const outcome = await flow.create(mikesJob, { jobType: outletRepair });
      const note = outcome.kind === "assign_failed" ? assignFailedNote("Mike", outcome.error) : "";

      expect(outcome).toEqual({ kind: "assign_failed", error: { code, message } });
      expect(note).toMatch(/created/i);
      expect(note).toContain("Mike");
      expect(note).toContain(message);
    },
  );
});

describe("Permissions on New job", () => {
  it("Given a person in businesses A and B, when they tap a slot on B's calendar, then Create job and assign name business B", async () => {
    const api = fakeCall({ createJob: [created], assignJob: [assigned] });
    const draft = draftFromSlot(emptyDraft(JOB), { ...slotParams, businessId: OTHER_BUSINESS });
    const flow = createAssignFlow({ call: api.call, businessId: OTHER_BUSINESS });

    await flow.create(
      { ...draft, phone: "555-123-4567", street: "1 Main St", jobTypeId: OUTLET },
      { jobType: outletRepair },
    );

    expect(api.sent.map((s) => s.input.body?.businessId)).toEqual([OTHER_BUSINESS, OTHER_BUSINESS]);
  });

  it("Given a person with `job.create` but without `job.assign` there, when they tap a tech's slot, then the sheet has only the time and New job gets no tech", () => {
    const draft = draftFromSlot(emptyDraft(JOB), {
      businessId: BUSINESS,
      scheduledAt: FIVE_PM,
    });

    expect(draft.assignTo).toBeNull();
    expect(draft.who).toBe("all");
  });

  it("Given a saved draft with Mike, when New job opens without a slot and the person still has `job.assign`, then Mike stays picked under One tech", () => {
    const draft = draftOnOpen({ ...mikesJob, who: "assign" }, { canAssign: true });

    expect(draft).toMatchObject({ who: "assign", assignTo: { id: MIKE, name: "Mike" } });
  });

  it("Given a saved draft with Mike, when New job opens after the person lost `job.assign` there, then the tech is dropped and only Create job is sent", async () => {
    const api = fakeCall({ createJob: [created] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });

    const withoutSlot = draftOnOpen(mikesJob, { canAssign: false });
    const fromSlot = draftOnOpen(mikesJob, { slot: slotParams, canAssign: false });
    await flow.create(withoutSlot, { jobType: outletRepair });

    expect(withoutSlot.assignTo).toBeNull();
    expect(fromSlot.assignTo).toBeNull();
    expect(withoutSlot.phone).toBe(mikesJob.phone);
    expect(api.routes()).toEqual(["createJob"]);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Find, nothing found, B958)
describe("New job with what was typed in Find", () => {
  it("Given only a name, then the draft has it and no phone; with none of the three, nothing is filled", () => {
    const businesses = { [BUSINESS]: ["job.create"] };
    const customer = customerFromParams({ businessId: BUSINESS, name: "Zoe" }, businesses);

    expect(customerFromParams({ businessId: BUSINESS }, businesses)).toBeUndefined();
    expect(draftOnOpen(mikesJob, { customer, canAssign: true })).toMatchObject({
      customerName: "Zoe",
      phone: "",
    });
  });
});

// Spec: agent-os/specs/2026-12-19-0530-per-job-length (B143)
describe("Overlap dialog with the job's own length", () => {
  it("Given the owner picked 2 h and assigns a busy tech, when the overlap dialog shows, then its length and overlap words use 2 h", async () => {
    // 3:30 PM in New York: 1 hour would end as Mike's 4:30 PM job starts; 2 h overlaps it by 1 hour.
    const draft: NewJobDraft = {
      ...mikesJob,
      scheduledAt: "2026-12-11T20:30:00.000Z",
      durationMinutes: 120,
    };
    const api = fakeCall({ createJob: [created], assignJob: [techBusy([BUSY_JOB])] });
    const flow = createAssignFlow({ call: api.call, businessId: BUSINESS });

    const outcome = await flow.create(draft, { jobType: outletRepair });
    const dialog = overlapDialog({
      techName: "Mike",
      busyJobIds: outcome.kind === "tech_busy" ? outcome.busyJobIds : [],
      calendar: heldCalendar,
      scheduledAt: draft.scheduledAt ?? "",
      durationMinutes: draftLength(draft, outletRepair),
    });

    expect(api.sent[0]?.input.body?.durationMinutes).toBe(120);
    expect(dialog.body).toBe(
      "Mike is booked 4:30–5:30 PM (Outlet repair). This job is about 2 hours, so it overlaps by 1 hour.",
    );
  });
});
