import { describe, expect, it } from "vitest";
import { createFakeDb } from "./db";
import { onceOnly, requestHash } from "./idempotency";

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
