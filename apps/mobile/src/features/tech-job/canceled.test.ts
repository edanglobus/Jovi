// Spec: agent-os/specs/2026-12-19-0201-tech-canceled-job (B244)
import type { ApiResult, CanceledJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { askCanceled, canceledOutcome, canceledView } from "./canceled";

const zone = { locale: "en-US", timeZone: "America/New_York" };
const now = new Date("2026-12-19T20:00:00.000Z");

const job: CanceledJob = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  number: 1042,
  businessName: "Key Pro",
  jobType: { name: "AC service call", icon: "wrench" },
  start: "2026-12-19T19:00:00.000Z",
  canceledAt: "2026-12-19T15:00:00.000Z",
  reason: "Customer canceled",
};

describe("canceledView", () => {
  it("given a canceled job, when the view is built, then the header is #{number} · {business name}, the title Job canceled and the line {job type} · {when}", () => {
    const view = canceledView(job, zone, now);

    expect(view.header).toBe("#1042 · Key Pro");
    expect(view.title).toBe("Job canceled");
    expect(view.meta).toBe("AC service call · Today 2:00 PM");
  });

  it("given a start or cancel time on the phone's today, when the view is built, then it says Today {time} for the start and {time} for the cancel; on another day, the date and time", () => {
    const today = canceledView(job, zone, now);
    const other = canceledView(
      { ...job, start: "2026-12-22T19:00:00.000Z", canceledAt: "2026-12-18T15:00:00.000Z" },
      zone,
      now,
    );

    expect(today.meta).toContain("Today 2:00 PM");
    expect(today.detail).toBe("10:00 AM · Reason: Customer canceled.");
    expect(other.meta).not.toContain("Today");
    expect(other.detail).not.toMatch(/^10:00 AM/);
    expect(other.detail).toContain("10:00 AM");
  });

  it("given a reason Customer canceled, when the view is built, then the card says Canceled by {business name} and {time} · Reason: Customer canceled.", () => {
    const view = canceledView(job, zone, now);

    expect(view.by).toBe("Canceled by Key Pro");
    expect(view.detail).toBe("10:00 AM · Reason: Customer canceled.");
  });

  it("given a reason that ends in a period, an exclamation mark or a question mark, when the view is built, then no second period is added", () => {
    const ends = [".", "!", "?"].map(
      (mark) => canceledView({ ...job, reason: `Gone${mark}` }, zone, now).detail,
    );

    expect(ends).toEqual([
      "10:00 AM · Reason: Gone.",
      "10:00 AM · Reason: Gone!",
      "10:00 AM · Reason: Gone?",
    ]);
  });

  it("given no reason, when the view is built, then the card line is the time only", () => {
    const view = canceledView({ ...job, reason: null }, zone, now);

    expect(view.detail).toBe("10:00 AM");
  });

  it("given the view, when it shows, then the rows say Money No money moves, Schedule Removed from your day, Customer Hidden after cancel", () => {
    const view = canceledView(job, zone, now);

    expect(view.rows).toEqual([
      { label: "Money", value: "No money moves" },
      { label: "Schedule", value: "Removed from your day" },
      { label: "Customer", value: "Hidden after cancel" },
    ]);
  });
});

const notFound: ApiResult<unknown> = {
  ok: false,
  error: { code: "not_found", message: "Not found" },
};

describe("the canceled call after the work call", () => {
  it("given the job screen's work call answers not_found, when it ends, then the canceled call is made with the same business and job", () => {
    expect(askCanceled(notFound, "b", "j")).toEqual({ businessId: "b", jobId: "j" });
  });

  it("given the work call answers permission_denied, when it ends, then no canceled call is made and the old message shows", () => {
    const denied: ApiResult<unknown> = {
      ok: false,
      error: { code: "permission_denied", message: "No" },
    };

    expect(askCanceled(denied, "b", "j")).toBeNull();
  });

  it("given the canceled call answers, when the screen shows, then it shows the canceled view", () => {
    expect(canceledOutcome({ ok: true, value: { canceledJob: job } })).toEqual({
      kind: "canceled",
      job,
    });
  });

  it("given the canceled call answers 404 or fails, when the screen shows, then it shows This job is no longer yours or it was closed.", () => {
    const failed: ApiResult<unknown> = {
      ok: false,
      error: { code: "internal_error", message: "x" },
    };

    expect(canceledOutcome(notFound)).toEqual({ kind: "gone" });
    expect(canceledOutcome(failed)).toEqual({ kind: "gone" });
  });
});
