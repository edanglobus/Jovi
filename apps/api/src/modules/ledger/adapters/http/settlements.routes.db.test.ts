// Spec: agent-os/specs/2026-12-23-0001-settle-up-seen-amount (B441, repeats and races).
// Close week through the real route on a real Postgres. Races run on two connections in forced
// order: one transaction holds the week lock or an open job close while the owner confirms.
import { randomUUID } from "node:crypto";
import type { ApiError, ListedBalance, Settlement } from "@jovi/shared";
import type postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakePushSender } from "../../../../integrations/push";
import {
  expectNoCrash,
  inOrderAtRow,
  startTestDb,
  type TestDb,
  untilWaiting,
} from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512559${String(1000 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;
interface Person {
  userId: string;
  phone: string;
  bearer: string;
  app: App;
}

const post = (who: Person, path: string, body: unknown, key?: string) =>
  who.app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(body),
  });

async function expectStatus(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);
  return response;
}

async function person(): Promise<Person> {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const { bearer } = await db.tokenFor(userId);
  return { userId, phone, bearer, app: db.app({ db: db.openDb(2) }) };
}

const freshToken = async (who: Person): Promise<Person> => ({
  ...who,
  bearer: (await db.tokenFor(who.userId)).bearer,
});

async function join(owner: Person, businessId: string, name: string) {
  const joiner = await person();
  const invite = await post(owner, "/v1/invites", { businessId, phone: joiner.phone, name });
  const { token } = (await (await expectStatus(invite, 201)).json()) as { token: string };
  await expectStatus(await post(joiner, "/v1/invites/join", { token }), 200);
  return freshToken(joiner);
}

/** An owner and one tech who joined by invite. */
async function shop() {
  const founder = await person();
  const businessId = randomUUID();
  const created = await post(founder, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  await expectStatus(created, 201);
  const owner = await freshToken(founder);
  return { businessId, owner, ann: await join(owner, businessId, "Ann") };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** A second owner: joined like anyone, then given the owner role. */
async function secondOwner(s: Shop) {
  const joined = await join(s.owner, s.businessId, "Oscar");
  await db.admin`
    update identity.memberships set role_id =
      (select id from identity.roles where business_id = ${s.businessId} and key = 'owner')
     where business_id = ${s.businessId} and user_id = ${joined.userId}`;
  return freshToken(joined);
}

/** A job Ann arrived at, ready to close. */
async function arrivedJob(s: Shop) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const created = await post(s.owner, "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    urgent: true,
    customFields,
  });
  await expectStatus(created, 201);
  const assigned = await post(s.owner, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: s.ann.userId,
    allowOverlap: true,
  });
  await expectStatus(assigned, 200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await post(s.ann, `/v1/jobs/${jobId}/status`, {
      businessId: s.businessId,
      status,
    });
    await expectStatus(moved, 200);
  }
  return jobId;
}

/** A card job Ann closed: the business holds the money and owes her share. */
async function doneJob(s: Shop, amountCents = 20_000) {
  const jobId = await arrivedJob(s);
  const closed = await post(
    s.ann,
    `/v1/jobs/${jobId}/close`,
    { businessId: s.businessId, result: "done", amountCents, parts: [], paymentMethod: "card" },
    randomUUID(),
  );
  await expectStatus(closed, 200);
  return jobId;
}

/** What the owner sees in Balances. */
async function balanceOf(s: Shop) {
  const response = await s.owner.app.request(`/v1/balances?businessId=${s.businessId}`, {
    headers: { authorization: `Bearer ${s.owner.bearer}` },
  });
  const { balances } = (await (await expectStatus(response, 200)).json()) as {
    balances: { techId: string; balanceCents: number }[];
  };
  const cents = balances.find((one) => one.techId === s.ann.userId)?.balanceCents;
  if (cents === undefined) throw new Error("Ann has no balance");
  return cents;
}

const confirm = (s: Shop, seenBalanceCents: number, key = randomUUID() as string, by = s.owner) =>
  post(
    by,
    "/v1/settlements",
    { businessId: s.businessId, techId: s.ann.userId, seenBalanceCents },
    key,
  );
const settlementOf = async (response: Response) =>
  ((await response.clone().json()) as { settlement: Settlement }).settlement;
const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

const settlements = async (s: Shop) => {
  const [row] = await db.admin`
    select count(*)::int as n from ledger.settlements where business_id = ${s.businessId}`;
  return row?.n as number;
};
const openLines = async (s: Shop) => {
  const [row] = await db.admin`
    select count(*)::int as n from ledger.entries e
     where e.business_id = ${s.businessId}
       and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)`;
  return row?.n as number;
};

/** Makes the rest of the transaction run as the API does for this person. */
async function asApiFor(tx: postgres.TransactionSql, who: Person) {
  const claims = JSON.stringify({ sub: who.userId, role: "authenticated" });
  await tx`select set_config('request.jwt.claims', ${claims}, true)`;
  await tx`set local role jovi_api`;
}

describe("Repeats", () => {
  it("Given a settled week, when the same key and amount are sent again, then the first settlement is answered again, also when a new job closed since, and there is one settlement", async () => {
    const s = await shop();
    await doneJob(s);
    const seen = await balanceOf(s);
    const key = randomUUID();
    const first = await expectStatus(await confirm(s, seen, key), 201);

    const again = await confirm(s, seen, key);
    await doneJob(s, 9_000);
    const later = await confirm(s, seen, key);

    await expectStatus(again, 201);
    await expectStatus(later, 201);
    expect((await settlementOf(first)).amountCents).toBe(seen);
    expect(await settlementOf(again)).toEqual(await settlementOf(first));
    expect(await settlementOf(later)).toEqual(await settlementOf(first));
    expect([await settlements(s), await openLines(s)]).toEqual([1, 1]);
  });

  it("Given a settled week, when the same key is sent with another amount, then they get 409 `idempotency_key_reused` and there is one settlement", async () => {
    const s = await shop();
    await doneJob(s);
    const seen = await balanceOf(s);
    const key = randomUUID();
    await expectStatus(await confirm(s, seen, key), 201);

    const other = await confirm(s, seen + 100, key);

    await expectStatus(other, 409);
    expect(await codeOf(other)).toBe("idempotency_key_reused");
    expect(await settlements(s)).toBe(1);
  });

  it("Given a refused settlement, when the same key is sent with the live balance, then it is settled (a refusal keeps no key)", async () => {
    const s = await shop();
    await doneJob(s);
    const live = await balanceOf(s);
    const key = randomUUID();

    const refused = await confirm(s, live + 100, key);
    const settled = await confirm(s, live, key);

    await expectStatus(refused, 409);
    expect(await codeOf(refused)).toBe("balance_changed");
    await expectStatus(settled, 201);
    expect((await settlementOf(settled)).amountCents).toBe(live);
    expect([await settlements(s), await openLines(s)]).toEqual([1, 0]);
  });
});

describe("Races", () => {
  it("Given the owner saw the balance, when a job closes before they confirm, then they get 409 `balance_changed` and every line stays open", async () => {
    const s = await shop();
    await doneJob(s);
    const seen = await balanceOf(s);
    await doneJob(s, 9_000);

    const response = await confirm(s, seen);

    await expectStatus(response, 409);
    expect(await codeOf(response)).toBe("balance_changed");
    expect([await settlements(s), await openLines(s)]).toEqual([0, 2]);
  });

  it("Given a correction of the tech's job holds the week lock, when the owner confirms the old amount, then the settlement waits, answers 409 `balance_changed` once the correction is saved, and settles nothing", async () => {
    const s = await shop();
    const jobId = await doneJob(s, 20_000);
    const seen = await balanceOf(s);
    let confirming: Promise<Response> | undefined;

    await db.admin.begin(async (tx) => {
      const [me] = await tx`select pg_backend_pid() as pid`;
      await asApiFor(tx, s.owner);
      const money = {
        amount_cents: 30_000,
        tech_share_cents: seen + 5_000,
        business_share_cents: 25_000 - seen,
        balance_change_cents: seen + 5_000,
        reason: "Customer paid for a second lock",
      };
      const [row] = await tx`
        select jobs.correct_amount(${s.businessId}, ${jobId}, ${tx.json(money)}) as answer`;
      expect(row?.answer.outcome).toBe("corrected");
      confirming = Promise.resolve(confirm(s, seen));
      // Throws when the settlement does not wait for the correction.
      await untilWaiting(db.admin, me?.pid as number, 1);
    });
    const response = (await confirming) as Response;

    await expectStatus(response, 409);
    expect(await codeOf(response)).toBe("balance_changed");
    expect([await settlements(s), await openLines(s)]).toEqual([0, 2]);
    expect(await balanceOf(s)).toBe(seen + 5_000);
  });

  it("Given a job close that is not committed yet, when the owner confirms the amount they saw, then the week is settled for that amount and the new job's line stays open", async () => {
    const s = await shop();
    await doneJob(s, 20_000);
    const seen = await balanceOf(s);
    const jobId = await arrivedJob(s);
    let response: Response | undefined;

    await db.admin.begin(async (tx) => {
      await asApiFor(tx, s.ann);
      const money = {
        amount_cents: 9_000,
        parts: [],
        payment_method: "card",
        paid_to: "business",
        tech_percent: 40,
        tech_share_cents: 3_600,
        business_share_cents: 5_400,
        balance_change_cents: 3_600,
      };
      const [row] = await tx`
        select jobs.close_job(${s.businessId}, ${jobId}, 'done', ${tx.json(money)}, null) as answer`;
      expect(row?.answer.outcome).toBe("closed");
      response = await confirm(s, seen);
    });

    await expectStatus(response as Response, 201);
    expect((await settlementOf(response as Response)).amountCents).toBe(seen);
    expect([await settlements(s), await openLines(s)]).toEqual([1, 1]);
    expect(await balanceOf(s)).toBe(3_600);
  });

  it("Given two owners confirm the same amount at once with their own keys, when both are answered, then one gets 201, the other 409 `nothing_to_settle`, and there is one settlement", async () => {
    const s = await shop();
    const oscar = await secondOwner(s);
    await doneJob(s);
    const seen = await balanceOf(s);

    const answers = await inOrderAtRow(
      db.admin,
      (tx) => tx`select ledger.lock_tech_week(${s.businessId}, ${s.ann.userId})`,
      [() => confirm(s, seen), () => confirm(s, seen, randomUUID(), oscar)],
    );

    await expectNoCrash(answers);
    expect(answers.map((one) => one.status).sort()).toEqual([201, 409]);
    const refused = answers.find((one) => one.status === 409) as Response;
    expect(await codeOf(refused)).toBe("nothing_to_settle");
    expect([await settlements(s), await openLines(s)]).toEqual([1, 0]);
  });
});

// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381)
describe("Jobs since the last settle-up", () => {
  /** The balances as this person reads them. */
  const balancesFor = async (s: Shop, who: Person) => {
    const response = await who.app.request(`/v1/balances?businessId=${s.businessId}`, {
      headers: { authorization: `Bearer ${who.bearer}` },
    });
    const body = (await (await expectStatus(response, 200)).json()) as {
      balances: ListedBalance[];
    };
    return body.balances;
  };

  it("Given the route, then it answers `jobs` and `settledAt` as a UTC time, and every balance is the number it was before", async () => {
    const s = await shop();
    await doneJob(s);
    await doneJob(s, 9_000);
    const neverSettled = await balancesFor(s, s.owner);
    const seen = await balanceOf(s);

    const settlement = await settlementOf(await expectStatus(await confirm(s, seen), 201));
    const justSettled = await balancesFor(s, s.owner);
    await doneJob(s, 9_000);
    const later = await balancesFor(s, s.owner);
    const own = await balancesFor(s, s.ann);

    const [line] = await db.admin`
      select e.cents::int as cents from ledger.entries e
       where e.business_id = ${s.businessId}
         and not exists (select 1 from ledger.settlement_entries se where se.entry_id = e.id)`;
    const ann = { techId: s.ann.userId, techName: "Ann" };
    const { closedAt } = settlement;
    expect(neverSettled).toEqual([{ ...ann, balanceCents: seen, jobs: 2, settledAt: null }]);
    expect(justSettled).toEqual([{ ...ann, balanceCents: 0, jobs: 0, settledAt: closedAt }]);
    expect(later).toEqual([{ ...ann, balanceCents: line?.cents, jobs: 1, settledAt: closedAt }]);
    expect(own).toEqual(later);
  });
});

// Spec: agent-os/specs/2026-12-26-0840-week-closed-notice (B646). The functions are in
// supabase/tests/week_closed_notice.sql.
describe("the tech's week closed notice", () => {
  it("Given a settled week, when the same key is sent again, then the tech still has one `week_closed`, pushed once", async () => {
    const s = await shop();
    await doneJob(s);
    const seen = await balanceOf(s);
    const key = randomUUID();
    const push = createFakePushSender();
    const owner = { ...s.owner, app: db.app({ db: db.openDb(2), push }) };

    await expectStatus(await confirm(s, seen, key, owner), 201);
    await expectStatus(await confirm(s, seen, key, owner), 201);

    const notices = await db.admin`
      select user_id, job_id from messaging.notifications
       where business_id = ${s.businessId} and category = 'week_closed'`;
    expect([...notices]).toEqual([{ user_id: s.ann.userId, job_id: null }]);
    expect(
      push.sent.filter(
        ({ userId, category }) => userId === s.ann.userId && category === "week_closed",
      ),
    ).toHaveLength(1);
  });
});
