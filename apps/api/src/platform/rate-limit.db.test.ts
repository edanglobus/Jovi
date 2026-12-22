// Spec: agent-os/specs/2026-12-15-1948-shared-rate-limits (acceptance "Store") and
// 2026-12-15-2030-upload-retry-after (B223, take answers the full check's name and wait), Postgres store.
// Runs the store suite on a real database, plus the lines only a shared database can show.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "./db";
import { createPostgresRateLimits, type RateLimits } from "./rate-limit";
import { startTestDb, type TestDb } from "./testing";

const HMAC_SECRET = "test-limits-hmac-secret-0123456789abcdef";
const MINUTE = 60_000;

let testDb: TestDb;
let db: Db;

beforeAll(async () => {
  testDb = await startTestDb();
  db = testDb.openDb();
}, 60_000);

afterAll(async () => {
  await testDb?.stop();
});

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

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describeRateLimitStore("postgres", async () => ({
  store: createPostgresRateLimits({ db, hmacSecret: HMAC_SECRET }),
  // The database clock decides windows, so the Postgres run waits for real.
  advance: sleep,
}));

describe("rate limit store: postgres only", () => {
  it("given two API instances on one database, when each takes the same key, then they share one count (the 4th take across both is refused)", async () => {
    const first = createPostgresRateLimits({ db: testDb.openDb(), hmacSecret: HMAC_SECRET });
    const second = createPostgresRateLimits({ db: testDb.openDb(), hmacSecret: HMAC_SECRET });
    const check = [{ name: "api_per_user", key: randomUUID(), limit: 3, windowMs: MINUTE }];

    const answers = [
      nameOf(await first.take(check)),
      nameOf(await second.take(check)),
      nameOf(await first.take(check)),
      nameOf(await second.take(check)),
    ];

    expect(answers).toEqual([null, null, null, "api_per_user"]);
  });

  it("Given a take inside a caller's transaction, when the transaction is rolled back, then it counted nothing; when it is kept, then it counts", async () => {
    const db = testDb.openDb();
    const store = createPostgresRateLimits({ db, hmacSecret: HMAC_SECRET });
    const check = { name: "inside_test", key: randomUUID(), limit: 1, windowMs: 60_000 };
    const userId = randomUUID();
    const undone = db.asCaller(userId, async (query) => {
      expect(await store.take([check], query)).toBeNull();
      throw new Error("undo");
    });
    await expect(undone).rejects.toThrow("undo");

    expect(await db.asCaller(userId, (query) => store.take([check], query))).toBeNull();
    expect(await store.take([check])).toMatchObject({ name: "inside_test" });
  });

  it("given the Postgres store, when a key is taken, then the table holds only its HMAC, never the user id or address", async () => {
    const store = createPostgresRateLimits({ db, hmacSecret: HMAC_SECRET });
    const userId = randomUUID();
    const address = "203.0.113.77";

    await store.take([
      { name: "api_per_ip", key: address, limit: 5, windowMs: MINUTE },
      { name: "api_per_user", key: userId, limit: 5, windowMs: MINUTE },
    ]);

    const rows = await testDb.admin<{ name: string; key_hmac: string }[]>`
      select name, key_hmac from platform.rate_limit_counters
       where name in ('api_per_ip', 'api_per_user')`;
    const everything = JSON.stringify(
      await testDb.admin`select * from platform.rate_limit_counters`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(2);
    for (const row of rows) expect(row.key_hmac).toMatch(/^[0-9a-f]{64}$/);
    expect(everything).not.toContain(userId);
    expect(everything).not.toContain(address);
  });

  it("given counter rows whose window ended, when the cleanup runs, then they are deleted and live rows stay", async () => {
    const ended = "a".repeat(64);
    const live = "b".repeat(64);
    await testDb.admin`
      insert into platform.rate_limit_counters (name, key_hmac, started_at, ends_at, hits)
      values ('cleanup_check', ${ended}, now() - interval '2 hours', now() - interval '1 hour', 3),
             ('cleanup_check', ${live}, now(), now() + interval '1 hour', 1)`;

    // The cron job runs it as the owner, like the admin connection here.
    await testDb.admin`select platform.delete_old_rate_limits()`;

    const left = await testDb.admin<{ key_hmac: string }[]>`
      select key_hmac from platform.rate_limit_counters where name = 'cleanup_check'`;
    expect(left.map((row) => row.key_hmac)).toEqual([live]);
  });
});
