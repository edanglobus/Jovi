// Spec: agent-os/specs/2026-12-18-2131-shared-assign-helpers (B263). The assign helpers the
// calendar and the job drawer share, moved down into features/ui. Tested through the ui door.
// Times: Thursday 2025-12-11 in America/New_York (5:00 PM there is 22:00 UTC).
// Assumed shape of `assign.ts` (exported from `index.ts`):
// - timeLabel(minute) -> "2:40 PM"; timeText(at: Date, timeZone) -> "3:10 PM"
// - rangeText(start, minutes, timeZone) -> "4:30–5:30 PM"
// - techRow(tech, { timeZone, jobs }) -> { id, name, detail, pill, tone, pickable }
// - techRows(techs, timeZone, jobs = []) -> rows, free first
// - mainButton(kind: "assign" | "move", pickedName | null) -> { label, disabled }
// - busyText({ tech, techs, job, timeZone, jobs }) -> { title, body, freeAt, free }
// - isNetworkFailure(code), assignErrorReason(code)
// - failureView({ code, send } | null, retry) -> { reason, onRetry? } | null
import type { CalendarJob, FreeTech } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import * as ui from ".";
import {
  assignErrorReason,
  busyText,
  failureView,
  mainButton,
  rangeText,
  techRow,
  techRows,
} from ".";

const NEW_YORK = "America/New_York";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";
const DRAIN = "0193b6a0-7c00-7000-8000-0000000000c1";
const OUTLET = "0193b6a0-7c00-7000-8000-0000000000c2";

const job = (parts: Partial<CalendarJob> = {}): CalendarJob => ({
  id: DRAIN,
  status: "offered",
  urgent: false,
  techId: null,
  jobType: { name: "Drain cleaning", icon: "drain" },
  address: "Bay Ridge · 82nd St",
  start: "2025-12-11T22:00:00.000Z", // 5:00 PM
  minutes: 60,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

const outlet = job({
  id: OUTLET,
  status: "accepted",
  techId: MIKE,
  jobType: { name: "Outlet repair", icon: "bolt" },
  start: "2025-12-11T21:30:00.000Z", // 4:30 PM
});

const tech = (parts: Partial<FreeTech> = {}): FreeTech => ({
  id: DANI,
  name: "Dani",
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 0,
  clashes: [],
  ...parts,
});

const mikeBusy = tech({
  id: MIKE,
  name: "Mike",
  overlapMinutes: 30,
  clashes: [{ jobId: OUTLET, start: "2025-12-11T21:30:00.000Z", minutes: 60 }],
});

describe("shared assign helpers (B263)", () => {
  it('Given a start of 4:30 PM and 60 minutes, when the shared rangeText runs, then it reads "4:30–5:30 PM"; given 11:30 AM and 60 minutes, then "11:30 AM–12:30 PM"', () => {
    const afternoon = "2025-12-11T21:30:00.000Z";
    const lateMorning = "2025-12-11T16:30:00.000Z";

    const sameHalf = rangeText(afternoon, 60, NEW_YORK);
    const acrossNoon = rangeText(lateMorning, 60, NEW_YORK);

    expect(sameHalf).toBe("4:30–5:30 PM");
    expect(acrossNoon).toBe("11:30 AM–12:30 PM");
  });

  it('Given a free tech with freeFrom 3:10 PM, when the shared techRow runs, then it has the tech\'s id and name, "Free from 3:10 PM", a "Free" success pill and is pickable; a tech holding the job reads "Has this job now", "Now", muted, not pickable', () => {
    const free = tech({ freeFrom: "2025-12-11T20:10:00.000Z" });
    const holder = tech({ id: SARA, name: "Sara", current: true });

    const freeRow = techRow(free, { timeZone: NEW_YORK, jobs: [] });
    const holderRow = techRow(holder, { timeZone: NEW_YORK, jobs: [] });

    expect(freeRow).toEqual({
      id: DANI,
      name: "Dani",
      detail: "Free from 3:10 PM",
      pill: "Free",
      tone: "success",
      pickable: true,
    });
    expect(holderRow).toEqual({
      id: SARA,
      name: "Sara",
      detail: "Has this job now",
      pill: "Now",
      tone: "muted",
      pickable: false,
    });
  });

  it("Given an overlapping tech whose clash is a job on the calendar, when the shared techRow runs with that job, then the detail names the job and its time; with no jobs given, then the time only", () => {
    const jobs = [outlet];

    const named = techRow(mikeBusy, { timeZone: NEW_YORK, jobs });
    const timeOnly = techRow(mikeBusy, { timeZone: NEW_YORK, jobs: [] });

    expect(named.detail).toBe("Outlet repair 4:30–5:30 PM");
    expect(named.pill).toBe("Overlaps 30 min");
    expect(named.tone).toBe("warning");
    expect(timeOnly.detail).toBe("4:30–5:30 PM");
  });

  it("Given an overlapping tech then a free one, when the shared techRows runs, then the free tech comes first", () => {
    const techs = [mikeBusy, tech()];

    const rows = techRows(techs, NEW_YORK);

    expect(rows.map((row) => row.name)).toEqual(["Dani", "Mike"]);
  });

  it('Given no picked tech, when the shared mainButton runs, then it reads "Pick a tech" and is off; given Dani picked, then "Assign to Dani" (assign) or "Move to Dani" (move)', () => {
    const none = mainButton("assign", null);
    const assign = mainButton("assign", "Dani");
    const move = mainButton("move", "Dani");

    expect(none).toEqual({ label: "Pick a tech", disabled: true });
    expect(assign).toEqual({ label: "Assign to Dani", disabled: false });
    expect(move).toEqual({ label: "Move to Dani", disabled: false });
  });

  it('Given a busy tech with a clash and another free tech, when the shared busyText runs, then it gives the title, the overlap body, "Free at" the job\'s time and the free tech; with no clash, then the short body', () => {
    const dani = tech();
    const mikeNoClash = tech({ id: MIKE, name: "Mike", overlapMinutes: 30 });

    const busy = busyText({
      tech: mikeBusy,
      techs: [mikeBusy, dani],
      job: job(),
      timeZone: NEW_YORK,
      jobs: [outlet],
    });
    const short = busyText({
      tech: mikeNoClash,
      techs: [mikeNoClash],
      job: job(),
      timeZone: NEW_YORK,
      jobs: [],
    });

    expect(busy.title).toBe("Mike is busy then");
    expect(busy.body).toBe(
      "Mike has Outlet repair 4:30–5:30 PM. This job is 5:00–6:00 PM, so they overlap by 30 min.",
    );
    expect(busy.freeAt).toBe("Free at 5:00 PM");
    expect(busy.free.map((one) => one.name)).toEqual(["Dani"]);
    expect(short.body).toBe("Mike has another job then.");
  });

  it("Given codes job_not_open, validation_failed, not_found, null and an unknown code, when the shared assignErrorReason runs, then it gives the calendar's reasons; failureView adds Try again only for null and service_unavailable", () => {
    const send = { techId: DANI };
    const retry = vi.fn();

    const reasons = ["job_not_open", "validation_failed", "not_found", null, "teapot"].map(
      assignErrorReason,
    );
    const offline = failureView({ code: null, send }, retry);
    const down = failureView({ code: "service_unavailable", send }, retry);
    const changed = failureView({ code: "job_not_open", send }, retry);
    const none = failureView(null, retry);
    offline?.onRetry?.();

    expect(reasons).toEqual([
      "The job just changed. Check the calendar and pick a tech again.",
      "That tech can't take jobs now. Pick a tech again.",
      "This job is no longer there.",
      "Check your connection and try again.",
      "Something went wrong. Pick a tech again.",
    ]);
    expect(offline?.reason).toBe("Check your connection and try again.");
    expect(down?.onRetry).toBeTypeOf("function");
    expect(changed).toEqual({
      reason: "The job just changed. Check the calendar and pick a tech again.",
      onRetry: undefined,
    });
    expect(none).toBeNull();
    expect(retry).toHaveBeenCalledWith(send);
  });

  it("Given features/ui/index.ts, when it is read, then it exports timeLabel, timeText, rangeText, techRow, techRows, mainButton, busyText, isNetworkFailure, assignErrorReason and failureView", () => {
    const names = [
      "timeLabel",
      "timeText",
      "rangeText",
      "techRow",
      "techRows",
      "mainButton",
      "busyText",
      "isNetworkFailure",
      "assignErrorReason",
      "failureView",
    ];

    const kinds = names.map((name) => [name, typeof (ui as Record<string, unknown>)[name]]);

    expect(Object.fromEntries(kinds)).toEqual(
      Object.fromEntries(names.map((name) => [name, "function"])),
    );
  });
});
