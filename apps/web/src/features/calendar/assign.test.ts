// Spec: agent-os/specs/2026-12-15-2050-web-calendar-assign (Open the drawer, Tech list, Pick and
// preview, Tech busy, Assign error). Design: design/web/calendar-week-and-assign (Assign tech /
// Drawer, Tech busy, Move to another tech / Drawer, Assign tech / Error). The drawer's words and
// choices in plain .ts, tested in node. Examples use the design's frames: Thursday 2025-12-11,
// America/New_York (5:00 PM there is 22:00 UTC).
// Assumed shape of `assign.ts`:
// - drawerKind(status) -> "assign" | "move" | null
// - techRow(tech, { timeZone, jobs }) -> { name, detail, pill, pickable }
// - drawerNote({ kind, status, holder, picked }) -> string | null
// - mainButton(kind, pickedName | null) -> { label, disabled }
// - whenLine(job, now, timeZone) -> "Today, 5:00–6:00 PM · about 1 hour"
// - previewBlock(job, tech, calendar) -> { techId, startMinute, minutes, title, detail }
// - busyDialog({ tech, techs, job, timeZone, jobs }) -> { title, body, freeAt, free }
// - assignErrorReason(code) -> the banner's short reason
// B228 (agent-os/specs/2026-12-18-1930-calendar-assign-header), assumed:
// - headerLine({ status, job: FreeTechsJob | null, holder: string | null }) -> the line above the
//   title; job null while the free techs answer is loading or failed
// - customerLine(job: FreeTechsJob | null) -> the Customer row, or null for no row
import type { Calendar, CalendarJob, FreeTech, FreeTechsJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import * as shared from "../ui";
import {
  assignErrorReason,
  busyDialog,
  customerLine,
  drawerKind,
  drawerNote,
  headerLine,
  isNetworkFailure,
  mainButton,
  previewBlock,
  rangeText,
  techRow,
  whenLine,
} from "./assign";
import { timeLabel } from "./calendar";

const NEW_YORK = "America/New_York";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
const CARLOS = "0193b6a0-7c00-7000-8000-0000000000a1";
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
  start: "2025-12-11T22:00:00.000Z", // 5:00 PM in New York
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
  address: "Windsor Terrace",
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

const calendar = (jobs: CalendarJob[] = [job(), outlet]): Calendar => ({
  timeZone: NEW_YORK,
  from: "2025-12-11",
  days: 1,
  techs: [
    { id: DANI, name: "Dani" },
    { id: MIKE, name: "Mike" },
    { id: CARLOS, name: "Carlos" },
    { id: SARA, name: "Sara" },
  ],
  jobs,
});

const view = { timeZone: NEW_YORK, jobs: [job(), outlet] };

describe("assign which block opens what", () => {
  it("Given an owner with `job.assign` and a `new` or `offered` job block, when they click it, then the Assign tech drawer opens", () => {
    expect(drawerKind("new")).toBe("assign");
    expect(drawerKind("offered")).toBe("assign");
  });

  it('Given an `accepted` or `on_the_way` job block, when the owner clicks it, then the drawer opens titled "Move to another tech"', () => {
    expect(drawerKind("accepted")).toBe("move");
    expect(drawerKind("on_the_way")).toBe("move");
  });

  // B234 (Edan, issue 333): an arrived job can be taken back or moved too.
  it("Given an `arrived` job block, when the owner with `job.assign` clicks it, then the Move drawer opens", () => {
    expect(drawerKind("arrived")).toBe("move");
  });

  it("Given a `done` or `canceled` job block, when the owner clicks it, then no drawer opens", () => {
    expect(drawerKind("done")).toBeNull();
    expect(drawerKind("canceled")).toBeNull();
  });

  it('Given a `new` or `offered` job block, when the drawer opens, then When reads "Today, 5:00–6:00 PM · about 1 hour"', () => {
    const now = new Date("2025-12-11T19:40:00Z"); // 2:40 PM in New York

    const when = whenLine(job(), now, NEW_YORK);

    expect(when).toBe("Today, 5:00–6:00 PM · about 1 hour");
  });

  it('Given the 25-hour day when New York clocks go back (2026-11-01, now 12:30 AM), when a job is on 2026-11-02 at 10:00 AM, then When reads "Tomorrow", not the date', () => {
    const now = new Date("2026-11-01T04:30:00Z"); // 12:30 AM EDT; now + 24h is still Nov 1 there

    const when = whenLine(job({ start: "2026-11-02T15:00:00.000Z" }), now, NEW_YORK);

    expect(when).toMatch(/^Tomorrow, /);
  });
});

describe("assign tech list rows", () => {
  it('Given a free tech with only `freeFrom` 3:10 PM, when the row shows, then it reads the name, "Free from 3:10 PM" and a Free pill; with `freeFrom` and `freeUntil` both null, then "Free all day"', () => {
    const from = techRow(tech({ freeFrom: "2025-12-11T20:10:00.000Z" }), view);
    const allDay = techRow(tech({ id: CARLOS, name: "Carlos" }), view);

    expect(from).toMatchObject({
      name: "Dani",
      detail: "Free from 3:10 PM",
      pill: "Free",
      pickable: true,
    });
    expect(allDay).toMatchObject({ name: "Carlos", detail: "Free all day", pill: "Free" });
  });

  it('Given a free tech with only `freeUntil` 12:15 PM, when the row shows, then it reads "Free until 12:15 PM"; with both 10:30 AM and 1:00 PM, then "Free 10:30 AM–1:00 PM"', () => {
    const until = techRow(tech({ freeUntil: "2025-12-11T17:15:00.000Z" }), view);
    const both = techRow(
      tech({ freeFrom: "2025-12-11T15:30:00.000Z", freeUntil: "2025-12-11T18:00:00.000Z" }),
      view,
    );

    expect(until.detail).toBe("Free until 12:15 PM");
    expect(both.detail).toBe("Free 10:30 AM–1:00 PM");
  });

  it('Given a tech with `overlapMinutes` 30 and a clash 4:30–5:30 PM that is a calendar block, when the row shows, then it reads that block\'s job type and "4:30–5:30 PM" with an "Overlaps 30 min" pill; a clash not on the calendar reads the time only', () => {
    const named = techRow(mikeBusy, view);
    const unnamed = techRow(mikeBusy, { timeZone: NEW_YORK, jobs: [job()] });

    expect(named).toMatchObject({
      name: "Mike",
      detail: "Outlet repair 4:30–5:30 PM",
      pill: "Overlaps 30 min",
      pickable: true,
    });
    expect(unnamed.detail).toBe("4:30–5:30 PM");
    expect(unnamed.pill).toBe("Overlaps 30 min");
  });

  it('Given the move drawer, when the list shows, then the tech who holds the job (`current`) reads "Has this job now" with a Now pill and cannot be picked', () => {
    const row = techRow(tech({ current: true, freeFrom: "2025-12-11T15:00:00.000Z" }), view);

    expect(row).toMatchObject({ detail: "Has this job now", pill: "Now", pickable: false });
  });
});

describe("assign drawer notes", () => {
  it('Given the assign drawer of an `offered` job, when it shows, then the note under the list reads "Assigning ends the open offer."', () => {
    const offered = drawerNote({ kind: "assign", status: "offered", holder: null, picked: null });
    const fresh = drawerNote({ kind: "assign", status: "new", holder: null, picked: null });

    expect(offered).toBe("Assigning ends the open offer.");
    expect(fresh).toBeNull();
  });

  it('Given the move drawer of a job held by Dani, when it shows, then the note reads "Dani gets a push. The customer is not messaged."', () => {
    const note = drawerNote({ kind: "move", status: "accepted", holder: "Dani", picked: null });

    expect(note).toBe("Dani gets a push. The customer is not messaged.");
  });

  // Spec: agent-os/specs/2026-12-18-1800-take-back-any-status (B234, "Web notes")
  it('Given the assign drawer of a `new` job and Dani picked, when the note shows, then it reads "Dani gets a push right away."', () => {
    const note = drawerNote({ kind: "assign", status: "new", holder: null, picked: "Dani" });

    expect(note).toBe("Dani gets a push right away.");
  });

  it('Given the assign drawer of an `offered` job and Dani picked, when the note shows, then it reads "Assigning ends the open offer. Dani gets a push right away."; with no tech picked, "Assigning ends the open offer."', () => {
    const picked = drawerNote({ kind: "assign", status: "offered", holder: null, picked: "Dani" });
    const none = drawerNote({ kind: "assign", status: "offered", holder: null, picked: null });

    expect(picked).toBe("Assigning ends the open offer. Dani gets a push right away.");
    expect(none).toBe("Assigning ends the open offer.");
  });

  it('Given the move drawer of a job held by Dani and Mike picked, when the note shows, then it reads "Dani and Mike both get a push. The customer is not messaged."; with no tech picked, "Dani gets a push. The customer is not messaged."', () => {
    const picked = drawerNote({ kind: "move", status: "arrived", holder: "Dani", picked: "Mike" });
    const none = drawerNote({ kind: "move", status: "arrived", holder: "Dani", picked: null });

    expect(picked).toBe("Dani and Mike both get a push. The customer is not messaged.");
    expect(none).toBe("Dani gets a push. The customer is not messaged.");
  });
});

describe("assign pick and preview", () => {
  it('Given no tech is picked, when the drawer shows, then the main button reads "Pick a tech" and is off', () => {
    expect(mainButton("assign", null)).toEqual({ label: "Pick a tech", disabled: true });
    expect(mainButton("move", null)).toEqual({ label: "Pick a tech", disabled: true });
  });

  it('Given the owner picks Dani, when the row is picked, then the button reads "Assign to Dani" (move drawer: "Move to Dani")', () => {
    expect(mainButton("assign", "Dani")).toEqual({ label: "Assign to Dani", disabled: false });
    expect(mainButton("move", "Dani")).toEqual({ label: "Move to Dani", disabled: false });
  });

  it('Given the Day view and Dani picked for a 5:00–6:00 PM job, when the grid shows, then a dashed preview block reads the job type and "Dani · 5:00 PM · preview" in Dani\'s column at 5:00–6:00 PM', () => {
    const preview = previewBlock(job(), tech(), calendar());

    expect(preview).toEqual({
      techId: DANI,
      startMinute: 17 * 60,
      minutes: 60,
      title: "Drain cleaning",
      detail: "Dani · 5:00 PM · preview",
    });
  });

  it('Given a picked tech who overlaps, when the preview shows, then it reads "overlaps" instead of "preview"', () => {
    const preview = previewBlock(job(), mikeBusy, calendar());

    expect(preview.techId).toBe(MIKE);
    expect(preview.detail).toBe("Mike · 5:00 PM · overlaps");
  });
});

describe("assign tech busy dialog", () => {
  it('Given the assign answers 409 `tech_busy` for Mike whose Outlet repair is 4:30–5:30 PM and the job is 5:00–6:00 PM, when it lands, then a dialog reads "Mike is busy then" and says Mike has Outlet repair 4:30–5:30 PM and they overlap by 30 min', () => {
    const dialog = busyDialog({
      tech: mikeBusy,
      techs: [mikeBusy],
      job: job(),
      timeZone: NEW_YORK,
      jobs: view.jobs,
    });

    expect(dialog.title).toBe("Mike is busy then");
    expect(dialog.body).toContain("Mike has Outlet repair 4:30–5:30 PM");
    expect(dialog.body).toContain("5:00–6:00 PM");
    expect(dialog.body).toContain("overlap by 30 min");
  });

  it('Given that dialog and Dani, Carlos and Sara free in the list, when it shows, then "Free at 5:00 PM" lists Dani, Carlos and Sara; with no free tech the line does not show', () => {
    const free = [
      tech(),
      tech({ id: CARLOS, name: "Carlos" }),
      tech({ id: SARA, name: "Sara" }),
      mikeBusy,
    ];

    const withFree = busyDialog({
      tech: mikeBusy,
      techs: free,
      job: job(),
      timeZone: NEW_YORK,
      jobs: view.jobs,
    });
    const none = busyDialog({
      tech: mikeBusy,
      techs: [mikeBusy],
      job: job(),
      timeZone: NEW_YORK,
      jobs: view.jobs,
    });

    expect(withFree.freeAt).toBe("Free at 5:00 PM");
    expect(withFree.free.map((one) => one.name)).toEqual(["Dani", "Carlos", "Sara"]);
    expect(none.freeAt).toBeNull();
    expect(none.free).toEqual([]);
  });
});

describe("assign error reasons", () => {
  it("Given the answer is 409 `job_not_open` or `illegal_status_change`, when the banner shows, then the reason says the job changed and to check the calendar; given 400 `validation_failed`, then it says that tech can't take jobs now; given 404, then it says the job is no longer there", () => {
    const notOpen = assignErrorReason("job_not_open");
    const illegal = assignErrorReason("illegal_status_change");
    const invalid = assignErrorReason("validation_failed");
    const gone = assignErrorReason("not_found");

    expect(notOpen).toMatch(/changed/i);
    expect(notOpen).toMatch(/calendar/i);
    expect(illegal).toBe(notOpen);
    expect(invalid).toMatch(/can't take jobs now/i);
    expect(gone).toMatch(/no longer there/i);
    expect(new Set([notOpen, invalid, gone]).size).toBe(3);
  });
});

// Spec: agent-os/specs/2026-12-18-1930-calendar-assign-header (Drawer header, Customer row)
const header = (parts: Partial<FreeTechsJob> = {}): FreeTechsJob => ({
  number: 11852,
  customerName: "Jordan Patel",
  quotedPriceCents: 9500,
  offeredTo: 2,
  ...parts,
});

describe("calendar assign drawer header", () => {
  it('Given the assign drawer of `offered` job #11852 offered to 2, when the free techs answer lands, then the line above the title reads "#11852 · Needs a tech · offered to 2"', () => {
    const job = header();

    const line = headerLine({ status: "offered", job, holder: null });

    expect(line).toBe("#11852 · Needs a tech · offered to 2");
  });

  it('Given the assign drawer of a `new` job #11853 (offeredTo 0), when the answer lands, then the line reads "#11853 · Needs a tech"', () => {
    const job = header({ number: 11853, offeredTo: 0 });

    const line = headerLine({ status: "new", job, holder: null });

    expect(line).toBe("#11853 · Needs a tech");
  });

  it('Given the move drawer of `accepted` job #11838 held by Dani, when the answer lands, then the line reads "#11838 · Accepted · Dani"', () => {
    const job = header({ number: 11838, offeredTo: 0 });

    const line = headerLine({ status: "accepted", job, holder: "Dani" });

    expect(line).toBe("#11838 · Accepted · Dani");
  });

  it("Given the free techs answer is loading or failed, when the drawer shows, then the line reads the status alone, as before", () => {
    const offered = headerLine({ status: "offered", job: null, holder: null });
    const accepted = headerLine({ status: "accepted", job: null, holder: "Dani" });

    expect([offered, accepted]).toEqual(["Needs a tech", "Accepted"]);
  });
});

describe("calendar assign customer row", () => {
  it('Given customerName "Jordan Patel" and quotedPriceCents 9500, when the drawer shows, then a Customer row under Where reads "Jordan Patel · $95 quoted"', () => {
    const job = header();

    const line = customerLine(job);

    expect(line).toBe("Jordan Patel · $95 quoted");
  });

  it('Given quotedPriceCents 12550, when the row shows, then the price reads "$125.50 quoted"', () => {
    const job = header({ quotedPriceCents: 12550 });

    const line = customerLine(job);

    expect(line).toBe("Jordan Patel · $125.50 quoted");
  });

  it("Given a customer name and no quoted price, when the drawer shows, then the Customer row reads the name only", () => {
    const job = header({ quotedPriceCents: null });

    const line = customerLine(job);

    expect(line).toBe("Jordan Patel");
  });

  it('Given no customer name and quotedPriceCents 30000, when the drawer shows, then the Customer row reads "$300 quoted"', () => {
    const job = header({ customerName: null, quotedPriceCents: 30000 });

    const line = customerLine(job);

    expect(line).toBe("$300 quoted");
  });

  it("Given no customer name and no quoted price, or the answer is loading or failed, when the drawer shows, then no Customer row shows", () => {
    const job = header({ customerName: null, quotedPriceCents: null });

    const lines = [customerLine(job), customerLine(null)];

    expect(lines).toEqual([null, null]);
  });
});

// Spec: agent-os/specs/2026-12-18-2131-shared-assign-helpers (B263, one shared door)
describe("calendar uses the shared assign helpers", () => {
  it("Given the calendar feature, when its rangeText, techRow, assignErrorReason, isNetworkFailure (assign.ts) and timeLabel (calendar.ts) are compared with features/ui, then they are the same functions", () => {
    const ours = { rangeText, techRow, assignErrorReason, isNetworkFailure, timeLabel };

    const theirs = {
      rangeText: shared.rangeText,
      techRow: shared.techRow,
      assignErrorReason: shared.assignErrorReason,
      isNetworkFailure: shared.isNetworkFailure,
      timeLabel: shared.timeLabel,
    };

    for (const name of Object.keys(ours) as (keyof typeof ours)[]) {
      expect(theirs[name], name).toBeTypeOf("function");
      expect(ours[name], name).toBe(theirs[name]);
    }
  });
});
