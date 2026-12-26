// Spec: agent-os/specs/2026-12-25-2350-paid-features/b677.md, the lines that need two connections.
import { randomUUID } from "node:crypto";
import { paidFeatures } from "@jovi/shared";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeEmailSender } from "../../../../integrations/email";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { startTestDb, type TestDb, untilWaiting } from "../../../../platform/testing";
import { createBillingModule } from "../../index";

let db: TestDb;
/** Superuser connections: one holds a row, others run `take_at`, one watches who waits. */
let owner: postgres.Sql;

beforeAll(async () => {
  db = await startTestDb();
  // The same server and superuser as `db.admin`, with room for a held row and two callers.
  const { host, port, user, pass } = db.admin.options;
  owner = postgres({
    host: host[0] as string,
    port: port[0] as number,
    user,
    password: pass ?? undefined,
    database: db.name,
    max: 4,
    prepare: false,
    onnotice: () => undefined,
  });
}, 60_000);

afterAll(async () => {
  await owner?.end({ timeout: 5 });
  await db?.stop();
});

const billing = () => createBillingModule({ db: db.openDb(2) });

async function newBusiness() {
  const id = randomUUID();
  await db.admin`
    insert into identity.businesses (id, name, time_zone, default_tech_percent)
    values (${id}, 'Key Pro', 'America/Chicago', 35)`;
  return id;
}

async function monthRow(businessId: string, used: number, month?: string) {
  await db.admin`
    insert into billing.usage (business_id, feature, month, used)
    values (${businessId}, 'address_search',
            coalesce(${month ?? null}::date, date_trunc('month', now() at time zone 'utc')::date),
            ${used})`;
}

async function used(businessId: string) {
  const [row] = await db.admin`
    select coalesce(sum(used), 0)::int as used from billing.usage where business_id = ${businessId}`;
  return row?.used as number;
}

/** Holds the business's month rows, starts the calls in order, each one waiting, then lets go. */
async function atOnce<T>(businessId: string, calls: (() => Promise<T>)[]) {
  const started: Promise<T>[] = [];
  await owner.begin(async (tx) => {
    const [me] = await tx`select pg_backend_pid() as pid`;
    await tx`select 1 from billing.usage where business_id = ${businessId} for update`;
    for (const call of calls) {
      started.push(call());
      await untilWaiting(db.admin, me?.pid as number, started.length);
    }
  });
  return Promise.all(started);
}

describe("billing: asked at once", () => {
  it("Given 499 of 500 used, when two requests ask at once, then one is `taken`, one is `limit_reached` and 500 are used", async () => {
    const businessId = await newBusiness();
    await monthRow(businessId, 499);
    const ask = (key: string) => () =>
      billing().take({ businessId, feature: "address_search", key, as: "system" });

    const outcomes = await atOnce(businessId, [ask("one"), ask("two")]);

    expect(outcomes.sort()).toEqual(["limit_reached", "taken"]);
    expect(await used(businessId)).toBe(500);
  });

  it("Given the same key twice, also at once, when it is asked, then one is counted", async () => {
    const businessId = await newBusiness();
    await monthRow(businessId, 0);
    const ask = () =>
      billing().take({ businessId, feature: "address_search", key: "same", as: "system" });

    const outcomes = await atOnce(businessId, [ask, ask]);
    const later = await ask();

    expect([...outcomes, later]).toEqual(["taken", "taken", "taken"]);
    expect(await used(businessId)).toBe(1);
  });

  it("Given the same key at once on both sides of the end of a month, when it is asked, then one is counted", async () => {
    const businessId = await newBusiness();
    await monthRow(businessId, 0, "2027-01-01");
    await monthRow(businessId, 0, "2027-02-01");
    const askAt = (at: string) => async () => {
      const [row] = await owner`
        select billing.take_at(${businessId}, 'address_search', 'edge', 1, ${at}::text::timestamptz) as answer`;
      const answer = row?.answer as { outcome: string } | undefined;
      return answer?.outcome;
    };

    const outcomes = await atOnce(businessId, [
      askAt("2027-01-31 23:59:59.999+00"),
      askAt("2027-02-01 00:00:00+00"),
    ]);

    expect(outcomes).toEqual(["taken", "taken"]);
    expect(await used(businessId)).toBe(1);
  });

  it("Given businesses that ask at once, when many run, some with give back, then none deadlocks", async () => {
    const businesses = [await newBusiness(), await newBusiness(), await newBusiness()];
    const module = createBillingModule({ db: db.openDb(10) });
    const calls = businesses.flatMap((businessId) =>
      Array.from({ length: 20 }, async (_, n) => {
        const call = {
          businessId,
          feature: "address_search",
          key: `key-${n}`,
          as: "system",
        } as const;
        const outcome = await module.take(call);
        if (n % 2 === 0) await Promise.all([module.giveBack(call), module.take(call)]);
        return outcome;
      }),
    );

    const outcomes = await Promise.all(calls);

    expect(new Set(outcomes)).toEqual(new Set(["taken"]));
    const [drift] = await db.admin`
      select count(*)::int as wrong from billing.usage u
       where u.business_id = any(${businesses}::uuid[])
         and u.used <> (select coalesce(sum(k.units), 0) from billing.usage_keys k
                         where k.business_id = u.business_id and k.feature = u.feature
                           and k.answer = 'taken' and not k.given_back)`;
    expect(drift?.wrong).toBe(0);
  });
});

describe("billing: the keys", () => {
  it("Given `paidFeatures` in `@jovi/shared`, when they are compared with `billing.features`, then the keys are the same", async () => {
    const rows = await db.admin<{ key: string }[]>`select key from billing.features`;

    expect(rows.map((row) => row.key).sort()).toEqual([...paidFeatures].sort());
  });
});

// B679. Spec: agent-os/specs/2026-12-25-2350-paid-features/b679.md
describe("billing: the day is full", () => {
  /** Today's address searches of all businesses are used up, and nobody was refused yet. */
  async function fullDay() {
    await db.admin`delete from platform.outbox where name = 'PaidFeatureDayFull'`;
    await db.admin`delete from billing.usage_days where feature = 'address_search'`;
    await db.admin`update billing.features set day_limit = 1 where key = 'address_search'`;
    await db.admin`
      insert into billing.usage_days (feature, day, used)
      values ('address_search', (now() at time zone 'utc')::date, 1)`;
  }
  const ask = (businessId: string) => () =>
    billing().take({ businessId, feature: "address_search", key: "full", as: "system" });
  const events = () => db.admin`select 1 from platform.outbox where name = 'PaidFeatureDayFull'`;

  it("Given the day is full, when more businesses ask, also at once, then there is still one event that day", async () => {
    const businesses = [await newBusiness(), await newBusiness()];
    await fullDay();
    const started: Promise<string>[] = [];

    await owner.begin(async (tx) => {
      const [me] = await tx`select pg_backend_pid() as pid`;
      await tx`select 1 from billing.usage_days where feature = 'address_search' for update`;
      for (const businessId of businesses) {
        started.push(ask(businessId)());
        await untilWaiting(db.admin, me?.pid as number, started.length);
      }
    });
    const outcomes = await Promise.all(started);

    expect(outcomes).toEqual(["paused", "paused"]);
    expect(await events()).toHaveLength(1);
  });

  it("Given `PaidFeatureDayFull`, when the app's outbox delivers it, then one email goes to `SUPPORT_EMAIL`", async () => {
    const businessId = await newBusiness();
    await fullDay();
    const email = createFakeEmailSender();
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async () => {
        throw new Error("no token in this test");
      },
      db: db.openDb(2),
      email,
      supportEmail: "support@jovi.test",
    });
    await ask(businessId)();

    await app.outbox.deliverDue();

    expect(email.sent.map((message) => message.to)).toEqual(["support@jovi.test"]);
  });
});

// B734. Spec: agent-os/specs/2026-12-25-2350-paid-features/b734.md
describe("billing: one person's searches a day, at once", () => {
  let people = 0;

  /** A person active in each of these businesses. Nothing is counted yet today, for anyone. */
  async function personIn(businesses: string[]) {
    // The tests of a full day leave a number of 1.
    await db.admin`update billing.features set day_limit = 2000 where key = 'address_search'`;
    await db.admin`delete from billing.usage_days where feature = 'address_search'`;
    await db.admin`delete from platform.rate_limit_counters where name = 'paid_feature_person_day'`;
    const userId = await db.signUp(`+1512557${String(1000 + ++people)}`);
    for (const businessId of businesses) {
      const roleId = randomUUID();
      await db.admin`
        insert into identity.roles (id, business_id, key, name)
        values (${roleId}, ${businessId}, 'owner', 'Owner')`;
      await db.admin`
        insert into identity.memberships (business_id, user_id, role_id, active)
        values (${businessId}, ${userId}, ${roleId}, true)`;
    }
    return userId;
  }

  async function countedForPerson() {
    const [row] = await db.admin`
      select coalesce(sum(hits), 0)::int as counted from platform.rate_limit_counters
       where name = 'paid_feature_person_day' and ends_at > now()`;
    return row?.counted as number;
  }

  it("Given a person with 99 searches today, when two new sessions ask at once, then one is `taken`, one is `limit_reached` and 100 are counted", async () => {
    const businessId = await newBusiness();
    const userId = await personIn([businessId]);
    await db.admin.begin(async (tx) => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId })}, true)`;
      await tx`
        select billing.take(${businessId}, 'address_search', 'before-' || n, 1)
          from generate_series(1, 99) n`;
    });
    const ask = (key: string) => () =>
      billing().take({ businessId, feature: "address_search", key, as: { userId } });

    const outcomes = await atOnce(businessId, [ask("one"), ask("two")]);

    expect(outcomes.sort()).toEqual(["limit_reached", "taken"]);
    expect(await countedForPerson()).toBe(100);
    expect(await used(businessId)).toBe(100);
  });

  it("Given the same new session asked twice at once, when both end, then the person has one search", async () => {
    const businessId = await newBusiness();
    const userId = await personIn([businessId]);
    await monthRow(businessId, 0);
    const ask = () =>
      billing().take({ businessId, feature: "address_search", key: "same", as: { userId } });

    const outcomes = await atOnce(businessId, [ask, ask]);

    expect(outcomes).toEqual(["taken", "taken"]);
    expect(await countedForPerson()).toBe(1);
  });

  it("Given a give back of a person's last search that has not ended, when a take that started before it waits for it, then the take is counted: 1", async () => {
    const businessId = await newBusiness();
    const userId = await personIn([businessId]);
    const last = { businessId, feature: "address_search", key: "last", as: { userId } } as const;
    expect(await billing().take(last)).toBe("taken");
    const asPerson = (tx: postgres.TransactionSql) =>
      tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId })}, true)`;

    const answers = await owner.begin(async (taker) => {
      // The take's now() is set here, before the give back's.
      await asPerson(taker);
      const { given, take } = await owner.begin(async (giver) => {
        await asPerson(giver);
        const [me] = await giver`select pg_backend_pid() as pid`;
        const [given] = await giver`
          select billing.give_back(${businessId}, 'address_search', 'last') as answer`;
        const take = taker`
          select billing.take(${businessId}, 'address_search', 'next', 1) as answer`.execute();
        await untilWaiting(db.admin, me?.pid as number, 1);
        return { given, take };
      });
      const [taken] = await take;
      return [given?.answer, taken?.answer];
    });

    expect(answers).toEqual([{ outcome: "given_back" }, { outcome: "taken" }]);
    expect(await countedForPerson()).toBe(1);
    expect(await used(businessId)).toBe(1);
  });

  it("Given one person who asks and gives back in two businesses at once, when many run, then none deadlocks and the counts are right", async () => {
    const businesses = [await newBusiness(), await newBusiness()];
    const userId = await personIn(businesses);
    const module = createBillingModule({ db: db.openDb(10) });
    const calls = businesses.flatMap((businessId) =>
      Array.from({ length: 20 }, async (_, n) => {
        const call = {
          businessId,
          feature: "address_search",
          key: `key-${n}`,
          as: { userId },
        } as const;
        const outcome = await module.take(call);
        if (n % 2 === 0) await module.giveBack(call);
        if (n % 4 === 0) await Promise.all([module.take(call), module.giveBack(call)]);
        return outcome;
      }),
    );

    const outcomes = await Promise.all(calls);

    expect(new Set(outcomes)).toEqual(new Set(["taken"]));
    const [kept] = await db.admin`
      select count(*)::int as searches from billing.usage_keys
       where business_id = any(${businesses}::uuid[]) and answer = 'taken' and not given_back`;
    expect(kept?.searches).toBeGreaterThanOrEqual(20);
    expect(await countedForPerson()).toBe(kept?.searches);
    const months = await Promise.all(businesses.map(used));
    expect(months.reduce((sum, month) => sum + month, 0)).toBe(kept?.searches);
  });
});
