// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras (Web Choose a tech). Design:
// design/web/calendar-week-and-assign (Assign tech / Drawer, Tech busy, Assign error). The jobs
// drawer's own assign words in plain .ts (nothing from features/calendar, B228), tested in node.
// Times: 2026-12-18 in America/Chicago (3:10 PM there is 21:10 UTC).
// Assumed shape of `assign.ts`:
// - chooseTechShown(status, canAssign) -> boolean
// - techRows(techs, timeZone) -> { id, name, detail, pill, tone, pickable }[], free first
// - mainButton(pickedName | null) -> { label, disabled }
// - busyButtons() -> { main, anyway } labels of the Tech busy dialog
// - assignErrorReason(code | null) -> the Assign error banner's reason (the calendar's words)
import type { FreeTech, JobStatus } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import * as shared from "../ui";
import {
  assignErrorReason,
  busyButtons,
  chooseTechShown,
  isNetworkFailure,
  mainButton,
  rangeText,
  techRows,
} from "./assign";

const CHICAGO = "America/Chicago";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";
const OUTLET = "0193b6a0-7c00-7000-8000-0000000000c2";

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

describe("jobs drawer Choose a tech (B255)", () => {
  it("Given a new or offered job and job.assign, when the drawer shows, then the footer has Choose a tech; an accepted, done or canceled job, or no job.assign, has none", () => {
    const statuses: JobStatus[] = ["new", "offered", "accepted", "on_the_way", "done", "canceled"];

    const withAssign = statuses.map((status) => chooseTechShown(status, true));
    const withoutAssign = statuses.map((status) => chooseTechShown(status, false));

    expect(withAssign).toEqual([true, true, false, false, false, false]);
    expect(withoutAssign).toEqual([false, false, false, false, false, false]);
  });

  it('Given Choose a tech is pressed, when the techs load, then each tech shows name, detail and a "Free" or "Overlaps 30 min" pill, free first', () => {
    const techs = [
      tech({
        id: MIKE,
        name: "Mike",
        overlapMinutes: 30,
        clashes: [{ jobId: OUTLET, start: "2026-12-18T22:30:00.000Z", minutes: 60 }],
      }),
      tech({ id: SARA, name: "Sara", freeFrom: "2026-12-18T21:10:00.000Z" }),
      tech(),
    ];

    const rows = techRows(techs, CHICAGO);

    expect(rows.map(({ id, name, detail, pill }) => ({ id, name, detail, pill }))).toEqual([
      { id: SARA, name: "Sara", detail: "Free from 3:10 PM", pill: "Free" },
      { id: DANI, name: "Dani", detail: "Free all day", pill: "Free" },
      { id: MIKE, name: "Mike", detail: "4:30–5:30 PM", pill: "Overlaps 30 min" },
    ]);
  });

  // Spec: agent-os/specs/2026-12-26-0100-team-notes-days-off (B624)
  it("Given a tech who is off on the job's day, then they come after who is free, say until when, and can be picked", () => {
    const rows = techRows(
      [tech({ offUntil: "2027-01-02" }), tech({ id: SARA, name: "Sara" })],
      CHICAGO,
    );

    expect(rows.map(({ id, detail, pill, pickable }) => [id, detail, pill, pickable])).toEqual([
      [SARA, "Free all day", "Free", true],
      [DANI, "Off through Jan 2", "Off", true],
    ]);
  });

  it("Given a tech who is off and has a job then too, then the row says off: that is why they are not free", () => {
    const clashes = [{ jobId: DANI, start: "2027-01-02T20:00:00.000Z", minutes: 60 }];
    const [row] = techRows(
      [tech({ offUntil: "2027-01-02", overlapMinutes: 30, clashes })],
      CHICAGO,
    );

    expect(row?.detail).toBe("Off through Jan 2");
  });

  it('Given no tech is picked, when the button shows, then it reads "Pick a tech" and is off; given Dani is picked, it reads "Assign to Dani"', () => {
    const none = mainButton(null);
    const dani = mainButton("Dani");

    expect(none).toEqual({ label: "Pick a tech", disabled: true });
    expect(dani).toEqual({ label: "Assign to Dani", disabled: false });
  });

  it('Given the assign answers 409 tech_busy, when the dialog shows, then it offers "Pick another tech" first and "Assign anyway"', () => {
    const buttons = busyButtons();

    expect(buttons).toEqual({ main: "Pick another tech", anyway: "Assign anyway" });
  });

  it("Given the assign answers 409 job_not_open, when the list shows, then the Assign error banner gives the calendar's reason", () => {
    const reason = assignErrorReason("job_not_open");

    expect(reason).toBe("The job just changed. Check the calendar and pick a tech again.");
  });
});

// Spec: agent-os/specs/2026-12-18-2131-shared-assign-helpers (B263, one shared door)
describe("jobs drawer uses the shared assign helpers", () => {
  it("Given the jobs feature, when its rangeText, techRows, assignErrorReason and isNetworkFailure (assign.ts) are compared with features/ui, then they are the same functions, and its mainButton gives the shared assign labels", () => {
    const ours = { rangeText, techRows, assignErrorReason, isNetworkFailure };

    const theirs = {
      rangeText: shared.rangeText,
      techRows: shared.techRows,
      assignErrorReason: shared.assignErrorReason,
      isNetworkFailure: shared.isNetworkFailure,
    };
    const labels = [null, "Dani"].map((name) => mainButton(name));

    for (const name of Object.keys(ours) as (keyof typeof ours)[]) {
      expect(theirs[name], name).toBeTypeOf("function");
      expect(ours[name], name).toBe(theirs[name]);
    }
    expect(shared.mainButton).toBeTypeOf("function");
    expect(labels).toEqual([null, "Dani"].map((name) => shared.mainButton("assign", name)));
  });
});
