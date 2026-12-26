// Spec: agent-os/specs/2026-12-14-1520-tech-job-screens (status buttons, 3 taps, links)

import { directionsUrl, type Job } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { afterAccept } from "./offer";
import { closeRoute, handBackRoute, jobRoute, offerRoute } from "./routes";
import { afterMove, canCloseAsCanceled, jobButtons, mayClose, moveOutcome, nextStep } from "./work";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const job: Job = {
  id: JOB,
  businessId: BUSINESS,
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "accepted",
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  address: "1 Main St",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: {},
  createdAt: "2026-12-14T03:00:00.000Z",
  number: 1001,
  stuck: false,
  durationMinutes: 60,
};

describe("nextStep", () => {
  it("Given an accepted job, when the job screen shows, then the button reads I'm on my way and moves to on_the_way", () => {
    expect(nextStep("accepted")).toEqual({ label: "techJob.onMyWay", to: "on_the_way" });
  });

  it("Given a job on the way, when the job screen shows, then the button reads I've arrived and moves to arrived", () => {
    expect(nextStep("on_the_way")).toEqual({ label: "techJob.arrived", to: "arrived" });
  });

  it("Given an arrived job, when the job screen shows, then the button reads Close job and opens the close screen (B19)", () => {
    expect(nextStep("arrived")).toEqual({ label: "techJob.closeJob", to: "close" });
  });

  it.each(["accepted", "on_the_way", "arrived"] as const)(
    "Given a %s job, when the job screen shows, then Customer canceled is offered (B19)",
    (status) => {
      expect(canCloseAsCanceled(status)).toBe(true);
    },
  );

  it.each(["new", "offered", "done", "canceled"] as const)(
    "Given a %s job, when the job screen shows, then Customer canceled is not offered",
    (status) => {
      expect(canCloseAsCanceled(status)).toBe(false);
    },
  );

  it("Given a job, when Close job or Customer canceled opens, then the close route carries the business, job and mode", () => {
    expect(closeRoute("b", "j", "done")).toEqual({
      pathname: "/close/[jobId]",
      params: { jobId: "j", businessId: "b", mode: "done" },
    });
  });

  it.each(["new", "offered", "done", "canceled"] as const)(
    "Given a %s job, when the job screen shows, then there is no next step",
    (status) => {
      expect(nextStep(status)).toBeNull();
    },
  );
});

describe("3 taps max (product spec F2/F3)", () => {
  it("Given an offer on Today, when the tech taps the row, Accept job and the next step, then the job is on the way after 3 taps", () => {
    // Tap 1: the card's words open the offer (tech-today.test.ts); its own Accept saves this tap (B352).
    expect(offerRoute(BUSINESS, JOB)).toEqual({
      pathname: "/offer/[jobId]",
      params: { jobId: JOB, businessId: BUSINESS },
    });
    // Tap 2: Accept job opens the job screen with the accepted job.
    const accepted = afterAccept(
      { ok: true, value: { job, customer: { name: "Carla", phone: "+15551112222" } } },
      { name: "Car lockout", icon: "car" },
    );
    expect(accepted.open).toBe("job");
    expect(jobRoute(BUSINESS, JOB).pathname).toBe("/job/[jobId]");
    // Tap 3: the one big button moves it on the way.
    expect(nextStep(accepted.work?.job.status ?? "new")?.to).toBe("on_the_way");
  });
});

describe("afterMove", () => {
  it("Given the job moved, when the answer comes back, then the moved job shows at once and nothing is read again", () => {
    const moved = { ...job, status: "on_the_way" as const };
    expect(afterMove({ ok: true, value: { job: moved } })).toEqual({
      outcome: { kind: "moved" },
      job: moved,
      reread: false,
    });
  });

  it("Given the server refuses the move (409 illegal_status_change), when the answer comes back, then the job is read again to show its real status", () => {
    const error = { code: "illegal_status_change", message: "No" };
    expect(afterMove({ ok: false, status: 409, error })).toMatchObject({ job: null, reread: true });
  });

  // Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577)
  it("Given a direct move, when the API answers 409 `job_tech_changed`, then the job is read again", () => {
    const error = { code: "job_tech_changed", message: "No" };
    expect(afterMove({ ok: false, status: 409, error })).toEqual({
      outcome: { kind: "reload" },
      job: null,
      reread: true,
    });
  });

  it("Given the network failed, when the answer comes back, then nothing is read again", () => {
    const error = { code: "service_unavailable", message: "No connection" };
    expect(afterMove({ ok: false, error })).toMatchObject({ reread: false });
  });
});

describe("moveOutcome", () => {
  it("Given the job moved, when the answer comes back, then the outcome is moved", () => {
    expect(moveOutcome({ ok: true, value: {} })).toEqual({ kind: "moved" });
  });

  it("Given the server refuses the move (409 illegal_status_change), when the answer comes back, then the job is read again", () => {
    const error = { code: "illegal_status_change", message: "No" };
    expect(moveOutcome({ ok: false, status: 409, error })).toEqual({ kind: "reload" });
  });

  it("Given the job is no longer the tech's (404), when the answer comes back, then the job is read again", () => {
    const error = { code: "not_found", message: "Not found" };
    expect(moveOutcome({ ok: false, status: 404, error })).toEqual({ kind: "reload" });
  });

  it("Given the network failed, when the answer comes back, then the outcome is offline", () => {
    const error = { code: "service_unavailable", message: "No connection" };
    expect(moveOutcome({ ok: false, error })).toEqual({ kind: "offline" });
  });

  it("Given another error, when the answer comes back, then it is kept for the message", () => {
    const error = { code: "internal_error", message: "Oops" };
    expect(moveOutcome({ ok: false, status: 500, error })).toEqual({ kind: "failed", error });
  });
});

describe("links", () => {
  it("Given an address, when Directions is tapped, then the phone's maps app opens it (no vendor SDK)", () => {
    expect(directionsUrl("412 7th Ave, Brooklyn", "ios")).toBe(
      "https://maps.apple.com/?daddr=412%207th%20Ave%2C%20Brooklyn",
    );
    expect(directionsUrl("412 7th Ave, Brooklyn", "android")).toBe(
      "geo:0,0?q=412%207th%20Ave%2C%20Brooklyn",
    );
  });
});

describe("mayClose", () => {
  it("Given a person with or without job.close in the job's business, when the job screen shows, then the close buttons show only with it", () => {
    expect(mayClose({ b: ["job.close"] }, "b")).toBe(true);
    expect(mayClose({ b: ["job.accept"], c: ["job.close"] }, "b")).toBe(false);
    expect(mayClose({}, "b")).toBe(false);
  });
});

describe("jobButtons", () => {
  // Spec: agent-os/specs/2026-12-14-2020-tech-offline (no second close while one waits)
  it("Given a close saved offline for the job, when the job screen shows, then no step, Close job or Customer canceled shows", () => {
    for (const status of ["accepted", "on_the_way", "arrived"] as const) {
      expect(jobButtons(status, true, true)).toEqual({
        step: null,
        closeEarly: false,
        customerCanceled: false,
        handBack: false,
      });
    }
  });

  it("Given an arrived job and someone without job.close, when the job screen shows, then neither Close job nor Customer canceled shows", () => {
    expect(jobButtons("arrived", false)).toEqual({
      step: null,
      closeEarly: false,
      customerCanceled: false,
      handBack: false,
    });
  });

  it("Given an arrived job and someone with job.close, when the job screen shows, then both show", () => {
    expect(jobButtons("arrived", true)).toEqual({
      step: { label: "techJob.closeJob", to: "close" },
      closeEarly: false,
      customerCanceled: true,
      handBack: false,
    });
  });

  it("Given an accepted job without job.close, when the job screen shows, then I'm on my way still shows", () => {
    expect(jobButtons("accepted", false).step?.to).toBe("on_the_way");
  });
});

// Spec: agent-os/specs/2026-12-26-2300-location-per-tech (B803)
describe("Close job before Arrived", () => {
  it.each(["accepted", "on_the_way"] as const)(
    "Given a job `%s`, then who may close has Close job too, also while a move waits; nobody else, and not while a close waits",
    (status) => {
      const early = [
        jobButtons(status, true),
        jobButtons(status, true, false, true),
        jobButtons(status, false),
        jobButtons(status, true, true),
      ];

      expect(early.map(({ closeEarly }) => closeEarly)).toEqual([true, true, false, false]);
    },
  );
});

// Spec: agent-os/specs/2026-12-15-1025-hand-back (B115, "Phone (tech)")
describe("Give job back on the job screen", () => {
  it.each(["accepted", "on_the_way"] as const)(
    'Given a job `%s`, when the job screen shows, then it offers "Give job back"',
    (status) => {
      const withClose = jobButtons(status, true);
      const withoutClose = jobButtons(status, false);

      expect([withClose.handBack, withoutClose.handBack]).toEqual([true, true]);
    },
  );

  it('Given `arrived`, or a close or a move waiting offline, when the job screen shows, then it does not offer "Give job back"', () => {
    const arrived = jobButtons("arrived", true);
    const waiting = [jobButtons("accepted", true, true), jobButtons("on_the_way", true, true)];

    expect(arrived.handBack).toBe(false);
    expect(waiting.map((buttons) => buttons.handBack)).toEqual([false, false]);
  });

  it('Given "Give job back", when the tech presses it, then the hand-back screen opens for that job', () => {
    const route = handBackRoute(BUSINESS, JOB);

    expect(route).toEqual({
      pathname: "/hand-back/[jobId]",
      params: { jobId: JOB, businessId: BUSINESS },
    });
  });
});
