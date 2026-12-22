// Spec: agent-os/specs/2026-12-15-0107-free-techs
// Overlap, free times and order live in jobs.free_techs (supabase/tests/free_techs.sql); the use
// case asks the repo for that caller, business and job and says when there is no such job.
import type { FreeTechs } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { getFreeTechs } from "./get-free-techs";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSY_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";

const answer: FreeTechs = {
  jobId: JOB,
  timeZone: "America/New_York",
  start: "2026-12-15T22:00:00.000Z",
  minutes: 60,
  techs: [
    {
      id: MIKE,
      name: "Mike",
      current: false,
      overlapMinutes: 30,
      freeFrom: null,
      freeUntil: null,
      jobsThatDay: 0,
      clashes: [{ jobId: BUSY_JOB, start: "2026-12-15T21:30:00.000Z", minutes: 60 }],
    },
  ],
  job: { number: 1852, customerName: "Jordan Patel", quotedPriceCents: 9500, offeredTo: 2 },
};

function fakeRepo(found: FreeTechs | null) {
  const asked: unknown[][] = [];
  return {
    asked,
    freeTechs: {
      read: async (...args: [string, string, string]) => {
        asked.push(args);
        return found;
      },
    },
  };
}

describe("getFreeTechs", () => {
  it("given Mike holds an accepted job 16:30 to 17:30, when the owner asks for a job 17:00 for 60 min, then the repo's answer for that caller, business and job comes back as it is", async () => {
    const repo = fakeRepo(answer);
    const ask = getFreeTechs({ freeTechs: repo.freeTechs });

    const result = await ask(OLIVE, BUSINESS, JOB);

    expect(result).toEqual(answer);
    expect(repo.asked).toEqual([[OLIVE, BUSINESS, JOB]]);
  });

  it("given no such job in the business, or a deleted one, when the owner asks, then the answer is none (404 `not_found`)", async () => {
    const repo = fakeRepo(null);
    const ask = getFreeTechs({ freeTechs: repo.freeTechs });

    const result = await ask(OLIVE, BUSINESS, JOB);

    expect(result).toBeNull();
  });
});
