// Spec: agent-os/specs/2026-12-27-2100-job-pages (A): what is happening with an open job, in a sentence.
import type { JobDetail } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { job as base } from "./fake-owner-job";
import { jobNow } from "./job-now";

// Noon in Chicago.
const ctx = { timeZone: "America/Chicago", now: new Date("2026-12-26T18:00:00.000Z") };
const job = (parts: Partial<JobDetail>) =>
  ({ ...base, techName: "Dani Levi", ...parts }) as JobDetail;
const moved = (toStatus: "accepted" | "on_the_way" | "arrived", at: string) => ({
  fromStatus: null,
  toStatus,
  byName: "Dani Levi",
  at,
});
const offer = (techName: string | null) =>
  ({ techId: "t", techName }) as JobDetail["openOffers"][0];
const waiting = { techId: null, techName: null, openOffers: [] };

describe("what is happening with the job", () => {
  it("Given a job nobody has, then it says if it was sent, to whom, and that nobody took it", () => {
    const read = (parts: Partial<JobDetail>) => jobNow(job({ ...waiting, ...parts }), ctx, false);

    expect(read({ status: "new" })).toEqual({
      title: "Needs a tech",
      line: "Not sent to anyone yet",
    });
    expect(read({ status: "new", declinedTechIds: ["t"] }).line).toBe("Nobody took it yet");
    expect(read({ status: "offered", openOffers: [offer("Chris Walker"), offer("Dana")] })).toEqual(
      {
        title: "Waiting for an answer",
        line: "Sent to Chris, Dana",
      },
    );
  });

  it("Given offers to a removed tech or to many, then it says how many", () => {
    const line = (openOffers: JobDetail["openOffers"]) =>
      jobNow(job({ ...waiting, status: "offered", openOffers }), ctx, false).line;

    expect(line([offer("Chris"), offer(null)])).toBe("Sent to 2 techs");
    expect(line(["A", "B", "C", "D"].map(offer))).toBe("Sent to 4 techs");
  });

  it.each([
    ["accepted", "2026-12-26T20:00:00.000Z", "Dani has this job", undefined],
    ["accepted", "2026-12-26T17:30:00.000Z", "Dani has this job", "Due 11:30 AM"],
    ["on_the_way", "2026-12-26T20:00:00.000Z", "Dani is on the way", "Left at 11:45 AM"],
    [
      "on_the_way",
      "2026-12-26T17:30:00.000Z",
      "Dani is on the way",
      "Due 11:30 AM, left at 11:45 AM",
    ],
    ["arrived", "2026-12-26T17:30:00.000Z", "Dani is there", "Since 11:45 AM"],
    ["arrived", null, "Dani is there", "Since 11:45 AM"],
  ] as const)(
    "Given a job that is %s and planned for %s, then it reads %s, %s",
    (status, scheduledAt, title, line) => {
      const timeline = [moved(status, "2026-12-26T17:45:00.000Z")];

      const now = jobNow(job({ status, scheduledAt, timeline }), ctx, false);

      expect(now).toEqual(line ? { title, line } : { title });
    },
  );

  it("Given the reader has the job, then it speaks to them; given a removed tech, then no name shows", () => {
    const arrived = { status: "arrived", timeline: [] } as const;

    expect(jobNow(job({ ...arrived, timeline: [] }), ctx, true).title).toBe("You're there");
    expect(jobNow(job({ ...arrived, timeline: [], techName: null }), ctx, false).title).toBe(
      "Removed person is there",
    );
  });
});
