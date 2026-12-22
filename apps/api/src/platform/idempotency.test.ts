import { describe, expect, it } from "vitest";
import { createFakeDb, dbRefused, type Query } from "./db";
import { onceAsCaller, onceOnly, Refused, requestHash } from "./idempotency";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const KEY = "0193b6a0-7c00-7000-8000-0000000000f9";
const scope = { businessId: BUSINESS, key: KEY, requestHash: "a".repeat(64) };

/** Answers the claim with `claim` and records the saved answer. */
function setup(claim: unknown) {
  return createFakeDb((text) => (text.includes("claim_idempotency_key") ? [{ claim }] : [{}]));
}

describe("requestHash", () => {
  it("given the same route and request, when hashed twice, then the hash is the same 64 hex chars; another body or route changes it", () => {
    const hash = requestHash("closeJob", { params: { jobId: "1" }, body: { a: 1 } });
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(requestHash("closeJob", { params: { jobId: "1" }, body: { a: 1 } })).toBe(hash);
    expect(requestHash("closeJob", { params: { jobId: "1" }, body: { a: 2 } })).not.toBe(hash);
    expect(requestHash("otherRoute", { params: { jobId: "1" }, body: { a: 1 } })).not.toBe(hash);
  });
});

describe("onceOnly", () => {
  it("given a new key, when the work runs, then its value is saved as the key's answer in the same transaction", async () => {
    const db = setup({ outcome: "new" });
    const result = await db.asCaller("u1", (query) =>
      onceOnly(query, scope, async () => ({ n: 1 })),
    );

    expect(result).toEqual({ outcome: "first", value: { n: 1 } });
    expect(db.calls.map((call) => call.params)).toEqual([
      [BUSINESS, KEY, scope.requestHash],
      [BUSINESS, KEY, JSON.stringify({ n: 1 })],
    ]);
  });

  it("given a key answered before, when it comes again, then the first answer comes back and the work does not run", async () => {
    const db = setup({ outcome: "repeat", answer: { n: 1 } });
    let ran = false;
    const result = await db.asCaller("u1", (query) =>
      onceOnly(query, scope, async () => {
        ran = true;
        return { n: 2 };
      }),
    );

    expect(result).toEqual({ outcome: "repeat", answer: { n: 1 } });
    expect(ran).toBe(false);
    expect(db.calls).toHaveLength(1);
  });

  it("given a key sent before with another request, when it comes again, then it is reused and the work does not run", async () => {
    const db = setup({ outcome: "reused" });
    const result = await db.asCaller("u1", (query) => onceOnly(query, scope, async () => 1));

    expect(result).toEqual({ outcome: "reused" });
  });

  it("given work that fails, when it throws, then no answer is saved and the error goes on (the transaction rolls back)", async () => {
    const db = setup({ outcome: "new" });
    const run = db.asCaller("u1", (query) =>
      onceOnly(query, scope, async () => {
        throw new Error("refused");
      }),
    );

    await expect(run).rejects.toThrow("refused");
    expect(db.calls).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-22-2106-repeat-write-rights (B407), "Platform: once per key"
describe("onceAsCaller", () => {
  const stored = { n: 1 };

  /** A fake db that notes how each transaction ended, and work and readAgain that note their runs. */
  function start(answer: (text: string) => unknown[]) {
    const fake = createFakeDb(answer);
    const transactions: ("committed" | "rolled back")[] = [];
    const db: typeof fake = {
      ...fake,
      asCaller: async (userId, work) => {
        try {
          const value = await fake.asCaller(userId, work);
          transactions.push("committed");
          return value;
        } catch (error) {
          transactions.push("rolled back");
          throw error;
        }
      },
    };
    const ran: string[] = [];
    const steps = {
      work: async (query: Query) => {
        ran.push("work");
        await query("select the_work()");
        return stored;
      },
      readAgain: async (query: Query, answered: unknown) => {
        ran.push(`readAgain ${JSON.stringify(answered)}`);
        await query("select the_read()");
        return { n: 2 };
      },
    };
    return { db, transactions, ran, steps };
  }
  const claimed = (claim: unknown) => (text: string) =>
    text.includes("claim_idempotency_key") ? [{ claim }] : [{}];
  const functionsOf = (db: { calls: { text: string }[] }) =>
    db.calls.map((call) => call.text.match(/(\w+)\(/)?.[1]);
  const throwing = (error: unknown) => async () => {
    throw error;
  };

  it("Given a new key, when `onceAsCaller` runs, then the work runs once, its answer is stored and it says first", async () => {
    const { db, transactions, ran, steps } = start(claimed({ outcome: "new" }));

    const result = await onceAsCaller(db, "u1", scope, steps);

    expect(result).toEqual({ ok: true, value: { first: true, value: { n: 1 } } });
    expect(ran).toEqual(["work"]);
    expect(functionsOf(db)).toEqual([
      "claim_idempotency_key",
      "the_work",
      "save_idempotency_answer",
    ]);
    expect(db.calls[2]?.params).toEqual([BUSINESS, KEY, JSON.stringify(stored)]);
    expect(db.calls.every((call) => call.userId === "u1")).toBe(true);
    expect(transactions).toEqual(["committed"]);
  });

  it("Given a key answered before, when it comes again, then the work does not run, `readAgain` gets the stored answer in the same transaction, and its value is the answer", async () => {
    const { db, transactions, ran, steps } = start(claimed({ outcome: "repeat", answer: stored }));

    const result = await onceAsCaller(db, "u1", scope, steps);

    expect(result).toEqual({ ok: true, value: { first: false, value: { n: 2 } } });
    expect(ran).toEqual(['readAgain {"n":1}']);
    expect(functionsOf(db)).toEqual(["claim_idempotency_key", "the_read"]);
    expect(transactions).toEqual(["committed"]);
  });

  it("Given a key used for another request, when it comes, then it answers `idempotency_key_reused` and neither the work nor `readAgain` runs", async () => {
    const { db, ran, steps } = start(claimed({ outcome: "reused" }));

    const result = await onceAsCaller(db, "u1", scope, steps);

    expect(result).toEqual({ ok: false, error: "idempotency_key_reused" });
    expect(ran).toEqual([]);
  });

  it.each([
    ["work", { outcome: "new" }],
    ["readAgain", { outcome: "repeat", answer: stored }],
  ] as const)(
    "Given %s that throws `Refused`, when it runs, then the refusal is the answer and no answer is stored",
    async (step, claim) => {
      const { db, transactions, steps } = start(claimed(claim));

      const result = await onceAsCaller(db, "u1", scope, {
        ...steps,
        [step]: throwing(new Refused("no_lines")),
      });

      expect(result).toEqual({ ok: false, error: "no_lines" });
      expect(functionsOf(db)).not.toContain("save_idempotency_answer");
      expect(transactions).toEqual(["rolled back"]);
    },
  );

  it("Given the claim refused with 42501, when it runs, then it answers `not_found`", async () => {
    const { db, transactions, ran, steps } = start(() => {
      throw dbRefused();
    });

    const result = await onceAsCaller(db, "u1", scope, steps);

    expect(result).toEqual({ ok: false, error: "not_found" });
    expect(ran).toEqual([]);
    expect(transactions).toEqual(["rolled back"]);
  });

  it.each([
    ["the work", { outcome: "new" }, "the_work"],
    ["`readAgain`", { outcome: "repeat", answer: stored }, "the_read"],
    ["storing the answer", { outcome: "new" }, "save_idempotency_answer"],
  ])(
    "Given a 42501 from %s, when it runs, then it stays 403 `permission_denied`",
    async (_case, claim, refusedCall) => {
      const { db, steps } = start((text) => {
        if (text.includes(refusedCall)) throw dbRefused();
        return claimed(claim)(text);
      });

      const run = onceAsCaller(db, "u1", scope, steps);

      await expect(run).rejects.toMatchObject({ status: 403, code: "permission_denied" });
    },
  );

  it.each([
    ["the claim", { outcome: "new" }, "claim_idempotency_key"],
    ["the work", { outcome: "new" }, "the_work"],
    ["`readAgain`", { outcome: "repeat", answer: stored }, "the_read"],
  ])(
    "Given any other error from %s, when it is thrown, then it goes on unchanged",
    async (_case, claim, failingCall) => {
      const failure = new Error("boom");
      const { db, steps } = start((text) => {
        if (text.includes(failingCall)) throw failure;
        return claimed(claim)(text);
      });

      const run = onceAsCaller(db, "u1", scope, steps);

      await expect(run).rejects.toBe(failure);
    },
  );
});
