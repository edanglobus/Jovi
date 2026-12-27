// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit (B273), "Phone Edit job". Design E.1
// (owner-job-edit-job-default, Figma 223:21800). The screen is thin; what it shows and sends is
// decided in edit-job.ts (plain TS). Assumed door of that file:
//   createEditJobFlow({ call, job, timeZone }): the edit of one job, with
//     view(now): { header, title, jobType: { name, line }, date, startTime,
//                  length: { chips: { minutes, label, selected }[], helper, problem } }
//     pickTime(picked): a picker Date whose local fields are the business wall time
//     pickLength(minutes | null): a chip or Other's typed minutes; null is Other
//     save() / saveAnyway(): the outcome, below. changeTime() and cancel(): nothing is sent
//   EditOutcome: { kind: "unchanged" | "edited" | "closed" } | { kind: "tech_busy", busyJobIds, at }
//     | { kind: "invalid", fieldErrors } | { kind: "gone" | "failed", message }
//   editOverlapDialog({ techName, busyJobIds, calendar, scheduledAt, durationMinutes }):
//     { title, body, changeTime, anyway }, New job's overlap words
// Spec: agent-os/specs/2026-12-21-0104-phone-owner-job-edit-button (B311), design 252:9008:
//   the flow gains openJobTypes(), closeJobTypes() (Cancel, a tap outside) and pickJobType(type),
//     and view(now) gains jobTypeId (the picked id), jobTypeSheetOpen and jobTypeProblem (a 400
//     with path `jobTypeId` or `customFields.<key>`)
//   jobTypeSheetWords(): { title, helper, cancel }
//   jobTypeRows(job, jobTypes, pickedId): { id, name, line, picked, type }[], the live types in
//     pack order, the job's own type first when it is no longer live; `type` is what a tap picks
import type { ApiResult, Calendar, CalendarJob, JobDetail, JobType } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createEditJobFlow, editOverlapDialog, jobTypeRows, jobTypeSheetWords } from "./edit-job";
import { ownerJobView } from "./owner-job";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSY_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
const CHICAGO = "America/Chicago";

// Sunday 2026-12-20, 9:41 AM in Chicago; the job is at 4:30 PM the same day.
const now = new Date("2026-12-20T15:41:00.000Z");
const HALF_PAST_FOUR = "2026-12-20T22:30:00.000Z";
const FIVE_PM = "2026-12-20T23:00:00.000Z";
// The picker's Date carries the business wall time in its local fields.
const fivePmPick = new Date(2026, 11, 20, 17, 0);

const job = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: JOB,
  number: 1047,
  businessId: BUSINESS,
  status: "accepted",
  urgent: false,
  scheduledAt: HALF_PAST_FOUR,
  createdAt: "2026-12-20T14:00:00.000Z",
  leadSource: null,
  jobTypeId: AC,
  durationMinutes: 90,
  jobType: {
    name: "AC service call",
    icon: "fan",
    priceMinCents: null,
    priceMaxCents: null,
    durationMinutes: 90,
  },
  techId: DANI,
  techName: "Dani Levi",
  quotedPriceCents: null,
  jobPercent: null,
  customer: null,
  timeline: [],
  openOffers: [],
  declinedTechIds: [],
  customFieldList: [],
  givenBack: null,
  ...parts,
});

const edited: ApiResult<unknown> = {
  ok: true,
  value: { job: { id: JOB, scheduledAt: FIVE_PM }, techNotified: true },
};
const techBusy: ApiResult<unknown> = {
  ok: false,
  status: 409,
  error: {
    code: "tech_busy",
    message: "The tech is busy then",
    details: [{ path: "busyJobIds", message: BUSY_JOB }],
  },
};
const failed = (status: number, code: string, details?: { path: string; message: string }[]) =>
  ({ ok: false, status, error: { code, message: "Refused", details } }) as ApiResult<unknown>;
const offline: ApiResult<unknown> = {
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
};

interface Sent {
  route: string;
  input: { params?: { jobId?: string }; body?: Record<string, unknown> };
}

/** A fake `api.call`: records each call and answers from the queue, by route id. */
function fakeCall(answers: Record<string, ApiResult<unknown>[]> = {}) {
  const sent: Sent[] = [];
  const call = async (route: { id: string }, input: Sent["input"]) => {
    sent.push({ route: route.id, input });
    const next = answers[route.id]?.shift();
    if (!next) throw new Error(`no answer queued for ${route.id}`);
    return next;
  };
  return { call, sent };
}

const flowFor = (api: ReturnType<typeof fakeCall>, saved: JobDetail = job()) =>
  createEditJobFlow({ call: api.call, job: saved, timeZone: CHICAGO });

const busyJob: CalendarJob = {
  id: BUSY_JOB,
  status: "accepted",
  urgent: false,
  techId: DANI,
  jobType: { name: "Outlet repair", icon: "outlet" },
  address: "9 Oak St",
  start: HALF_PAST_FOUR,
  minutes: 60,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
};
const heldCalendar: Calendar = {
  timeZone: CHICAGO,
  from: "2026-12-20",
  days: 1,
  techs: [{ id: DANI, name: "Dani Levi" }],
  jobs: [busyJob],
};

describe("Phone Edit job (design E.1)", () => {
  it('Given job #1047 held by Dani Levi, type AC service call (90 min), at 4:30 PM today, when the edit screen opens, then it shows "#1047 · Dani Levi", "Edit job", the card "AC service call" with "Job type · usually 1 h 30 min", Date "Today, Dec 20", Start time "4:30 PM" and Length 1 h 30 min picked with the helper text', () => {
    const flow = flowFor(fakeCall());

    const view = flow.view(now);

    expect(view.header).toBe("#1047 · Dani Levi");
    expect(view.title).toBe("Edit job");
    expect(view.jobType).toEqual({
      name: "AC service call",
      line: "Job type · usually 1 h 30 min",
    });
    expect([view.date, view.startTime]).toEqual(["Today, Dec 20", "4:30 PM"]);
    expect(view.length.chips.map((chip) => chip.label)).toEqual([
      "1 h",
      "1 h 30 min",
      "2 h",
      "3 h",
      "Other",
    ]);
    expect(view.length.chips.filter((chip) => chip.selected).map((chip) => chip.label)).toEqual([
      "1 h 30 min",
    ]);
    expect(view.length.helper).toBe("Used for the calendar and the reminder.");
  });

  it('Given a job no one holds, when the edit screen opens, then the header shows only "#1047"', () => {
    const flow = flowFor(fakeCall(), job({ status: "new", techId: null, techName: null }));

    const view = flow.view(now);

    expect(view.header).toBe("#1047");
  });

  it('Given a job of length 45, when the edit screen opens, then Other is picked and reads "Other · 45 min"', () => {
    const flow = flowFor(fakeCall(), job({ durationMinutes: 45 }));

    const chips = flow.view(now).length.chips;

    expect(chips.filter((chip) => chip.selected).map((chip) => chip.label)).toEqual([
      "Other · 45 min",
    ]);
  });

  it("Given the owner changes nothing, when they tap Save changes, then nothing is sent and the screen goes back", async () => {
    const api = fakeCall();
    const flow = flowFor(api);

    const outcome = await flow.save();

    expect(api.sent).toEqual([]);
    expect(outcome).toEqual({ kind: "unchanged" });
  });

  it("Given the owner picks 5:00 PM, when they tap Save changes, then editJob is sent with `businessId` and only `scheduledAt` (5:00 PM in the business zone, as UTC)", async () => {
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api);
    flow.pickTime(fivePmPick);

    await flow.save();

    expect(api.sent).toEqual([
      {
        route: "editJob",
        input: { params: { jobId: JOB }, body: { businessId: BUSINESS, scheduledAt: FIVE_PM } },
      },
    ]);
  });

  it("Given the owner taps 2 h, when they tap Save changes, then editJob is sent with only `durationMinutes` 120", async () => {
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api);
    flow.pickLength(120);

    await flow.save();

    expect(api.sent.map((s) => s.input.body)).toEqual([
      { businessId: BUSINESS, durationMinutes: 120 },
    ]);
  });

  it("Given the owner taps Other and types 0 or 2000, when they tap Save changes, then nothing is sent and Length shows a problem", async () => {
    const api = fakeCall({ editJob: [edited, edited] });
    const flow = flowFor(api);
    flow.pickLength(null);

    flow.pickLength(0);
    const zero = await flow.save();
    const zeroProblem = flow.view(now).length.problem;
    flow.pickLength(2000);
    const tooLong = await flow.save();
    const tooLongProblem = flow.view(now).length.problem;

    expect(api.sent).toEqual([]);
    expect([zero.kind, tooLong.kind]).toEqual(["invalid", "invalid"]);
    expect(zeroProblem).toEqual(expect.any(String));
    expect(tooLongProblem).toEqual(expect.any(String));
  });

  it("Given the owner taps Cancel, when the screen closes, then nothing is sent", () => {
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api);
    flow.pickTime(fivePmPick);
    flow.pickLength(120);

    const outcome = flow.cancel();

    expect(outcome).toEqual({ kind: "closed" });
    expect(api.sent).toEqual([]);
  });

  it("Given the save answers `edited`, when it comes back, then the screen goes back to Owner job and it shows the new time", async () => {
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api);
    flow.pickTime(fivePmPick);

    const outcome = await flow.save();
    const reread = ownerJobView(job({ scheduledAt: FIVE_PM }), 40, { timeZone: CHICAGO, now });

    expect(outcome).toEqual({ kind: "edited" });
    // No customer here: the type is the title already.
    expect(reread).toMatchObject({
      title: "AC service call",
      header: "#1047 · Today 5:00 PM",
    });
  });

  it('Given the save answers 409 `tech_busy` with Outlet repair 4:30–5:30 PM in `busyJobIds`, when it comes back, then the New job overlap words show ("Dani Levi is busy then", the busy job, this job\'s length and the overlap) with "Change time" and "Save anyway"', async () => {
    const api = fakeCall({ editJob: [techBusy] });
    const flow = flowFor(api);
    flow.pickLength(120);

    const outcome = await flow.save();
    const dialog = editOverlapDialog({
      techName: "Dani Levi",
      busyJobIds: outcome.kind === "tech_busy" ? outcome.busyJobIds : [],
      calendar: heldCalendar,
      scheduledAt: HALF_PAST_FOUR,
      durationMinutes: 120,
    });

    expect(outcome).toEqual({ kind: "tech_busy", busyJobIds: [BUSY_JOB], at: HALF_PAST_FOUR });
    expect(dialog).toEqual({
      title: "Dani Levi is busy then",
      body: "Dani Levi is booked 4:30–5:30 PM (Outlet repair). This job is about 2 hours, so it overlaps by 1 hour.",
      changeTime: "Change time",
      anyway: "Save anyway",
    });
  });

  it("Given the owner picks 10:00 AM tomorrow and the save answers 409 `tech_busy`, when it comes back, then the overlap words read the calendar of the picked day", async () => {
    const api = fakeCall({ editJob: [techBusy] });
    const flow = flowFor(api);
    flow.pickTime(new Date(2026, 11, 21, 10, 0));

    const outcome = await flow.save();

    // The hook reads the calendar of `at`'s business day, not the saved job's day.
    expect(outcome).toEqual({
      kind: "tech_busy",
      busyJobIds: [BUSY_JOB],
      at: "2026-12-21T16:00:00.000Z",
    });
  });

  it("Given that dialog, when the owner taps Save anyway, then editJob is sent again with the same fields and `allowOverlap` true", async () => {
    const api = fakeCall({ editJob: [techBusy, edited] });
    const flow = flowFor(api);
    flow.pickTime(fivePmPick);
    await flow.save();

    const outcome = await flow.saveAnyway();

    expect(api.sent.map((s) => s.input.body)).toEqual([
      { businessId: BUSINESS, scheduledAt: FIVE_PM },
      { businessId: BUSINESS, scheduledAt: FIVE_PM, allowOverlap: true },
    ]);
    expect(outcome).toEqual({ kind: "edited" });
  });

  it("Given that dialog, when the owner taps Change time, then the dialog closes, nothing is sent and the screen keeps the owner's changes", async () => {
    const api = fakeCall({ editJob: [techBusy] });
    const flow = flowFor(api);
    flow.pickTime(fivePmPick);
    await flow.save();

    flow.changeTime();
    const view = flow.view(now);

    expect(api.sent).toHaveLength(1);
    expect(view.startTime).toBe("5:00 PM");
  });

  it("Given the save answers 400 with path `scheduledAt`, when it comes back, then its message shows under Start time", async () => {
    const api = fakeCall({
      editJob: [
        failed(400, "validation_failed", [
          { path: "scheduledAt", message: "That time has passed" },
        ]),
      ],
    });
    const flow = flowFor(api);
    flow.pickTime(fivePmPick);

    const outcome = await flow.save();

    expect(outcome).toEqual({
      kind: "invalid",
      fieldErrors: { scheduledAt: "That time has passed" },
    });
  });

  it('Given the save answers 409 `illegal_status_change` or 404, when it comes back, then "This job can\'t be edited anymore." shows', async () => {
    const api = fakeCall({
      editJob: [failed(409, "illegal_status_change"), failed(404, "not_found")],
    });
    const flow = flowFor(api);
    flow.pickLength(120);

    const closed = await flow.save();
    const missing = await flow.save();

    const gone = { kind: "gone", message: "This job can't be edited anymore." };
    expect([closed, missing]).toEqual([gone, gone]);
  });

  it('Given no connection, when the owner taps Save changes, then "Couldn\'t save the changes. Try again." shows and the changes stay', async () => {
    const api = fakeCall({ editJob: [offline] });
    const flow = flowFor(api);
    flow.pickTime(fivePmPick);

    const outcome = await flow.save();

    expect(outcome).toEqual({ kind: "failed", message: "Couldn't save the changes. Try again." });
    expect(flow.view(now).startTime).toBe("5:00 PM");
  });
});

describe("Permissions (phone)", () => {
  it('Given an owner of business A, when the edit sends a job of business B, then the API answers 404 and the job is unchanged (the screen shows "This job can\'t be edited anymore.")', async () => {
    const api = fakeCall({ editJob: [failed(404, "not_found")] });
    const flow = flowFor(api);
    flow.pickLength(120);

    const outcome = await flow.save();

    expect(outcome).toEqual({ kind: "gone", message: "This job can't be edited anymore." });
  });
});

// Spec: agent-os/specs/2026-12-21-0104-phone-owner-job-edit-button (B311)
describe("Job type picker (design 252:9008)", () => {
  const WATER_HEATER = "0193b6a0-7c00-7000-8000-0000000000e2";
  const DRAIN = "0193b6a0-7c00-7000-8000-0000000000e3";
  const AC_EDITED = "0193b6a0-7c00-7000-8000-0000000000e4";
  const type = (id: string, name: string, durationMinutes: number, parts: Partial<JobType> = {}) =>
    ({
      id,
      key: name.toLowerCase().replaceAll(" ", "_"),
      name,
      icon: "wrench",
      durationMinutes,
      priceMinCents: null,
      priceMaxCents: null,
      fields: [],
      ...parts,
    }) as JobType;
  const ac = type(AC, "AC service call", 90);
  const waterHeater = type(WATER_HEATER, "Water heater repair", 120);
  const drain = type(DRAIN, "Drain cleaning", 45);
  const pack = [ac, waterHeater, drain];

  it('Given Edit job of an AC service call job, when the owner taps the job type card, then the "Job type" sheet shows "Picking a type sets its usual length. You can still change it.", the business\'s job types in pack order, each with "Usually 1 h 30 min" style lengths, AC service call picked, and Cancel', () => {
    const flow = flowFor(fakeCall());

    flow.openJobTypes();
    const view = flow.view(now);
    const rows = jobTypeRows(job(), pack, view.jobTypeId);

    expect(view.jobTypeSheetOpen).toBe(true);
    expect(jobTypeSheetWords()).toEqual({
      title: "Job type",
      helper: "Picking a type sets its usual length. You can still change it.",
      cancel: "Cancel",
    });
    expect(rows).toEqual([
      { id: AC, name: "AC service call", line: "Usually 1 h 30 min", picked: true, type: ac },
      {
        id: WATER_HEATER,
        name: "Water heater repair",
        line: "Usually 2 h",
        picked: false,
        type: waterHeater,
      },
      { id: DRAIN, name: "Drain cleaning", line: "Usually 45 min", picked: false, type: drain },
    ]);
  });

  it("Given a job whose own type row is no longer live (edited later, B112), when the sheet shows, then that type shows first and is picked", () => {
    const live = [type(AC_EDITED, "AC service call", 60), waterHeater];

    const rows = jobTypeRows(job(), live, AC);

    expect(rows.map((row) => [row.id, row.picked])).toEqual([
      [AC, true],
      [AC_EDITED, false],
      [WATER_HEATER, false],
    ]);
    expect(rows[0]).toMatchObject({ name: "AC service call", line: "Usually 1 h 30 min" });
    // A tap on it picks the job's own type (its saved name and length), not the edited row.
    expect(rows[0]?.type).toEqual({ id: AC, name: "AC service call", durationMinutes: 90 });
  });

  it('Given the sheet, when the owner taps Water heater repair (120 min), then the sheet closes, the card shows "Water heater repair" and "Job type · usually 2 h", and Length shows 2 h picked', () => {
    const flow = flowFor(fakeCall());
    flow.openJobTypes();

    flow.pickJobType(waterHeater);
    const view = flow.view(now);

    expect(view.jobTypeSheetOpen).toBe(false);
    expect(view.jobTypeId).toBe(WATER_HEATER);
    expect(view.jobType).toEqual({ name: "Water heater repair", line: "Job type · usually 2 h" });
    expect(view.length.minutes).toBe(120);
    expect(view.length.chips.filter((chip) => chip.selected).map((chip) => chip.label)).toEqual([
      "2 h",
    ]);
  });

  it("Given the sheet, when the owner taps Cancel, then the sheet closes and the job type and Length stay as they were", () => {
    const flow = flowFor(fakeCall());
    const before = flow.view(now);
    flow.openJobTypes();

    flow.closeJobTypes();
    const view = flow.view(now);

    expect(view.jobTypeSheetOpen).toBe(false);
    expect(view.jobTypeId).toBe(AC);
    expect(view.jobType).toEqual(before.jobType);
    expect(view.length).toEqual(before.length);
  });

  it("Given the owner picked the job's own type again, when they tap Save changes with nothing else changed, then nothing is sent and the screen goes back", async () => {
    const api = fakeCall();
    const flow = flowFor(api);
    flow.pickJobType(ac);

    const outcome = await flow.save();

    expect(api.sent).toEqual([]);
    expect(outcome).toEqual({ kind: "unchanged" });
  });

  it("Given a 45 min job, when the owner picks Water heater repair then the job's own type again and taps Save changes, then Length shows 45 min again and nothing is sent", async () => {
    const api = fakeCall();
    const flow = flowFor(api, job({ durationMinutes: 45 }));

    flow.pickJobType(waterHeater);
    flow.pickJobType(ac);
    const outcome = await flow.save();

    expect(flow.view(now).length.minutes).toBe(45);
    expect(api.sent).toEqual([]);
    expect(outcome).toEqual({ kind: "unchanged" });
  });

  it("Given the owner picks Water heater repair and does not touch Length, when they tap Save changes, then editJob is sent with `businessId`, `jobTypeId` (Water heater repair), `customFields` {} and no `durationMinutes`", async () => {
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api);
    flow.pickJobType(waterHeater);

    await flow.save();

    expect(api.sent).toEqual([
      {
        route: "editJob",
        input: {
          params: { jobId: JOB },
          body: { businessId: BUSINESS, jobTypeId: WATER_HEATER, customFields: {} },
        },
      },
    ]);
  });

  it("Given the owner picks Water heater repair then taps 1 h, when they tap Save changes, then editJob is sent with `jobTypeId`, `customFields` {} and `durationMinutes` 60", async () => {
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api);
    flow.pickJobType(waterHeater);
    flow.pickLength(60);

    await flow.save();

    expect(api.sent.map((s) => s.input.body)).toEqual([
      { businessId: BUSINESS, jobTypeId: WATER_HEATER, customFields: {}, durationMinutes: 60 },
    ]);
  });

  it("Given the owner picks a new type and a new start time, when they tap Save changes, then editJob is sent with `jobTypeId`, `customFields` {} and `scheduledAt`, and no `durationMinutes`", async () => {
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api);
    flow.pickJobType(waterHeater);
    flow.pickTime(fivePmPick);

    await flow.save();

    expect(api.sent.map((s) => s.input.body)).toEqual([
      { businessId: BUSINESS, jobTypeId: WATER_HEATER, customFields: {}, scheduledAt: FIVE_PM },
    ]);
  });

  it("Given a job type with a required custom field, when the save answers 400 with path `customFields.<key>`, then its message shows under the job type card and the screen stays", async () => {
    const serial = type(WATER_HEATER, "Water heater repair", 120, {
      fields: [{ key: "serial", label: "Serial number", type: "text", required: true }],
    });
    const api = fakeCall({
      editJob: [
        failed(400, "validation_failed", [
          { path: "customFields.serial", message: "Serial number is required" },
        ]),
      ],
    });
    const flow = flowFor(api);
    flow.pickJobType(serial);

    const outcome = await flow.save();

    expect(outcome.kind).toBe("invalid");
    expect(flow.view(now).jobTypeProblem).toBe("Serial number is required");
  });

  it("Given the save answers 400 with path `jobTypeId`, when it comes back, then its message shows under the job type card", async () => {
    const api = fakeCall({
      editJob: [
        failed(400, "validation_failed", [
          { path: "jobTypeId", message: "That job type is not in this business" },
        ]),
      ],
    });
    const flow = flowFor(api);
    flow.pickJobType(waterHeater);

    await flow.save();

    expect(flow.view(now).jobTypeProblem).toBe("That job type is not in this business");
  });

  it("Given a picked type and the save answers 409 `tech_busy`, when the owner taps Save anyway, then editJob is sent again with the same `jobTypeId`, `customFields` and `allowOverlap` true", async () => {
    const api = fakeCall({ editJob: [techBusy, edited] });
    const flow = flowFor(api);
    flow.pickJobType(waterHeater);
    await flow.save();

    const outcome = await flow.saveAnyway();

    expect(api.sent.map((s) => s.input.body)).toEqual([
      { businessId: BUSINESS, jobTypeId: WATER_HEATER, customFields: {} },
      { businessId: BUSINESS, jobTypeId: WATER_HEATER, customFields: {}, allowOverlap: true },
    ]);
    expect(outcome).toEqual({ kind: "edited" });
  });

  it('Given an owner of business A, when the edit sends a job of business B, then the API answers 404 and the screen shows "This job can\'t be edited anymore." (B273, unchanged)', async () => {
    const api = fakeCall({ editJob: [failed(404, "not_found")] });
    const flow = flowFor(api);
    flow.pickJobType(waterHeater);

    const outcome = await flow.save();

    expect(outcome).toEqual({ kind: "gone", message: "This job can't be edited anymore." });
  });

  // Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes (B622)
  it("Given a type with a required field, when it is saved empty, then the field says Required and nothing is sent; filled, it goes with the type", async () => {
    const what = { key: "what", label: "What is the job?", type: "text", required: true } as const;
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api);
    flow.pickJobType({ ...waterHeater, name: "Other" });

    await flow.save([what]);
    const refused = flow.view(now).fieldErrors;
    flow.typeField("what", "Gate hinge");
    const outcome = await flow.save([what]);

    expect(refused).toEqual({ "customFields.what": "Required" });
    expect(outcome).toEqual({ kind: "edited" });
    expect(api.sent.map((one) => one.input.body)).toEqual([
      { businessId: BUSINESS, jobTypeId: WATER_HEATER, customFields: { what: "Gate hinge" } },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-26-0300-edit-whole-job (B628)
describe("Address, price, notes and Urgent", () => {
  it("Given one of them changes, when Save changes is tapped, then only that is sent, a picked address with its place", async () => {
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api, job({ quotedPriceCents: 13_000 }));
    const shown = flow.view(now).extras;
    flow.editExtras({ address: "9 Oak Ave", placeId: "p9" });
    flow.editExtras({ price: "150.50", urgent: true });

    await flow.save();

    expect(shown).toMatchObject({ price: "130", urgent: false });
    expect(api.sent.map(({ input }) => input.body)).toEqual([
      {
        businessId: BUSINESS,
        address: "9 Oak Ave",
        placeId: "p9",
        quotedPriceCents: 15_050,
        urgent: true,
      },
    ]);
  });

  it("Given a price that is not money, then it says so, nothing is sent, and typing clears it", async () => {
    const api = fakeCall({ editJob: [edited] });
    const flow = flowFor(api);
    flow.editExtras({ price: "a lot" });

    const outcome = await flow.save();
    const said = flow.view(now).fieldErrors;
    flow.editExtras({ price: "150" });

    expect(outcome.kind).toBe("invalid");
    expect(said).toEqual({ quotedPriceCents: "Enter an amount like 150 or 150.50." });
    expect(flow.view(now).fieldErrors).toEqual({});
    expect(api.sent).toEqual([]);
  });
});
