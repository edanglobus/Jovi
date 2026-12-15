// Spec: agent-os/specs/2026-12-15-0025-my-schedule
import type { MySchedule } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { getMySchedule } from "./get-my-schedule";

const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";

const schedule: MySchedule = { businesses: [], jobs: [] };

describe("getMySchedule", () => {
  it("given the caller and the days asked, when the schedule is read, then the repo's schedule comes back for that caller, first day and days", async () => {
    const asked: unknown[][] = [];
    const read = getMySchedule({
      schedules: {
        read: async (...args: unknown[]) => {
          asked.push(args);
          return schedule;
        },
      },
    });

    expect(await read(MIKE, "2026-12-15", 3)).toEqual(schedule);
    expect(await read(MIKE, undefined, 7)).toEqual(schedule);

    expect(asked).toEqual([
      [MIKE, "2026-12-15", 3],
      [MIKE, undefined, 7],
    ]);
  });
});
