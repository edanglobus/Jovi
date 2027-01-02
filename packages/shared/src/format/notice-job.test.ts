// Spec: agent-os/specs/2026-12-27-2000-little-things (B5)
import { describe, expect, it } from "vitest";
import { listedJobWords, namedNotice, noticeJobWords, workNotice } from "./notice-job";

const look = { locale: "en-US", timeZone: "America/New_York", urgentWord: "Urgent" };

describe("noticeJobWords", () => {
  it("Given all of a job's facts, then the work, the town, the time in the given zone and that it is urgent", () => {
    const job = {
      jobType: "Rekey",
      area: "Austin",
      scheduledAt: "2026-12-28T21:00:00.000Z",
      urgent: true,
    };

    expect(noticeJobWords(job, look)).toEqual(["Rekey", "Austin", "Dec 28, 4:00 PM", "Urgent"]);
  });

  it("Given only the work, or nothing the reader may see, then no empty parts", () => {
    expect(noticeJobWords({ jobType: "Rekey" }, look)).toEqual(["Rekey"]);
    expect(noticeJobWords({ jobType: null, area: null }, look)).toEqual([]);
  });
});

describe("listedJobWords", () => {
  const job = {
    area: "Austin",
    scheduledAt: "2026-12-28T21:00:00.000Z",
    urgent: true,
    techFirstName: "Dana",
  };

  it("Given a job still to do, then its time shows; given one that is done, then the time it was planned for doesn't", () => {
    const row = { jobTitle: "Rekey", job };

    expect(listedJobWords({ ...row, category: "job_taken" }, look)).toEqual([
      "Rekey",
      "Austin",
      "Dec 28, 4:00 PM",
      "Urgent",
    ]);
    expect(listedJobWords({ ...row, category: "job_closed" }, look)).toEqual(["Rekey", "Austin"]);
  });

  it("Given the business's time zone isn't known yet, then no time: another zone's would be wrong", () => {
    const row = { jobTitle: "Rekey", category: "job_taken", job } as const;

    expect(listedJobWords(row, { ...look, timeZone: null })).toEqual(["Rekey", "Austin", "Urgent"]);
  });

  it("Given an API that sends no job facts yet, then only the work", () => {
    expect(listedJobWords({ jobTitle: "Rekey", category: "job_taken" }, look)).toEqual(["Rekey"]);
    expect(listedJobWords({ jobTitle: null, job: null, category: "job_taken" }, look)).toEqual([]);
  });

  it("Given what a tech did, then who did it; given a kind about no tech, or no name, then nobody", () => {
    expect(namedNotice({ category: "job_taken", job })).toEqual({
      kind: "job_taken",
      name: "Dana",
    });
    expect(namedNotice({ category: "job_not_taken", job })).toBeNull();
    expect(namedNotice({ category: "job_taken", job: { ...job, techFirstName: null } })).toBeNull();
    expect(namedNotice({ category: "job_taken" })).toBeNull();
  });
});

// Spec: agent-os/specs/2027-01-02-0800-built-app-review (B1016)
describe("workNotice", () => {
  const words = { today: "Today", tomorrow: "Tomorrow", asSoon: "As soon as you can" };
  const now = new Date("2026-12-28T15:00:00.000Z");
  const job = { area: "Austin", scheduledAt: "2026-12-28T21:00:00.000Z", urgent: false };
  const say = (row: object, timeZone: string | null = look.timeZone) =>
    workNotice({ jobTitle: "Lock change", job, ...row } as never, {
      ...look,
      now,
      words,
      timeZone,
    });

  it("Given an offer or a new job, then the work and when it is", () => {
    expect(say({ category: "job_offer" })).toEqual({
      kind: "offer",
      work: "lock change",
      when: "Today, 4:00 PM",
    });
    const asSoon = { ...job, scheduledAt: null };
    expect(say({ category: "job_changed", jobChange: "assigned", job: asSoon })).toEqual({
      kind: "job",
      work: "lock change",
      when: "As soon as you can",
    });
  });

  it("Given no time zone yet, or an older API with no job, then no time is made up", () => {
    expect(say({ category: "job_offer" }, null)?.when).toBeNull();
    expect(say({ category: "job_offer", job: undefined })?.when).toBeNull();
  });

  it("Given another notice, or a job the reader may not see, then null", () => {
    expect(say({ category: "job_changed", jobChange: "moved" })).toBeNull();
    expect(say({ category: "job_closed" })).toBeNull();
    expect(say({ category: "job_offer", jobTitle: null })).toBeNull();
  });
});
