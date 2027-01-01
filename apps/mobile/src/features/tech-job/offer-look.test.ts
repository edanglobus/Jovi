// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Today, the tech, B900): what an offer says side by side.
import { describe, expect, it } from "vitest";
import { at, NOW, offer, schedule, scheduled } from "../../../test/today.fake";
import { busyTimes, offerLook, zoneIn } from "./offer-look";

const view = { now: NOW, timeZone: "America/Chicago", busy: [] };
const at215 = offer("c1", {
  scheduledAt: at("14:15"),
  jobType: { name: "Lockout", icon: "key" },
  area: "Springfield",
});

describe("what an offer says", () => {
  it("Given a price, then the time leads, and what the tech keeps stands over the price", () => {
    const look = offerLook({ ...at215, priceCents: 15000, keepPercent: 35, keepCents: 5250 }, view);
    expect(look).toMatchObject({
      title: "2:15 PM, lockout",
      line: "Springfield",
      good: "fits your day",
      amount: { value: "$52.50", under: "of $150" },
      note: null,
      takesBoth: false,
    });
  });

  it("Given no price yet, then the percent, and what this job type usually leaves", () => {
    const look = offerLook(
      { ...at215, keepPercent: 35, usualKeep: { fromCents: 7700, toCents: 11200 } },
      view,
    );
    expect(look.amount).toEqual({ value: "35%", under: "no price yet" });
    expect(look.note).toEqual({ text: "Usually $77 to $112 for you", isWarning: false });
    const same = { ...at215, keepPercent: 35, usualKeep: { fromCents: 5000, toCents: 5000 } };
    expect(offerLook(same, view).note?.text).toBe("Usually $50 for you");
  });

  it("Given too few past jobs, or an API that says no money, then nothing is made up", () => {
    expect(offerLook({ ...at215, keepPercent: 35 }, view).note).toBeNull();
    expect(offerLook(at215, view).amount).toBeNull();
  });

  it("Given a job for now, urgent, on another day, or named in capitals, then the title says it right", () => {
    expect(offerLook({ ...at215, scheduledAt: null, urgent: true }, view)).toMatchObject({
      title: "Now, lockout",
      line: "Urgent, Springfield",
    });
    const tomorrow = { ...at215, scheduledAt: at("08:30", "2026-12-23") };
    expect(offerLook(tomorrow, view).title).toBe("Wed, Dec 23, 8:30 AM, lockout");
    const ac = { ...at215, jobType: { name: "AC repair", icon: "key" } };
    expect(offerLook(ac, view).title).toBe("2:15 PM, AC repair");
  });

  it("Given a job of theirs at that time, then it says which, and it wins over the usual price", () => {
    const jobs = [scheduled("d1", "14:00", { minutes: 60 }), scheduled("d2", "18:00")];
    const busy = busyTimes(schedule(jobs), []);
    const usual = { fromCents: 7700, toCents: 11200 };
    const look = offerLook({ ...at215, usualKeep: usual }, { ...view, busy });
    expect(look.note).toEqual({ text: "You have another job at 2:00 PM", isWarning: true });
    expect(look.takesBoth).toBe(true);
    expect(look.good).toBeNull();
    // Their day is not read: nobody knows.
    expect(offerLook(at215, { ...view, busy: null }).good).toBeNull();
  });

  it("Given a business on their schedule, then the times are its own; else the phone's", () => {
    const zoneOf = zoneIn(schedule([]), "Asia/Jerusalem");
    expect(zoneOf(offer("c1"))).toBe("America/Chicago");
    expect(zoneOf(offer("c1", { businessId: "0193b6a0-7c00-7000-8000-00000000000c" }))).toBe(
      "Asia/Jerusalem",
    );
  });

  it("Given their job ends when the offer starts, or starts an hour after, then nothing clashes", () => {
    const jobs = [
      scheduled("d1", "13:15", { minutes: 60 }),
      scheduled("d2", "15:15", { minutes: 60 }),
    ];
    const look = offerLook(at215, { ...view, busy: busyTimes(schedule(jobs), []) });
    expect(look.takesBoth).toBe(false);
  });
});
