// Spec: agent-os/specs/2026-12-24-0040-phone-calendar-v4 (B506): what New job gets from a free hour that was
// pressed. From 2026-12-15-0110-calendar-slot-new-job stay: the business time zone and the permissions.
import { describe, expect, it } from "vitest";
import { type DayView, emptyDay } from "./day-list";
import { A, B, DANI, NOW, NY, OWNER, roles, week } from "./fake-week";
import { newJobParams } from "./slot";

const WEDNESDAY = "2026-12-23";

/** Presses an hour of an empty day: New job's route params, or null when it can't be pressed. */
function press(label: string, parts: Partial<DayView> = {}) {
  const empty = emptyDay({
    week: week([]),
    timeZone: NY,
    day: WEDNESDAY,
    from: WEDNESDAY,
    techId: null,
    now: NOW,
    businessId: A,
    businesses: roles({ [A]: OWNER, [B]: OWNER }),
    opens: () => null,
    ...parts,
  });
  const slot = empty?.hours.find((hour) => hour.label === label)?.slot;
  return slot ? newJobParams(slot) : null;
}

describe("a free hour that is pressed", () => {
  it("Given a free hour ahead, when pressed, then New job opens in this business at that hour of that day, business time", () => {
    const params = press("6 PM");

    // 6:00 PM in New York.
    expect(params).toEqual({ businessId: A, scheduledAt: "2026-12-23T23:00:00.000Z" });
  });

  it("Given a business in another time zone, when the same hour is pressed, then it is that business's hour", () => {
    const chicago = {
      week: week([], { timeZone: "America/Chicago" }),
      timeZone: "America/Chicago",
    };

    const params = press("6 PM", chicago);

    expect(params?.scheduledAt).toBe("2026-12-24T00:00:00.000Z");
  });

  it("Given a tech is picked, when a free hour is pressed, then New job has that tech; with Everyone it has none", () => {
    const withDani = press("9 AM", { techId: DANI });
    const everyone = press("9 AM");

    expect(withDani).toMatchObject({ techId: DANI, techName: "Dani" });
    expect(everyone).not.toBeNull();
    expect(everyone).not.toHaveProperty("techId");
    expect(everyone).not.toHaveProperty("techName");
  });

  it("Given no `job.assign`, then a pressed hour sends no tech", () => {
    const businesses = roles({ [A]: ["job.view_all", "job.create"] });

    const params = press("9 AM", { techId: DANI, businesses });

    expect(params).toEqual({ businessId: A, scheduledAt: "2026-12-23T14:00:00.000Z" });
  });

  it("Given a person in businesses A and B, when they press an hour on B's calendar, then New job is for B, by B's permissions", () => {
    const params = press("9 AM", { businessId: B });
    const onlyInA = press("9 AM", {
      businessId: B,
      businesses: roles({ [A]: OWNER, [B]: ["job.view_all"] }),
    });

    expect(params?.businessId).toBe(B);
    expect(onlyInA).toBeNull();
  });
});
