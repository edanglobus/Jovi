// Spec: agent-os/specs/2026-12-23-1645-phone-tech-job-page (B378): the steps and the line under the job type.
import { getJobWork, type Job, type JobWork, statusTexts } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { pendingMove, type SavedAction } from "./close-outbox";
import { jobDetailRows } from "./job-details";
import { headLine, jobSteps, placeOf } from "./job-page";
import { jobButtons } from "./work";

const zone = { locale: "en-US", timeZone: "America/New_York" };
const now = new Date("2026-12-23T14:00:00.000Z");

const baseJob: Job = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "accepted",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  address: "12 Oak St, Austin, TX 78701",
  scheduledAt: "2026-12-23T15:30:00.000Z",
  urgent: false,
  quotedPriceCents: 18500,
  leadSource: null,
  notes: "Dog in the yard",
  customFields: {},
  createdAt: "2026-12-14T03:00:00.000Z",
  number: 1042,
  stuck: false,
  durationMinutes: 60,
};
const workWith = (job: Partial<Job> = {}, name: string | null = "Sarah Miller"): JobWork => ({
  job: { ...baseJob, ...job },
  jobType: { name: "Lockout", icon: "lock" },
  customFieldList: [{ key: "lock", label: "Lock", value: "Deadbolt" }],
  customer: { name, phone: "+15555550100", email: null },
});

describe("the steps", () => {
  it('Given a job that is accepted, on the way or arrived, then the steps read "Accepted", "On the way", "Arrived", "Done" from the shared status words, and the current one is the job\'s status', () => {
    const steps = (["accepted", "on_the_way", "arrived"] as const).map(jobSteps);

    const shared = [
      statusTexts["status.accepted"],
      statusTexts["status.on_the_way"],
      statusTexts["status.arrived"],
      statusTexts["status.done"],
    ];
    expect(shared).toEqual(["Accepted", "On the way", "Arrived", "Done"]);
    expect(steps.map((step) => step?.names)).toEqual([shared, shared, shared]);
    // Counted from 1: how many bars are filled.
    expect(steps.map((step) => step?.current)).toEqual([1, 2, 3]);
  });

  it('Given the steps, then a screen reader hears one line: "Step 2 of 4, On the way"', () => {
    const steps = jobSteps("on_the_way");

    expect(steps?.label).toBe("Step 2 of 4, On the way");
  });

  it("Given a move saved offline, then the steps and the main button follow the saved status", () => {
    const { id: jobId, businessId, status: serverStatus } = baseJob;
    const saved: SavedAction = {
      kind: "move",
      key: "move-1",
      businessId,
      jobId,
      body: { businessId, status: "on_the_way" },
      savedAt: 1,
      notSent: null,
    };

    const pending = pendingMove([saved], jobId);
    const status = pending?.status ?? serverStatus;

    expect(jobSteps(status)?.current).toBe(2);
    expect(jobButtons(status, true, false, pending !== null).step?.to).toBe("arrived");
  });
});

describe("the line under the job type", () => {
  it('Given a customer, a time today and 60 minutes, then the line under the job type reads "Sarah Miller · Today 10:30 AM, about 1 hour"; on another day it has the date', () => {
    const today = headLine(workWith(), zone, now);
    const tomorrow = headLine(workWith({ scheduledAt: "2026-12-24T15:30:00.000Z" }), zone, now);

    expect(today).toBe("Sarah Miller · Today 10:30 AM, about 1 hour");
    expect(tomorrow).toBe("Sarah Miller · Dec 24, 2026, 10:30 AM, about 1 hour");
  });

  // Moved from job-details.test.ts: the Time row is in this line now.
  it("Given a time that is today in one zone and tomorrow in another, then the day follows the given zone", () => {
    const lateNow = new Date("2026-12-24T03:00:00.000Z");
    const work = workWith({ scheduledAt: "2026-12-24T06:30:00.000Z" });

    const losAngeles = headLine(work, { ...zone, timeZone: "America/Los_Angeles" }, lateNow);
    const newYork = headLine(work, zone, lateNow);

    expect(losAngeles).toBe("Sarah Miller · Today 10:30 PM, about 1 hour");
    expect(newYork).toBe("Sarah Miller · Dec 24, 2026, 1:30 AM, about 1 hour");
  });

  it("Given no time, then the line is only the customer; given no name, then the phone number stands in its place", () => {
    const noTime = headLine(workWith({ scheduledAt: null }), zone, now);
    const noName = headLine(workWith({}, null), zone, now);
    const neither = headLine(workWith({ scheduledAt: null }, null), zone, now);

    expect(noTime).toBe("Sarah Miller");
    expect(noName).toBe("555-555-0100 · Today 10:30 AM, about 1 hour");
    expect(neither).toBe("555-555-0100");
  });

  it("Given a job kept offline, then the same line, rows and address show from the saved copy", () => {
    const work = workWith();

    // The saved copy is JSON, checked with the answer's own schema (my-schedule saved reads).
    const readBack = getJobWork.response.schema.parse(JSON.parse(JSON.stringify(work)));

    expect(headLine(readBack, zone, now)).toBe("Sarah Miller · Today 10:30 AM, about 1 hour");
    expect(jobDetailRows(readBack, zone)).toEqual(jobDetailRows(work, zone));
    expect(readBack.job.address).toBe("12 Oak St, Austin, TX 78701");
  });
});

// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 1
describe("where to go", () => {
  it("Given an address, then the street stands apart from the city", () => {
    expect(placeOf("230 Highland Avenue, Springfield, NJ 07081")).toEqual({
      street: "230 Highland Avenue",
      city: "Springfield, NJ 07081",
    });
  });

  it("Given an address with no comma, then the head shows it whole on one line", () => {
    expect([placeOf("Back lot"), placeOf("Back lot, "), placeOf(", Austin")]).toEqual([
      { street: "Back lot" },
      { street: "Back lot" },
      { street: "Austin" },
    ]);
  });
});
