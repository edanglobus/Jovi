import type { Job, JobContact } from "@jovi/shared";
import { describe, expect, it } from "vitest";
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
  return {
    send: call,
    assign: call,
    view: call,
    listOpen: call,
    point: call,
    accept: call,
    undoAccept: call,
    decline: call,
  };
};

/** An outbox that counts the "deliver now" asks. */
const outboxCounting = () => {
  const asked = { count: 0, limits: [] as (number | undefined)[] };
  return {
    asked,
    outbox: {
      deliverDue: async (limit?: number) => {
        asked.count++;
        asked.limits.push(limit);
      },
    },
  };
};
const { outbox } = outboxCounting();

describe("dispatch use cases", () => {
  it("given several bad and repeated ids, when offers are sent, then each bad entry is marked at its own index", async () => {
    const send = sendOffers({
      outbox,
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
      await sendOffers({
        outbox,
        offers: repo({ outcome: "sent", job, offers, askedTechIds: [ANN], skipped: [] }),
      })(OLIVE, input),
    ).toEqual({
      ok: true,
      value: { job, offers, askedTechIds: [ANN], skipped: [] },
    });
    for (const [outcome, code] of [
      ["not_found", "not_found"],
      ["not_open", "job_not_open"],
      ["no_techs", "no_techs"],
    ]) {
      expect(await sendOffers({ outbox, offers: repo({ outcome }) })(OLIVE, input)).toEqual({
        ok: false,
        error: { code },
      });
    }
  });

  it("given saved offers, when they are sent, then sendOffers publishes nothing itself (the event goes to the outbox in the send's transaction, B76) and asks the outbox to deliver now; a refused send asks nothing", async () => {
    const { asked, outbox: counting } = outboxCounting();
    const input = { businessId: BUSINESS, jobId: JOB };

    await sendOffers({ outbox: counting, offers: repo({ outcome: "sent", job, offers: [] }) })(
      OLIVE,
      input,
    );
    await sendOffers({ outbox: counting, offers: repo({ outcome: "not_open" }) })(OLIVE, input);

    expect(asked.count).toBe(1);
  });

  it("given saved offers, when they are sent, then the request delivers only a few rows (5); the timer takes the rest", async () => {
    const { asked, outbox: counting } = outboxCounting();

    await sendOffers({ outbox: counting, offers: repo({ outcome: "sent", job, offers: [] }) })(
      OLIVE,
      { businessId: BUSINESS, jobId: JOB },
    );

    expect(asked.limits).toEqual([5]);
  });

  it("given an accept answered accepted, when the use case runs, then it asks the outbox to deliver once; taken and not found do not", async () => {
    const { asked, outbox: counting } = outboxCounting();
    const customer = { name: "Carla" } as JobContact;
    const run = (answer: unknown) =>
      acceptOffer({ offers: repo(answer), outbox: counting })(ANN, BUSINESS, JOB);

    const accepted = await run({ outcome: "accepted", job, customer });
    await run({ outcome: "taken" });
    await run({ outcome: "not_found" });

    expect(accepted).toEqual({ ok: true, value: { job, customer } });
    expect(asked.limits).toEqual([5]);
  });

  it("given each assign outcome, when a job is assigned, then it maps to a result", async () => {
    const input = { businessId: BUSINESS, jobId: JOB, techId: ANN };
    const assign = (outcome: unknown) => assignJob({ offers: repo(outcome), outbox })(OLIVE, input);
    expect(await assign({ outcome: "assigned", job, techNotified: false })).toEqual({
      ok: true,
      value: { job, techNotified: false },
    });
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

  // Spec: agent-os/specs/2026-12-18-1800-take-back-any-status (B234)
  it("given a direct assign, when the database says the tech was told, then the answer has `techNotified` true and the outbox is asked to deliver once", async () => {
    const { asked, outbox: counting } = outboxCounting();
    const input = { businessId: BUSINESS, jobId: JOB, techId: ANN };

    const result = await assignJob({
      offers: repo({ outcome: "assigned", job, techNotified: true }),
      outbox: counting,
    })(OLIVE, input);

    expect(result).toEqual({ ok: true, value: { job, techNotified: true } });
    expect(asked.limits).toEqual([5]);
  });

  it("given a direct assign where no tech was told, or a refused assign, when the use case runs, then it does not ask the outbox to deliver", async () => {
    const { asked, outbox: counting } = outboxCounting();
    const input = { businessId: BUSINESS, jobId: JOB, techId: OLIVE };
    const run = (outcome: unknown) =>
      assignJob({ offers: repo(outcome), outbox: counting })(OLIVE, input);

    await run({ outcome: "assigned", job, techNotified: false });
    await run({ outcome: "tech_busy", busyJobIds: [JOB] });
    await run({ outcome: "bad_tech" });
    await run({ outcome: "not_open" });

    expect(asked.count).toBe(0);
  });

  it("given each tech outcome, when they view, accept or decline, then it maps to a result", async () => {
    const run = <T>(
      use: (deps: {
        offers: OffersRepo;
        outbox: typeof outbox;
      }) => (u: string, b: string, j: string) => T,
      answer: unknown,
    ) => use({ offers: repo(answer), outbox })(ANN, BUSINESS, JOB);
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
