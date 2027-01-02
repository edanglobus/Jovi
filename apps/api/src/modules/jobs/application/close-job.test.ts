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

/** An outbox no test here looks at. */
const quietOutbox = { deliverDue: async () => undefined };

/** An outbox that keeps each deliver's limit. */
function countingOutbox() {
  const limits: (number | undefined)[] = [];
  return { outbox: { deliverDue: async (limit?: number) => void limits.push(limit) }, limits };
}

const ann: CloseView = {
  techId: ANN,
  techPercent: 35,
  businessPercent: 40,
  jobPercent: null,
  jobTypePercent: null,
  techOwns: false,
  techSharesTax: false,
};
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
    const result = await closeJob({ closes, outbox: quietOutbox })(ANN, done(), once);

    expect(result).toEqual({ ok: true, value: answer });
    expect(writes).toEqual([
      {
        result: "done",
        money: {
          amountCents: 20000,
          parts: [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "tech" }],
          serviceFeeCents: null,
          paymentMethod: "cash",
          paidTo: "tech",
          techPercent: 35,
          techShareCents: 9600,
          businessShareCents: 10400,
          balanceChangeCents: -10400,
          taxBasisPoints: null,
          taxCents: 0,
          techSharesTax: false,
        },
      },
    ]);
  });

  // Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1008)
  const deadbolt = {
    name: "Deadbolt",
    quantity: 1,
    costCents: 4000,
    paidBy: "tech" as const,
    customerCents: 7500,
  };
  const withLines = { amountCents: 25900, serviceFeeCents: 4900, parts: [deadbolt] };

  it("given a $135 job with a $49 fee and a $75 deadbolt that cost Mike $40, when it is closed, then $259 is split as with no lines: $116.65 and $142.35", async () => {
    const { closes, writes } = fakeRepo(ann);
    await closeJob({ closes, outbox: quietOutbox })(
      ANN,
      done({ ...withLines, taxBasisPoints: 663 }),
      once,
    );

    expect(writes[0]).toMatchObject({
      money: {
        ...withLines,
        techShareCents: 11665,
        businessShareCents: 14235,
        taxCents: 1717,
        balanceChangeCents: -15952,
      },
    });
  });

  it("given a fee and a customer's price above the amount, when it is closed, paid or not, then it is refused before the repo; equal is fine", async () => {
    for (const result of ["done", "not_paid"] as const) {
      const { closes, writes } = fakeRepo(ann);
      const close = (amountCents: number) =>
        closeJob({ closes, outbox: quietOutbox })(
          ANN,
          done({ ...withLines, amountCents, result } as Partial<CloseJobInput>),
          once,
        );

      expect(await close(12399)).toEqual({ ok: false, error: "lines_above_amount" });
      expect(writes).toEqual([]);
      expect((await close(12400)).ok).toBe(true);
    }
  });

  it("given not paid with no amount, when a fee or a customer's price is sent, then it is refused before the repo; with neither it closes", async () => {
    const { closes, writes } = fakeRepo(ann);
    const close = (extras: Partial<typeof withLines>) =>
      closeJob({ closes, outbox: quietOutbox })(
        ANN,
        done({ ...extras, amountCents: undefined, result: "not_paid" } as Partial<CloseJobInput>),
        once,
      );

    for (const extras of [
      { serviceFeeCents: withLines.serviceFeeCents },
      { parts: withLines.parts },
    ]) {
      expect(await close(extras)).toEqual({ ok: false, error: "lines_above_amount" });
    }
    expect(writes).toEqual([]);
    expect((await close({})).ok).toBe(true);
  });

  it("given a not paid close with a price, when it has a fee, then the price and the fee are kept", async () => {
    const { closes, writes } = fakeRepo(ann);
    await closeJob({ closes, outbox: quietOutbox })(
      ANN,
      done({ ...withLines, result: "not_paid" } as Partial<CloseJobInput>),
      once,
    );

    expect(writes[0]).toMatchObject({
      agreed: { amountCents: withLines.amountCents, serviceFeeCents: 4900 },
    });
  });

  it("given no paidTo, when the method is card, then the business received the money and owes the tech", async () => {
    const { closes, writes } = fakeRepo(ann);
    await closeJob({ closes, outbox: quietOutbox })(ANN, done({ paymentMethod: "card" }), once);

    expect(writes[0]).toMatchObject({ money: { paidTo: "business", balanceChangeCents: 9600 } });
  });

  it("given a paidTo switched by hand, when it is closed, then that payer counts", async () => {
    const { closes, writes } = fakeRepo(ann);
    await closeJob({ closes, outbox: quietOutbox })(
      ANN,
      done({ paymentMethod: "card", paidTo: "tech" }),
      once,
    );

    expect(writes[0]).toMatchObject({ money: { paidTo: "tech", balanceChangeCents: -10400 } });
  });

  it("given a tech with no percent, when it is closed, then the business default counts; with neither, 35", async () => {
    const business = fakeRepo({
      techId: ANN,
      techPercent: null,
      businessPercent: 40,
      jobPercent: null,
      jobTypePercent: null,
      techOwns: false,
      techSharesTax: false,
    });
    await closeJob({ closes: business.closes, outbox: quietOutbox })(
      ANN,
      done({ parts: [] }),
      once,
    );
    const fallback = fakeRepo({
      techId: ANN,
      techPercent: null,
      businessPercent: null,
      jobPercent: null,
      jobTypePercent: null,
      techOwns: false,
      techSharesTax: false,
    });
    await closeJob({ closes: fallback.closes, outbox: quietOutbox })(
      ANN,
      done({ parts: [] }),
      once,
    );

    expect(business.writes[0]).toMatchObject({ money: { techPercent: 40, techShareCents: 8000 } });
    expect(fallback.writes[0]).toMatchObject({ money: { techPercent: 35, techShareCents: 7000 } });
  });

  it("given a customer canceled close, when it is closed, then only the reason is written", async () => {
    const { closes, writes } = fakeRepo(ann);
    await closeJob({ closes, outbox: quietOutbox })(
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

      expect(await closeJob({ closes, outbox: quietOutbox })(ANN, done(), once)).toEqual(expected);
    },
  );

  it("Given parts that cost more than the amount and no confirm, when the job is closed done, then the use case refuses it as `parts_above_amount_not_confirmed` and nothing is written", async () => {
    let called = false;
    const closes: JobCloseRepo = {
      close: async () => {
        called = true;
        return { outcome: "closed", answer };
      },
    };
    const result = await closeJob({ closes, outbox: quietOutbox })(
      ANN,
      done({ amountCents: 3000 }),
      once,
    );
    expect(result).toEqual({ ok: false, error: "parts_above_amount_not_confirmed" });
    // The repo never ran, so nothing is written and the Idempotency-Key is not spent.
    expect(called).toBe(false);
  });

  it("Given parts that cost more than the amount and `confirmPartsAboveAmount: true`, when the job is closed done, then it closes and the loss is shared by percent", async () => {
    const { closes, writes } = fakeRepo(ann);
    const result = await closeJob({ closes, outbox: quietOutbox })(
      ANN,
      done({ amountCents: 3000, confirmPartsAboveAmount: true }),
      once,
    );
    expect(result.ok).toBe(true);
    // $30 paid, $40 tech parts: a $10 loss, 35% the tech's. The tech gets the parts back less
    // their share of the loss: 4000 - 350 = 3650; the business -650.
    expect(writes[0]).toMatchObject({
      money: { techShareCents: 3650, businessShareCents: -650 },
    });
  });

  it("Given parts that cost exactly the amount, when the job is closed done without a confirm, then it closes", async () => {
    const { closes, writes } = fakeRepo(ann);
    const result = await closeJob({ closes, outbox: quietOutbox })(
      ANN,
      done({ amountCents: 4000 }),
      once,
    );
    expect(result.ok).toBe(true);
    expect(writes).toHaveLength(1);
  });

  it("Given a customer canceled close, when it is closed, then no confirm is asked (there are no parts)", async () => {
    const { closes } = fakeRepo(ann);
    const canceled = {
      businessId: BUSINESS,
      jobId: JOB,
      result: "customer_canceled",
      cancelReason: "No one home",
    } as CloseJobInput;
    expect((await closeJob({ closes, outbox: quietOutbox })(ANN, canceled, once)).ok).toBe(true);
  });

  it("Given a tech at 35%, a business default of 30% and a job at 50%, when the tech closes it for $200 with $40 parts paid by the tech, then the tech share is $120 ($40 + 50% of $160), the job keeps tech_percent 50 and the ledger line matches", async () => {
    const { closes, writes } = fakeRepo({ ...ann, businessPercent: 30, jobPercent: 50 });
    await closeJob({ closes, outbox: quietOutbox })(ANN, done({ paymentMethod: "card" }), once);

    expect(writes[0]).toMatchObject({
      money: {
        techPercent: 50,
        techShareCents: 12000,
        businessShareCents: 8000,
        balanceChangeCents: 12000,
      },
    });
  });

  it("Given a tech with no own percent, a default of 30% and a job at 0%, when the job is closed for $100, then the tech share is $0 and the business share $100", async () => {
    const view = {
      techId: ANN,
      techPercent: null,
      businessPercent: 30,
      jobPercent: 0,
      jobTypePercent: null,
      techOwns: false,
      techSharesTax: false,
    };
    const { closes, writes } = fakeRepo(view);
    await closeJob({ closes, outbox: quietOutbox })(
      ANN,
      done({ amountCents: 10000, parts: [] }),
      once,
    );

    expect(writes[0]).toMatchObject({
      money: { techPercent: 0, techShareCents: 0, businessShareCents: 10000 },
    });
  });

  it("Given a job at 100% closed for $40 with $50 parts paid by the business, then the tech carries the whole $10 loss (tech share -$10)", async () => {
    const { closes, writes } = fakeRepo({ ...ann, jobPercent: 100 });
    const parts = [{ name: "Lock", quantity: 1, costCents: 5000, paidBy: "business" as const }];
    await closeJob({ closes, outbox: quietOutbox })(
      ANN,
      done({ amountCents: 4000, parts, confirmPartsAboveAmount: true }),
      once,
    );

    expect(writes[0]).toMatchObject({
      money: { techPercent: 100, techShareCents: -1000, businessShareCents: 5000 },
    });
  });

  it("Given a job whose percent was set to 50 and then to null, when it is closed, then the tech's percent is used", async () => {
    const { closes, writes } = fakeRepo({ ...ann, jobPercent: null });
    await closeJob({ closes, outbox: quietOutbox })(ANN, done({ parts: [] }), once);

    expect(writes[0]).toMatchObject({ money: { techPercent: 35, techShareCents: 7000 } });
  });

  it("Given a job with no percent, when it is closed, then the split is the same as before this item (tech percent, else the default)", async () => {
    const own = fakeRepo({ ...ann, jobPercent: null });
    await closeJob({ closes: own.closes, outbox: quietOutbox })(ANN, done({ parts: [] }), once);
    const byDefault = fakeRepo({
      techId: ANN,
      techPercent: null,
      businessPercent: 40,
      jobPercent: null,
      jobTypePercent: null,
      techOwns: false,
      techSharesTax: false,
    });
    await closeJob({ closes: byDefault.closes, outbox: quietOutbox })(
      ANN,
      done({ parts: [] }),
      once,
    );

    expect(own.writes[0]).toMatchObject({ money: { techPercent: 35 } });
    expect(byDefault.writes[0]).toMatchObject({ money: { techPercent: 40 } });
  });

  it("Given a done close answered closed, when the use case runs, then it asks the outbox to deliver once (5 rows); a repeat, a customer-canceled close and a refused close do not", async () => {
    const closedDone = countingOutbox();
    await closeJob({ closes: fakeRepo(ann).closes, outbox: closedDone.outbox })(ANN, done(), once);

    const others = countingOutbox();
    const repeat = fakeRepo(ann, { outcome: "repeat", answer });
    await closeJob({ closes: repeat.closes, outbox: others.outbox })(ANN, done(), once);
    const canceled = {
      businessId: BUSINESS,
      jobId: JOB,
      result: "customer_canceled",
      cancelReason: "No one home",
    } as const;
    await closeJob({ closes: fakeRepo(ann).closes, outbox: others.outbox })(ANN, canceled, once);
    const refused = fakeRepo(ann, { outcome: "illegal" });
    await closeJob({ closes: refused.closes, outbox: others.outbox })(ANN, done(), once);

    expect(closedDone.limits).toEqual([5]);
    expect(others.limits).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298). CloseView gains jobTypePercent:
// the percent of the newest version of the job's type, read at close (jobs.close_view).
describe("closeJob with a job type percent", () => {
  /** Ann at 30%, the business default 35%, no job percent, a job type at 40%. */
  const typed: CloseView = {
    techId: ANN,
    techPercent: 30,
    businessPercent: 35,
    jobPercent: null,
    jobTypePercent: 40,
    techOwns: false,
    techSharesTax: false,
  } as CloseView;
  const close = async (view: CloseView, input: CloseJobInput) => {
    const { closes, writes } = fakeRepo(view);
    await closeJob({ closes, outbox: quietOutbox })(ANN, input, once);
    return writes[0];
  };

  it("Given an open job of a type with 40%, tech 30%, no job percent, when it closes done at $200 with $40 parts paid by the business, then the tech gets $64, the business $136 ($96 of the split plus its $40 parts back), and the close saves percent 40", async () => {
    const parts = [{ name: "Cylinder", quantity: 1, costCents: 4000, paidBy: "business" as const }];

    const write = await close(typed, done({ parts, paymentMethod: "card" }));

    // 40% of the $160 left: $64 to the tech; the business keeps $96 plus its $40 parts back.
    expect(write).toMatchObject({
      money: { techPercent: 40, techShareCents: 6400, businessShareCents: 13600 },
    });
  });

  it("Given job percent 50% on a job of a type with 40%, when it closes, then the close uses 50", async () => {
    const write = await close({ ...typed, jobPercent: 50 }, done({ parts: [] }));

    expect(write).toMatchObject({ money: { techPercent: 50, techShareCents: 10000 } });
  });

  it("Given a job of a type with no percent, tech 30%, when it closes, then the close uses 30 (today's behavior)", async () => {
    const write = await close(
      { ...typed, jobTypePercent: null, techOwns: false } as CloseView,
      done({ parts: [] }),
    );

    expect(write).toMatchObject({ money: { techPercent: 30, techShareCents: 6000 } });
  });

  it("Given a type with 33%, when a job closes done at $100.01 with no parts, then the tech gets $33.00 (rounds toward zero) and the business $67.01", async () => {
    const write = await close(
      { ...typed, jobTypePercent: 33, techOwns: false } as CloseView,
      done({ amountCents: 10001, parts: [] }),
    );

    expect(write).toMatchObject({
      money: { techPercent: 33, techShareCents: 3300, businessShareCents: 6701 },
    });
  });

  it("Given a type with 35% and the tech paid $50 parts on a $40 job, when it closes, then the parts are paid back and the $10 loss is shared at 35% as V0 acceptance F4 says", async () => {
    const parts = [{ name: "Lock", quantity: 1, costCents: 5000, paidBy: "tech" as const }];

    const write = await close(
      { ...typed, techPercent: 30, jobTypePercent: 35, techOwns: false } as CloseView,
      done({ amountCents: 4000, parts, confirmPartsAboveAmount: true }),
    );

    // $50 back to the tech, less 35% of the $10 loss: $46.50; the business -$6.50.
    expect(write).toMatchObject({
      money: { techPercent: 35, techShareCents: 4650, businessShareCents: -650 },
    });
  });

  it("Given a tech closing their own job of a type with 40%, when the close runs, then it uses 40 (the definer close reads the percent; the tech needs no `team.manage`)", async () => {
    const write = await close(typed, done({ parts: [] }));

    expect(write).toMatchObject({ money: { techPercent: 40, techShareCents: 8000 } });
  });
});

// Spec: agent-os/specs/2026-12-23-2336-close-for-the-seen-tech (B535)
describe("closeJob for the tech the owner saw", () => {
  it("Given the job is Mike's now, when Olive closes it with Dani's id, then the repo is asked with Dani's id and its refusal is `job_tech_changed`", async () => {
    const asked: unknown[] = [];
    const closes: JobCloseRepo = {
      close: async (_userId, request) => {
        asked.push(request);
        return { outcome: "job_tech_changed" };
      },
    };

    const result = await closeJob({ closes, outbox: quietOutbox })(
      ANN,
      done({ techId: ANN }),
      once,
    );

    expect(asked).toMatchObject([{ techId: ANN }]);
    expect(result).toEqual({ ok: false, error: "job_tech_changed" });
  });
});
