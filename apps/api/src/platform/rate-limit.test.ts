// Spec: agent-os/specs/2026-12-15-1948-shared-rate-limits (acceptance "Store") and
// 2026-12-15-2030-upload-retry-after (B223, take answers the full check's name and wait).
// The store suite runs here on the memory store; rate-limit.db.test.ts has the same suite for
// Postgres (a test file may not export it, and platform/testing may not import vitest).
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createMemoryRateLimits, limiter, type RateLimits } from "./rate-limit";

/** The smallest window the database takes (1 s), so the Postgres run can wait it out. */
const SUITE_WINDOW_MS = 1_000;

interface StoreUnderTest {
  store: RateLimits;
  /** Moves time past `ms` (the memory store's clock, or a real wait for Postgres). */
  advance(ms: number): Promise<void>;
}

/** A fresh key per test, so runs on one database never share a counter. */
const freshKey = () => `user-${randomUUID()}`;

/** The full check's name, or null (B223: take answers `{ name, waitMs }`). */
const nameOf = (answer: Awaited<ReturnType<RateLimits["take"]>>) => answer?.name ?? null;

function describeRateLimitStore(label: string, make: () => Promise<StoreUnderTest>) {
  describe(`rate limit store: ${label}`, () => {
    it("given a limit of 3 in a window, when a key takes 3 times, then the 4th is refused and a different key still has room", async () => {
      const { store } = await make();
      const key = freshKey();
      const check = (k: string) => [
        { name: "suite_check", key: k, limit: 3, windowMs: SUITE_WINDOW_MS * 60 },
      ];

      const answers = [];
      for (let n = 0; n < 4; n++) answers.push(nameOf(await store.take(check(key))));
      const other = await store.take(check(freshKey()));

      expect(answers).toEqual([null, null, null, "suite_check"]);
      expect(other).toBeNull();
    });

    it("given a refused key, when its window has passed, then it has room again", async () => {
      const { store, advance } = await make();
      const check = [{ name: "suite_check", key: freshKey(), limit: 1, windowMs: SUITE_WINDOW_MS }];
      await store.take(check);
      expect(nameOf(await store.take(check))).toBe("suite_check");

      await advance(SUITE_WINDOW_MS + 200);

      expect(await store.take(check)).toBeNull();
    });

    it("given two checks in one take where the second is full, when it is taken, then it answers the second check's name and the first check's hits are not spent", async () => {
      const { store } = await make();
      const person = freshKey();
      const address = freshKey();
      const minute = SUITE_WINDOW_MS * 60;
      const perPerson = { name: "suite_per_user", key: person, limit: 2, windowMs: minute };
      const perAddress = { name: "suite_per_ip", key: address, limit: 1, windowMs: minute };
      await store.take([perAddress]);

      const refused = [];
      for (let n = 0; n < 5; n++) refused.push(nameOf(await store.take([perPerson, perAddress])));

      expect(refused).toEqual(Array(5).fill("suite_per_ip"));
      // The person spent nothing: both of their 2 hits are still there.
      expect(await store.take([perPerson])).toBeNull();
      expect(await store.take([perPerson])).toBeNull();
      expect(nameOf(await store.take([perPerson]))).toBe("suite_per_user");
    });

    it("given two checks with room, when they are taken together, then both count one hit", async () => {
      const { store } = await make();
      const minute = SUITE_WINDOW_MS * 60;
      const first = { name: "suite_first", key: freshKey(), limit: 2, windowMs: minute };
      const second = { name: "suite_second", key: freshKey(), limit: 2, windowMs: minute };

      const together = await store.take([first, second]);

      expect(together).toBeNull();
      expect(await store.take([first])).toBeNull();
      expect(nameOf(await store.take([first]))).toBe("suite_first");
      expect(await store.take([second])).toBeNull();
      expect(nameOf(await store.take([second]))).toBe("suite_second");
    });

    it("given 20 takes at once on a key with 10 left, when they run, then exactly 10 are allowed", async () => {
      const { store } = await make();
      const check = [
        { name: "suite_check", key: freshKey(), limit: 10, windowMs: SUITE_WINDOW_MS * 60 },
      ];

      const answers = await Promise.all(Array.from({ length: 20 }, () => store.take(check)));

      expect(answers.filter((answer) => answer === null)).toHaveLength(10);
      expect(answers.filter((answer) => nameOf(answer) === "suite_check")).toHaveLength(10);
    });
    // B223: spec agent-os/specs/2026-12-15-2030-upload-retry-after ("Store").
    it("Given a full check, when it is taken, then the answer names it with the ms left in its window", async () => {
      const { store, advance } = await make();
      const windowMs = SUITE_WINDOW_MS * 60;
      const check = [{ name: "suite_check", key: freshKey(), limit: 1, windowMs }];
      await store.take(check);
      await advance(SUITE_WINDOW_MS);

      const answer = await store.take(check);

      expect(answer?.name).toBe("suite_check");
      // Memory: exactly 59 000. Postgres: the real wait took at least 1 s, rounded up to the ms.
      expect(answer?.waitMs).toBeGreaterThan(windowMs - SUITE_WINDOW_MS - 5_000);
      expect(answer?.waitMs).toBeLessThanOrEqual(windowMs - SUITE_WINDOW_MS + 1);
    });

    it("Given two checks where the first is full, when they are taken, then the answer names the first and the second check's hits are not spent", async () => {
      const { store } = await make();
      const minute = SUITE_WINDOW_MS * 60;
      const seen = { name: "suite_seen", key: freshKey(), limit: 1, windowMs: minute };
      const budget = { name: "suite_budget", key: freshKey(), limit: 2, windowMs: minute };
      await store.take([seen]);

      const answer = await store.take([seen, budget]);

      expect(answer?.name).toBe("suite_seen");
      expect(answer?.waitMs).toBeGreaterThan(0);
      // The budget spent nothing: both of its 2 hits are still there.
      expect(await store.take([budget])).toBeNull();
      expect(await store.take([budget])).toBeNull();
      expect(nameOf(await store.take([budget]))).toBe("suite_budget");
    });
  });
}

describeRateLimitStore("memory", async () => {
  let now = 0;
  const store = createMemoryRateLimits({ now: () => now });
  return {
    store,
    advance: async (ms) => {
      now += ms;
    },
  };
});

describe("limiter", () => {
  it("given a limit of 3 in a window, when a key hits 3 times, then the 4th is refused and a different key is still allowed", async () => {
    const store = createMemoryRateLimits({ now: () => 0 });
    const perUser = limiter(store, { name: "join_per_user", limit: 3, windowMs: 60_000 });

    const hits = [];
    for (let n = 0; n < 4; n++) hits.push(await perUser.hit("a"));

    expect(hits).toEqual([true, true, true, false]);
    expect(await perUser.hit("b")).toBe(true);
  });

  it("given two limiters with different names on one store, when one key is full in one, then the other still has room", async () => {
    const store = createMemoryRateLimits({ now: () => 0 });
    const first = limiter(store, { name: "first_limit", limit: 1, windowMs: 60_000 });
    const second = limiter(store, { name: "second_limit", limit: 1, windowMs: 60_000 });
    await first.hit("same-key");

    const refused = await first.hit("same-key");
    const allowed = await second.hit("same-key");

    expect(refused).toBe(false);
    expect(allowed).toBe(true);
  });
});
