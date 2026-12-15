// Spec: agent-os/specs/2026-12-14-2350-web-calendar (Permissions) and
// agent-os/specs/2026-12-15-0010-web-week-view: the page asks `calendarRequest(view, day)` of the
// first business by id. No network: getApi is a fake.
import { getCalendar } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as { route: unknown; input: unknown }[]);
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: unknown, input: unknown) => {
      calls.push({ route, input });
      return {
        ok: true,
        value: { timeZone: "America/Chicago", from: "2026-12-11", days: 1, techs: [], jobs: [] },
      };
    },
  }),
}));

describe("calendar api", () => {
  it("Given a person with `job.view_all` in two businesses, when the page opens, then it asks the calendar of the first business by id with `days` 1", async () => {
    const { readCalendar } = await import("./api");
    const A = "0193b6a0-7c00-7000-8000-00000000000a";

    await readCalendar(A, "day", "2026-12-11");

    expect(calls[0]?.route).toBe(getCalendar);
    expect(calls[0]?.input).toEqual({ query: { businessId: A, from: "2026-12-11", days: 1 } });
  });

  it("Given a person with `job.view_all` in two businesses, when the Week view opens, then it asks the calendar of the first business by id from Monday with `days` 7", async () => {
    const { readCalendar } = await import("./api");
    const A = "0193b6a0-7c00-7000-8000-00000000000a";
    calls.length = 0;

    await readCalendar(A, "week", "2025-12-11");

    expect(calls[0]?.route).toBe(getCalendar);
    expect(calls[0]?.input).toEqual({ query: { businessId: A, from: "2025-12-08", days: 7 } });
  });
});
