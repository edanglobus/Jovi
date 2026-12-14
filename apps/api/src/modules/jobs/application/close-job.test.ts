import type { Job, JobClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { type CloseJobInput, closeJob } from "./close-job";
import type { CloseOutcome, CloseView, CloseWrite, JobCloseRepo } from "./ports";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";

const answer = { job: { id: JOB } as Job, close: { result: "done" } as JobClose };

/** Runs decide with `view` like the real repo would, and keeps what it wrote. */
function fakeRepo(view: CloseView, outcome: CloseOutcome = { outcome: "closed", answer }) {
  const writes: CloseWrite[] = [];
  const closes: JobCloseRepo = {
    close: async (_userId, _request, decide) => {
      if (outcome.outcome === "closed") writes.push(decide(view));
      return outcome;
    },
  };
  return { closes, writes };
}

const ann: CloseView = { techId: ANN, techPercent: 35, businessPercent: 40 };
const once = { key: KEY, requestHash: "a".repeat(64) };
const done = (change: Partial<CloseJobInput> = {}): CloseJobInput =>
  ({
    businessId: BUSINESS,
    jobId: JOB,
    result: "done",
    amountCents: 20000,
    parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
    paymentMethod: "cash",
    ...change,
  }) as CloseJobInput;

describe("closeJob", () => {
  it("given the $200 job with $40 parts of the tech at 35% paid in cash, when it is closed, then the tech gets $96, the business $104 and the tech's move is -$104", async () => {
    const { closes, writes } = fakeRepo(ann);
    const result = await closeJob({ closes })(ANN, done(), once);

    expect(result).toEqual({ ok: true, value: answer });
    expect(writes).toEqual([
      {
        result: "done",
        money: {
          amountCents: 20000,
          parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
          paymentMethod: "cash",
          paidTo: "tech",
          techPercent: 35,
          techShareCents: 9600,
          businessShareCents: 10400,
          balanceChangeCents: -10400,
        },
      },
    ]);
  });

  it("given no paidTo, when the method is card, then the business received the money and owes the tech", async () => {
    const { closes, writes } = fakeRepo(ann);
    await closeJob({ closes })(ANN, done({ paymentMethod: "card" }), once);

    expect(writes[0]).toMatchObject({ money: { paidTo: "business", balanceChangeCents: 9600 } });
  });

  it("given a paidTo switched by hand, when it is closed, then that payer counts", async () => {
    const { closes, writes } = fakeRepo(ann);
    await closeJob({ closes })(ANN, done({ paymentMethod: "card", paidTo: "tech" }), once);

    expect(writes[0]).toMatchObject({ money: { paidTo: "tech", balanceChangeCents: -10400 } });
  });

  it("given a tech with no percent, when it is closed, then the business default counts; with neither, 35", async () => {
    const business = fakeRepo({ techId: ANN, techPercent: null, businessPercent: 40 });
    await closeJob({ closes: business.closes })(ANN, done({ parts: [] }), once);
    const fallback = fakeRepo({ techId: ANN, techPercent: null, businessPercent: null });
    await closeJob({ closes: fallback.closes })(ANN, done({ parts: [] }), once);

    expect(business.writes[0]).toMatchObject({ money: { techPercent: 40, techShareCents: 8000 } });
    expect(fallback.writes[0]).toMatchObject({ money: { techPercent: 35, techShareCents: 7000 } });
  });

  it("given a customer canceled close, when it is closed, then only the reason is written", async () => {
    const { closes, writes } = fakeRepo(ann);
    await closeJob({ closes })(
      ANN,
      {
        businessId: BUSINESS,
        jobId: JOB,
        result: "customer_canceled",
        cancelReason: "No one home",
      },
      once,
    );

    expect(writes).toEqual([{ result: "customer_canceled", cancelReason: "No one home" }]);
  });

  it.each([
    ["repeat", { ok: true, value: answer }],
    ["not_found", { ok: false, error: "not_found" }],
    ["illegal", { ok: false, error: "illegal_status_change" }],
    ["reused", { ok: false, error: "idempotency_key_reused" }],
  ] as const)(
    "given the repo answers %s, when it is closed, then the result follows",
    async (outcome, expected) => {
      const repoAnswer: CloseOutcome = outcome === "repeat" ? { outcome, answer } : { outcome };
      const { closes } = fakeRepo(ann, repoAnswer);

      expect(await closeJob({ closes })(ANN, done(), once)).toEqual(expected);
    },
  );
});
