// Spec: agent-os/specs/2026-12-15-0110-calendar-slot-new-job (Slot, Permissions)
// The app has no component test runner, so these test the slot logic the Day view and sheet call.
import type { Calendar, CalendarJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { newJobParams, SLOT_MINUTES, slotFromTap, slotSheet } from "./slot";

const NY = "America/New_York";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const OWNER = ["job.view_all", "job.create", "job.assign"];
// 10:00 AM in New York on Dec 11.
const MORNING = new Date("2026-12-11T15:00:00.000Z");

const job = (parts: Partial<CalendarJob> = {}): CalendarJob => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  status: "accepted",
  urgent: false,
  techId: MIKE,
  jobType: { name: "Outlet repair", icon: "outlet" },
  address: "1 Main St",
  // 4:30 PM in New York.
  start: "2026-12-11T21:30:00.000Z",
  minutes: 60,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
  ...parts,
});

const calendar = (parts: Partial<Calendar> = {}): Calendar => ({
  timeZone: NY,
  from: "2026-12-11",
  days: 1,
  techs: [
    { id: ANN, name: "Ann" },
    { id: MIKE, name: "Mike" },
  ],
  jobs: [],
  ...parts,
});

const tap = (parts: Partial<Parameters<typeof slotFromTap>[0]> = {}) =>
  slotFromTap({
    calendar: calendar(),
    businessId: BUSINESS,
    techId: MIKE,
    // 6:10 PM
    minute: 18 * 60 + 10,
    now: MORNING,
    actions: OWNER,
    ...parts,
  });

describe("slotFromTap", () => {
  it("Given the Day view of Dec 11 in America/New_York, when the owner taps Mike's column at 6:10 PM, then the slot is Mike at 2026-12-11 18:00 business time (`scheduledAt` 2026-12-11T23:00:00.000Z)", () => {
    const slot = tap();

    expect(slot).toMatchObject({
      businessId: BUSINESS,
      techId: MIKE,
      techName: "Mike",
      scheduledAt: "2026-12-11T23:00:00.000Z",
    });
  });

  it("Given a tap at 6:40 PM, when the slot is made, then it starts at 6:30 PM (30-minute steps)", () => {
    const slot = tap({ minute: 18 * 60 + 40 });

    expect(SLOT_MINUTES).toBe(30);
    expect(slot?.scheduledAt).toBe("2026-12-11T23:30:00.000Z");
  });

  it("Given a tap in the Unassigned column, when the slot is made, then it has the time and no tech", () => {
    const slot = tap({ techId: null });

    expect(slot).toMatchObject({
      techId: null,
      techName: null,
      scheduledAt: "2026-12-11T23:00:00.000Z",
    });
  });

  it("Given a slot that starts before the business's now, when the owner taps it, then no sheet opens", () => {
    // 7:00 PM in New York: the 6:00 PM slot has passed.
    const evening = new Date("2026-12-12T00:00:00.000Z");

    // 5:59 PM: the 6:00 PM slot is still ahead.
    const justBefore = new Date("2026-12-11T22:59:00.000Z");

    const slot = tap({ now: evening });
    const ahead = tap({ now: justBefore });

    expect(slot).toBeNull();
    expect(ahead?.scheduledAt).toBe("2026-12-11T23:00:00.000Z");
  });

  it("Given a tap on a job block, when it lands, then no slot is made", () => {
    const busy = calendar({ jobs: [job()] });

    // 5:00 PM, inside Mike's 4:30-5:30 PM outlet repair.
    const slot = tap({ calendar: busy, minute: 17 * 60 });
    // The same time in Ann's column, and Mike right after the block, are empty space.
    const annSlot = tap({ calendar: busy, techId: ANN, minute: 17 * 60 });
    const afterBlock = tap({ calendar: busy, minute: 17 * 60 + 30 });

    expect(slot).toBeNull();
    expect(annSlot).toMatchObject({ techId: ANN, scheduledAt: "2026-12-11T22:00:00.000Z" });
    expect(afterBlock).toMatchObject({ techId: MIKE, scheduledAt: "2026-12-11T22:30:00.000Z" });
  });
});

describe("slotSheet", () => {
  it('Given Mike\'s slot, when the sheet shows, then it reads "New job at 6:00 PM with Mike?" with chips "Today 6:00 PM" and "Mike" and the button "Review scheduled job"; for an Unassigned slot it reads "New job at 6:00 PM?" with only the time chip', () => {
    const mikes = tap();
    const unassigned = tap({ techId: null });

    const mikeSheet = mikes && slotSheet(mikes, { now: MORNING, timeZone: NY });
    const unassignedSheet = unassigned && slotSheet(unassigned, { now: MORNING, timeZone: NY });

    expect(mikeSheet).toEqual({
      title: "New job at 6:00 PM with Mike?",
      chips: ["Today 6:00 PM", "Mike"],
      button: "Review scheduled job",
    });
    expect(unassignedSheet).toEqual({
      title: "New job at 6:00 PM?",
      chips: ["Today 6:00 PM"],
      button: "Review scheduled job",
    });
  });
});

describe("newJobParams", () => {
  it("Given \"Review scheduled job\", when it is tapped, then New job opens with the calendar's `businessId`, the slot's `scheduledAt` and the tech's id and name", () => {
    const slot = tap();

    const params = slot && newJobParams(slot);

    expect(params).toEqual({
      businessId: BUSINESS,
      scheduledAt: "2026-12-11T23:00:00.000Z",
      techId: MIKE,
      techName: "Mike",
    });
  });
});

describe("slot permissions", () => {
  it("Given a person with `job.view_all` but without `job.create` in the calendar's business, when they tap a slot, then no sheet opens", () => {
    const slot = tap({ actions: ["job.view_all"] });
    const withCreate = tap({ actions: ["job.view_all", "job.create"] });

    expect(slot).toBeNull();
    expect(withCreate?.scheduledAt).toBe("2026-12-11T23:00:00.000Z");
  });

  it("Given a person with `job.create` but without `job.assign` there, when they tap a tech's slot, then the sheet has only the time and New job gets no tech", () => {
    const slot = tap({ actions: ["job.view_all", "job.create"] });

    const sheet = slot && slotSheet(slot, { now: MORNING, timeZone: NY });
    const params = slot && newJobParams(slot);

    expect(sheet?.title).toBe("New job at 6:00 PM?");
    expect(sheet?.chips).toEqual(["Today 6:00 PM"]);
    expect(params).toEqual({ businessId: BUSINESS, scheduledAt: "2026-12-11T23:00:00.000Z" });
  });

  it("Given a person in businesses A and B, when they tap a slot on B's calendar, then Create job and assign name business B", () => {
    const slot = tap({ businessId: OTHER_BUSINESS });

    const params = slot && newJobParams(slot);

    expect(params?.businessId).toBe(OTHER_BUSINESS);
  });
});
