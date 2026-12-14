import type { Job } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createInMemoryEventBus, type DomainEvent } from "../../../platform/events";
import { acceptOffer, assignJob, declineOffer, getOffer, sendOffers } from "./offers";
import type { OffersRepo } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const EVE = "0193b6a0-7c00-7000-8000-0000000000a4";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const job = { id: JOB, status: "offered" } as Job;

/** A repo whose every call answers the given outcome. */
const repo = (answer: unknown): OffersRepo => {
  const call = async () => answer as never;
  return { send: call, assign: call, view: call, accept: call, decline: call };
};

const events = createInMemoryEventBus();

describe("dispatch use cases", () => {
  it("given several bad and repeated ids, when offers are sent, then each bad entry is marked at its own index", async () => {
    const send = sendOffers({
      events,
      offers: repo({ outcome: "bad_techs", techIds: [EVE, OLIVE] }),
    });
    const result = await send(OLIVE, {
      businessId: BUSINESS,
      jobId: JOB,
      techIds: [ANN, EVE, DAN, EVE, OLIVE],
    });
    expect(result).toEqual({
      ok: false,
      error: {
        code: "invalid",
        problems: ["techIds.1", "techIds.3", "techIds.4"].map((path) => ({
          path,
          message: "Not an active member who can accept jobs",
        })),
      },
    });
  });

  it("given each send outcome, when offers are sent, then it maps to a result", async () => {
    const input = { businessId: BUSINESS, jobId: JOB };
    const offers = [{ techId: ANN, sentAt: "2026-12-14T00:00:00.000Z", state: "open" as const }];
    expect(
      await sendOffers({ events, offers: repo({ outcome: "sent", job, offers }) })(OLIVE, input),
    ).toEqual({
      ok: true,
      value: { job, offers },
    });
    for (const [outcome, code] of [
      ["not_found", "not_found"],
      ["not_open", "job_not_open"],
      ["no_techs", "no_techs"],
    ]) {
      expect(await sendOffers({ events, offers: repo({ outcome }) })(OLIVE, input)).toEqual({
        ok: false,
        error: { code },
      });
    }
  });

  it("given saved offers, when they are sent, then OffersSent is published once with the job and the sender; a refused send publishes nothing", async () => {
    const bus = createInMemoryEventBus();
    const seen: DomainEvent[] = [];
    bus.subscribe("OffersSent", async (event) => {
      seen.push(event);
    });
    const input = { businessId: BUSINESS, jobId: JOB };
    await sendOffers({ events: bus, offers: repo({ outcome: "sent", job, offers: [] }) })(
      OLIVE,
      input,
    );
    await sendOffers({ events: bus, offers: repo({ outcome: "not_open" }) })(OLIVE, input);
    expect(seen).toEqual([
      {
        name: "OffersSent",
        businessId: BUSINESS,
        occurredAt: expect.any(String),
        payload: { jobId: JOB, sentBy: OLIVE },
      },
    ]);
  });

  it("given each assign outcome, when a job is assigned, then it maps to a result", async () => {
    const input = { businessId: BUSINESS, jobId: JOB, techId: ANN };
    const assign = (outcome: unknown) => assignJob({ offers: repo(outcome) })(OLIVE, input);
    expect(await assign({ outcome: "assigned", job })).toEqual({ ok: true, value: { job } });
    expect(await assign({ outcome: "bad_tech" })).toMatchObject({
      error: { code: "invalid", problems: [{ path: "techId" }] },
    });
    expect(await assign({ outcome: "not_found" })).toMatchObject({ error: { code: "not_found" } });
    expect(await assign({ outcome: "tech_busy", busyJobIds: [JOB] })).toEqual({
      ok: false,
      error: { code: "tech_busy", busyJobIds: [JOB] },
    });
    expect(await assign({ outcome: "not_open" })).toMatchObject({
      error: { code: "job_not_open" },
    });
  });

  it("given each tech outcome, when they view, accept or decline, then it maps to a result", async () => {
    const run = <T>(
      use: (deps: { offers: OffersRepo }) => (u: string, b: string, j: string) => T,
      answer: unknown,
    ) => use({ offers: repo(answer) })(ANN, BUSINESS, JOB);
    expect(await run(getOffer, { outcome: "not_found" })).toMatchObject({
      error: { code: "not_found" },
    });
    expect(await run(acceptOffer, { outcome: "taken" })).toMatchObject({
      error: { code: "job_taken" },
    });
    expect(await run(acceptOffer, { outcome: "not_found" })).toMatchObject({
      error: { code: "not_found" },
    });
    expect(await run(declineOffer, { outcome: "declined" })).toEqual({ ok: true, value: null });
    expect(await run(declineOffer, { outcome: "answered" })).toMatchObject({
      error: { code: "offer_answered" },
    });
    expect(await run(declineOffer, { outcome: "not_found" })).toMatchObject({
      error: { code: "not_found" },
    });
  });
});
