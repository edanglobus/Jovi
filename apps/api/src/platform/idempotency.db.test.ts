// Spec: agent-os/specs/2026-12-22-2106-repeat-write-rights (B407). A repeat is the same request
// with the same Idempotency-Key: it answers through the caller's rights of today. Through the
// estimate, close and correct routes; the invoice line is in invoices.routes.db.test.ts.
import { randomUUID } from "node:crypto";
import {
  type ApiError,
  closeJob,
  correctJobAmount,
  type Estimate,
  type Job,
  type JobClose,
  sendEstimate,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "./testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

interface Person {
  userId: string;
  bearer: string;
}

let phoneCount = 0;
const nextPhone = () => `+1512558${String(1000 + phoneCount++).padStart(4, "0")}`;

// Everyone shares one pool (db.app()): a pool each runs Postgres out of connections.
const post = (who: Person, path: string, body: unknown, key?: string) =>
  db.app().request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(body),
  });

async function bodyOf<T>(response: Response, status = 200): Promise<T> {
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json()) as T;
}

async function refused(response: Response, status: number, code: string) {
  const { error } = await bodyOf<ApiError>(response, status);
  expect(error.code).toBe(code);
}

/** What the person is told, without the request's own id. */
async function refusalOf(response: Response) {
  const { error } = (await response.clone().json()) as ApiError;
  return { status: response.status, code: error.code, message: error.message };
}

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  return { userId, bearer: (await db.tokenFor(userId)).bearer };
}

/** An owner and one tech (Ann) who joined by invite. An estimate's send needs the address (B333). */
async function shop() {
  const signedUp = await person();
  const businessId = randomUUID();
  await bodyOf(
    await post(signedUp, "/v1/businesses", {
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  await db.admin`
    update identity.businesses
       set address_street = '100 Congress Ave', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  const owner = { ...signedUp, bearer: (await db.tokenFor(signedUp.userId)).bearer };

  const tech = await person();
  const [user] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const { token } = await bodyOf<{ token: string }>(
    await post(owner, "/v1/invites", { businessId, phone: `+${user?.phone}`, name: "Ann" }),
    201,
  );
  await bodyOf(await post(tech, "/v1/invites/join", { token }));
  const ann = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
  return { businessId, owner, ann };
}

type Shop = Awaited<ReturnType<typeof shop>>;

const ADDRESS = "1 Main St, Austin";
const JOB_NOTE = "Gate code 1234";
const ESTIMATE_NOTE = "Key under the blue pot";

async function newJob(s: Shop) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  await bodyOf(
    await post(s.owner, "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone: nextPhone(),
      customerName: "Carla Customer",
      address: ADDRESS,
      jobTypeId: type?.id,
      urgent: true,
      notes: JOB_NOTE,
      customFields,
    }),
    201,
  );
  await db.admin`
    update customers.customers set email = 'carla@example.com'
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  return jobId;
}

async function annsJob(s: Shop) {
  const jobId = await newJob(s);
  const body = { businessId: s.businessId, techId: s.ann.userId, allowOverlap: true };
  await bodyOf(await post(s.owner, `/v1/jobs/${jobId}/assign`, body));
  return jobId;
}

async function arrive(s: Shop, jobId: string) {
  for (const status of ["on_the_way", "arrived"]) {
    await bodyOf(
      await post(s.ann, `/v1/jobs/${jobId}/status`, { businessId: s.businessId, status }),
    );
  }
}

async function arrivedJob(s: Shop) {
  const jobId = await annsJob(s);
  await arrive(s, jobId);
  return jobId;
}

/** Takes an action from the person's role; the token they hold still names it. */
async function takeAway(s: Shop, who: Person, permission: string) {
  const gone = await db.admin`
    delete from identity.role_permissions p using identity.memberships m
     where m.user_id = ${who.userId} and m.business_id = ${s.businessId}
       and p.role_id = m.role_id and p.permission_key = ${permission}
    returning p.permission_key`;
  expect(gone).toHaveLength(1);
}

async function removeMember(s: Shop, who: Person) {
  await db.admin`
    update identity.memberships set active = false
     where user_id = ${who.userId} and business_id = ${s.businessId}`;
}

const LINES = [
  { text: "Rekey cylinder", quantity: 2, unitCents: 4500 },
  { text: "Smart lock", quantity: 1, unitCents: 24_900 },
];
const LINES_TOTAL = 33_900;

const createEstimate = (s: Shop, who: Person, jobId: string, key: string) =>
  post(
    who,
    `/v1/jobs/${jobId}/estimates`,
    { businessId: s.businessId, lines: LINES, note: ESTIMATE_NOTE },
    key,
  );
const send = (s: Shop, who: Person, estimateId: string, key: string) =>
  post(who, `/v1/estimates/${estimateId}/send`, { businessId: s.businessId }, key);
const revise = (s: Shop, who: Person, estimateId: string, key: string) =>
  post(who, `/v1/estimates/${estimateId}/revise`, { businessId: s.businessId }, key);
const decideByHand = (s: Shop, who: Person, estimateId: string, key: string) =>
  post(
    who,
    `/v1/estimates/${estimateId}/decide`,
    { businessId: s.businessId, decision: "approved", how: "phone", totalCents: LINES_TOTAL },
    key,
  );

type EstimateAnswer = { estimate: Estimate };
type CloseAnswer = { job: Job; close: JobClose };
type CorrectAnswer = CloseAnswer & { correctionCents: number };

async function draft(s: Shop, who: Person, jobId: string) {
  const response = await createEstimate(s, who, jobId, randomUUID());
  return (await bodyOf<EstimateAnswer>(response, 201)).estimate;
}

const close = (s: Shop, who: Person, jobId: string, key: string, more: object = {}) =>
  post(
    who,
    `/v1/jobs/${jobId}/close`,
    {
      businessId: s.businessId,
      result: "done",
      amountCents: 20_000,
      parts: [{ name: "Cylinder", quantity: 1, costCents: 2_000, paidBy: "tech" }],
      paymentMethod: "cash",
      ...more,
    },
    key,
  );

async function closedJob(s: Shop) {
  const jobId = await arrivedJob(s);
  await bodyOf(await close(s, s.ann, jobId, randomUUID()));
  return jobId;
}

const correct = (s: Shop, jobId: string, key: string, amountCents = 30_000) =>
  post(
    s.owner,
    `/v1/jobs/${jobId}/correct-amount`,
    { businessId: s.businessId, amountCents, reason: "Paid for a second lock" },
    key,
  );

/** Every ledger line of the job, whole. */
const ledgerOf = async (jobId: string) => [
  ...(await db.admin`select * from ledger.entries where job_id = ${jobId} order by created_at, id`),
];
const linesOfKind = async (jobId: string, kind: "job" | "correction") =>
  (await ledgerOf(jobId)).filter((line) => line.kind === kind);
const jobRow = async (jobId: string) => {
  const [row] = await db.admin`select * from jobs.jobs where id = ${jobId}`;
  return row;
};

/** What an estimate write could add: versions and outbox rows of the business. */
const savedIn = async (s: Shop) => {
  const [row] = await db.admin<{ versions: number; events: number }[]>`
    select (select count(*)::int from jobs.estimates where business_id = ${s.businessId}) as versions,
           (select count(*)::int from platform.outbox where business_id = ${s.businessId}) as events`;
  return row;
};

/** The answer kept under the key, as the version before would read it. */
async function storedAnswer(s: Shop, who: Person, key: string) {
  const [row] = await db.admin<{ answer: unknown }[]>`
    select answer from platform.idempotency_keys
     where business_id = ${s.businessId} and user_id = ${who.userId} and key = ${key}`;
  return row?.answer;
}

describe("repeated estimate writes", () => {
  it("Given a tech's create, send and revise on their job, when the job is pulled back from them and each is repeated, then each answers 404 `not_found`, the same as an unknown estimate, with no note", async () => {
    const s = await shop();
    const jobId = await annsJob(s);
    const [createKey, sendKey, reviseKey] = [randomUUID(), randomUUID(), randomUUID()];
    const { estimate } = await bodyOf<EstimateAnswer>(
      await createEstimate(s, s.ann, jobId, createKey),
      201,
    );
    await bodyOf(await send(s, s.ann, estimate.id, sendKey));
    await bodyOf(await revise(s, s.ann, estimate.id, reviseKey), 201);
    await bodyOf(await post(s.owner, `/v1/jobs/${jobId}/take-back`, { businessId: s.businessId }));

    const unknown = await send(s, s.ann, randomUUID(), randomUUID());
    const repeats = {
      create: await createEstimate(s, s.ann, jobId, createKey),
      send: await send(s, s.ann, estimate.id, sendKey),
      revise: await revise(s, s.ann, estimate.id, reviseKey),
    };

    await refused(unknown.clone(), 404, "not_found");
    for (const [name, response] of Object.entries(repeats)) {
      expect(await response.clone().text(), name).not.toContain(ESTIMATE_NOTE);
      expect(await refusalOf(response), name).toEqual(await refusalOf(unknown));
    }
  });

  it("Given an owner's decide by hand, when their `job.view_all` is taken away live and the job is not theirs, and it is repeated, then it answers 404 `not_found`", async () => {
    const s = await shop();
    const estimate = await draft(s, s.owner, await annsJob(s));
    const key = randomUUID();
    await bodyOf(await decideByHand(s, s.owner, estimate.id, key));
    await takeAway(s, s.owner, "job.view_all");

    const again = await decideByHand(s, s.owner, estimate.id, key);

    await refused(again, 404, "not_found");
  });

  it("Given a create, send, revise and decide by hand with nothing changed since, when each is repeated, then the answer equals the first and nothing new is saved: no version, no outbox row", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    /** Runs a write and its repeat right after it, before the next write changes the estimate. */
    const twice = async (status: number, write: (key: string) => Promise<Response> | Response) => {
      const key = randomUUID();
      const first = await bodyOf<EstimateAnswer>(await write(key), status);
      const savedBefore = await savedIn(s);

      const again = await bodyOf<EstimateAnswer>(await write(key), status);

      expect(again).toEqual(first);
      expect(await savedIn(s)).toEqual(savedBefore);
      return first.estimate;
    };

    const made = await twice(201, (key) => createEstimate(s, s.owner, jobId, key));
    await twice(200, (key) => send(s, s.owner, made.id, key));
    const next = await twice(201, (key) => revise(s, s.owner, made.id, key));
    const decided = await twice(200, (key) => decideByHand(s, s.owner, next.id, key));

    expect(decided.status).toBe("approved");
    expect((await savedIn(s))?.versions).toBe(2);
  });

  it("Given a sent estimate approved since, when the send is repeated, then it answers 200 with status approved", async () => {
    const s = await shop();
    const { id } = await draft(s, s.owner, await newJob(s));
    const key = randomUUID();
    await bodyOf(await send(s, s.owner, id, key));
    const { estimate: approved } = await bodyOf<EstimateAnswer>(
      await decideByHand(s, s.owner, id, randomUUID()),
    );

    const again = await send(s, s.owner, id, key);

    const { estimate } = await bodyOf<EstimateAnswer>(again);
    expect(estimate.status).toBe("approved");
    expect(estimate).toEqual(approved);
  });

  it("Given a send answer stored without `decidedHow` and `decidedBy`, when it is repeated, then it answers 200 with both null", async () => {
    const s = await shop();
    const { id } = await draft(s, s.owner, await newJob(s));
    const key = randomUUID();
    const first = await bodyOf<EstimateAnswer>(await send(s, s.owner, id, key));
    await db.admin`
      update platform.idempotency_keys
         set answer = answer #- '{estimate,decidedHow}' #- '{estimate,decidedBy}'
       where business_id = ${s.businessId} and key = ${key}`;

    const again = await send(s, s.owner, id, key);

    const answer = await bodyOf<EstimateAnswer>(again);
    expect(answer.estimate).toMatchObject({ decidedHow: null, decidedBy: null });
    expect(answer).toEqual(first);
  });
});

describe("a repeated close", () => {
  it("Given a tech's done close whose answer was lost, when it is repeated, then it answers 200 equal to the first answer, with one ledger move", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    const first = await bodyOf<CloseAnswer>(await close(s, s.ann, jobId, key));

    const again = await close(s, s.ann, jobId, key);

    expect(await bodyOf(again)).toEqual(first);
    expect(await linesOfKind(jobId, "job")).toHaveLength(1);
  });

  it("Given a tech's customer canceled close, when it is repeated, then it answers 200 with the job canceled and the reason", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    const cancel = () =>
      post(
        s.ann,
        `/v1/jobs/${jobId}/close`,
        { businessId: s.businessId, result: "customer_canceled", cancelReason: "No one home" },
        key,
      );
    const first = await bodyOf<CloseAnswer>(await cancel());

    const again = await cancel();

    const answer = await bodyOf<CloseAnswer>(again);
    expect(answer).toEqual(first);
    expect(answer).toMatchObject({
      job: { status: "canceled" },
      close: { result: "customer_canceled", cancelReason: "No one home", money: null },
    });
  });

  it("Given a done close corrected by the owner since, when the tech repeats the close, then it answers 200 with today's money and the ledger does not change", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    await bodyOf(await close(s, s.ann, jobId, key));
    const corrected = await bodyOf<CorrectAnswer>(await correct(s, jobId, randomUUID()));
    const ledgerBefore = await ledgerOf(jobId);

    const again = await close(s, s.ann, jobId, key);

    const answer = await bodyOf<CloseAnswer>(again);
    expect(answer.close.money?.amountCents).toBe(30_000);
    // The owner's answer, without the customer: the tech's job is closed (B433).
    const job = { ...corrected.job, address: "", notes: null, customFields: {} };
    expect(answer).toEqual({ job, close: corrected.close });
    expect(await ledgerOf(jobId)).toEqual(ledgerBefore);
  });

  it("Given someone who closed another tech's job, when their `job.view_all` is taken away live and it is repeated, then it answers 404 `not_found`, with no address or note", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    const first = await bodyOf<CloseAnswer>(await close(s, s.owner, jobId, key));
    const whileAllowed = await bodyOf(await close(s, s.owner, jobId, key));
    await takeAway(s, s.owner, "job.view_all");

    const again = await close(s, s.owner, jobId, key);

    expect(whileAllowed).toEqual(first);
    const text = await again.clone().text();
    expect(text).not.toContain(ADDRESS);
    expect(text).not.toContain(JOB_NOTE);
    await refused(again, 404, "not_found");
  });

  it("Given a closer whose `job.close` is taken away live, when it is repeated, then it answers 403 `permission_denied`, the same as for an unknown job", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    await bodyOf(await close(s, s.ann, jobId, key));
    await takeAway(s, s.ann, "job.close");

    const again = await close(s, s.ann, jobId, key);
    const unknown = await close(s, s.ann, randomUUID(), randomUUID());

    await refused(again.clone(), 403, "permission_denied");
    expect(await refusalOf(again)).toEqual(await refusalOf(unknown));
  });

  it("Given a closer removed from the business after their token was issued, when they repeat or send a new close, then it answers 404 `not_found`", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    await bodyOf(await close(s, s.ann, jobId, key));
    const openJobId = await arrivedJob(s);
    await removeMember(s, s.ann);

    const again = await close(s, s.ann, jobId, key);
    const newClose = await close(s, s.ann, openJobId, randomUUID());

    await refused(again, 404, "not_found");
    await refused(newClose, 404, "not_found");
    expect((await jobRow(openJobId))?.status).toBe("arrived");
  });

  it("Given a close stored with no job `number`, when it is repeated, then it answers 200 with the job's number", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    await bodyOf(await close(s, s.ann, jobId, key));
    await db.admin`
      update platform.idempotency_keys set answer = answer #- '{job,number}'
       where business_id = ${s.businessId} and key = ${key}`;

    const again = await close(s, s.ann, jobId, key);

    const answer = await bodyOf<CloseAnswer>(again);
    expect(answer.job.number).toBe(Number((await jobRow(jobId))?.number));
  });

  it("Given a done close with `customerEmail`, when it is repeated, then the email is written once", async () => {
    const s = await shop();
    const jobId = await arrivedJob(s);
    const key = randomUUID();
    // The owner: a tech never replaces the saved email (B496).
    const withEmail = () => close(s, s.owner, jobId, key, { customerEmail: "dana@example.com" });
    const emailWrites = async () => {
      const [row] = await db.admin<{ n: number }[]>`
        select count(*)::int as n from audit.log l join jobs.jobs j on j.customer_id = l.row_id
         where j.id = ${jobId} and l.action = 'customers.customers.update'
           and l.changed_columns @> array['email']`;
      return row?.n ?? 0;
    };
    const before = await emailWrites();
    await bodyOf(await withEmail());

    const again = await withEmail();

    await bodyOf(again);
    expect((await emailWrites()) - before).toBe(1);
  });
});

describe("a repeated correction", () => {
  it("Given an owner's correction, when it is repeated, then it answers 200 equal to the first answer and there is one correction entry", async () => {
    const s = await shop();
    const jobId = await closedJob(s);
    const key = randomUUID();
    const first = await bodyOf<CorrectAnswer>(await correct(s, jobId, key));

    const again = await correct(s, jobId, key);

    expect(await bodyOf(again)).toEqual(first);
    expect(await linesOfKind(jobId, "correction")).toHaveLength(1);
  });

  it("Given a correction and a second one with another key since, when the first is repeated, then it answers the first `correctionCents` with today's job and money, and writes nothing", async () => {
    const s = await shop();
    const jobId = await closedJob(s);
    const key = randomUUID();
    const first = await bodyOf<CorrectAnswer>(await correct(s, jobId, key, 30_000));
    const second = await bodyOf<CorrectAnswer>(await correct(s, jobId, randomUUID(), 25_000));
    const before = { ledger: await ledgerOf(jobId), job: await jobRow(jobId) };

    const again = await correct(s, jobId, key, 30_000);

    expect(second.correctionCents).not.toBe(first.correctionCents);
    expect(await bodyOf(again)).toEqual({
      job: second.job,
      close: second.close,
      correctionCents: first.correctionCents,
    });
    expect({ ledger: await ledgerOf(jobId), job: await jobRow(jobId) }).toEqual(before);
  });

  it("Given a corrector whose `job.change_amount_after_close` is taken away live, when it is repeated, then it answers 403 `permission_denied`", async () => {
    const s = await shop();
    const jobId = await closedJob(s);
    const key = randomUUID();
    await bodyOf(await correct(s, jobId, key));
    await takeAway(s, s.owner, "job.change_amount_after_close");

    const again = await correct(s, jobId, key);

    await refused(again, 403, "permission_denied");
  });

  it("Given a corrector removed from the business after their token was issued, when they repeat, then it answers 404 `not_found`", async () => {
    const s = await shop();
    const jobId = await closedJob(s);
    const key = randomUUID();
    await bodyOf(await correct(s, jobId, key));
    await removeMember(s, s.owner);

    const again = await correct(s, jobId, key);

    await refused(again, 404, "not_found");
  });
});

describe("stored answers with both versions running, and after an erase", () => {
  /** One job with an estimate sent, then closed, then corrected, each under its own key. */
  async function threeWrites(s: Shop) {
    const jobId = await annsJob(s);
    const { id } = await draft(s, s.owner, jobId);
    const keys = { send: randomUUID(), close: randomUUID(), correct: randomUUID() };
    const writes = {
      send: () => send(s, s.owner, id, keys.send),
      close: () => close(s, s.ann, jobId, keys.close),
      correct: () => correct(s, jobId, keys.correct),
    };
    await bodyOf(await writes.send());
    await arrive(s, jobId);
    await bodyOf(await writes.close());
    await bodyOf(await writes.correct());
    return { jobId, keys, writes };
  }

  it("Given a close, a correct and an estimate send, when their stored answers are read, then each still parses as the whole contract answer, so the version before can repeat it", async () => {
    const s = await shop();
    const { keys } = await threeWrites(s);

    const stored = {
      close: await storedAnswer(s, s.ann, keys.close),
      correct: await storedAnswer(s, s.owner, keys.correct),
      send: await storedAnswer(s, s.owner, keys.send),
    };

    expect(closeJob.response.schema.parse(stored.close)).toEqual(stored.close);
    expect(correctJobAmount.response.schema.parse(stored.correct)).toEqual(stored.correct);
    expect(sendEstimate.response.schema.parse(stored.send)).toEqual(stored.send);
  });

  it("Given a customer erased after a close, a correct and an estimate send, when each is repeated, then it answers 409 `idempotency_key_reused`, runs nothing and shows no detail", async () => {
    const s = await shop();
    const { jobId, writes } = await threeWrites(s);
    const customerId = (await jobRow(jobId))?.customer_id;
    await bodyOf(
      await post(s.owner, `/v1/customers/${customerId}/erase`, { businessId: s.businessId }),
    );
    const state = async () => ({
      job: await jobRow(jobId),
      ledger: await ledgerOf(jobId),
      saved: await savedIn(s),
    });
    const before = await state();

    const repeats = {
      send: await writes.send(),
      close: await writes.close(),
      correct: await writes.correct(),
    };

    for (const [name, response] of Object.entries(repeats)) {
      const text = await response.clone().text();
      for (const detail of [ADDRESS, JOB_NOTE, ESTIMATE_NOTE, "Carla"]) {
        expect(text, name).not.toContain(detail);
      }
      await refused(response, 409, "idempotency_key_reused");
    }
    expect(await state()).toEqual(before);
  });
});
