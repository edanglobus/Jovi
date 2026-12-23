// Spec: agent-os/specs/2026-12-14-2350-web-calendar (Permissions) and
// agent-os/specs/2026-12-15-0010-web-week-view: the page asks `calendarRequest(view, day)` of the
// first business by id. agent-os/specs/2026-12-15-2050-web-calendar-assign (Assign and move,
// Permissions): free techs, assign and move carry the shown business and the job id.
// No network: getApi is a fake.
import { assignJob, getCalendar, getFreeTechs, takeBackJob } from "@jovi/shared";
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
    expect(calls[0]?.input).toEqual({
      query: { businessId: A, from: "2026-12-11", days: 1, includeCanceled: "true" },
    });
  });

  it("Given a person with `job.view_all` in two businesses, when the Week view opens, then it asks the calendar of the first business by id from Monday with `days` 7", async () => {
    const { readCalendar } = await import("./api");
    const A = "0193b6a0-7c00-7000-8000-00000000000a";
    calls.length = 0;

    await readCalendar(A, "week", "2025-12-11");

    expect(calls[0]?.route).toBe(getCalendar);
    expect(calls[0]?.input).toEqual({
      query: { businessId: A, from: "2025-12-08", days: 7, includeCanceled: "true" },
    });
  });

  it("Given the shown business is A, when the drawer asks free techs, then the call carries business A's id and the job id", async () => {
    const { readFreeTechs } = await import("./api");
    const A = "0193b6a0-7c00-7000-8000-00000000000a";
    const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
    calls.length = 0;

    await readFreeTechs(A, JOB);

    expect(calls[0]?.route).toBe(getFreeTechs);
    expect(calls[0]?.input).toEqual({ params: { jobId: JOB }, query: { businessId: A } });
  });

  it("Given Dani picked on a `new` or `offered` job, when the owner presses Assign to Dani, then `POST /v1/jobs/{jobId}/assign` is sent with the business id, Dani's id and `allowOverlap` false", async () => {
    const { assignTech } = await import("./api");
    const A = "0193b6a0-7c00-7000-8000-00000000000a";
    const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
    const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
    calls.length = 0;

    await assignTech(A, JOB, DANI, false);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.route).toBe(assignJob);
    expect(calls[0]?.input).toEqual({
      params: { jobId: JOB },
      body: { businessId: A, techId: DANI, allowOverlap: false },
    });
  });

  it("Given Mike picked on an `accepted` job held by Dani, when the owner presses Move to Mike, then `POST /v1/jobs/{jobId}/take-back` is sent with the business id, Mike's id and `allowOverlap` false", async () => {
    const { moveTech } = await import("./api");
    const A = "0193b6a0-7c00-7000-8000-00000000000a";
    const JOB = "0193b6a0-7c00-7000-8000-0000000000c3";
    const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";
    calls.length = 0;

    await moveTech(A, JOB, MIKE, false);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.route).toBe(takeBackJob);
    expect(calls[0]?.input).toEqual({
      params: { jobId: JOB },
      body: { businessId: A, techId: MIKE, allowOverlap: false },
    });
  });
});
