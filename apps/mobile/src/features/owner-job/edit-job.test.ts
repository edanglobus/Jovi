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
import type { ApiResult, Calendar, CalendarJob, JobDetail } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createEditJobFlow, editOverlapDialog } from "./edit-job";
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
    expect(view.length.helper).toBe(
      "Starts from the job type. The calendar, overlap check and reminder use it.",
    );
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
    expect(reread.header).toBe("#1047 · Today 5:00 PM");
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
