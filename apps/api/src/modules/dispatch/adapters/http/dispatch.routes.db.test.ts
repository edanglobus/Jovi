// Spec: agent-os/specs/2026-12-14-2130-two-connection-accept (acceptance "Two accepts", "Assign against accept").
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createFakePushSender, type PushSender } from "../../../../integrations/push";
import type { Db } from "../../../../platform/db";
import { createLogger, type LogFields, type Logger } from "../../../../platform/logger";
import {
  expectNoCrash,
  inOrderAtJobRow as inOrderAt,
  inOrderAtRow,
  startTestDb,
  type TestDb,
  untilWaiting,
  waitingBehind,
} from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

// Each person has their own pool. Kept to the end of the file, they pass Postgres's 100 connections.
const pools: Db[] = [];
afterEach(async () => {
  await Promise.all(pools.splice(0).map((pool) => pool.close()));
});

let phoneCount = 0;
const nextPhone = () => `+1512555${String(7000 + phoneCount++).padStart(4, "0")}`;

const post = (app: ReturnType<TestDb["app"]>, bearer: string, path: string, body: unknown) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify(body),
  });

interface Person {
  userId: string;
  bearer: string;
  // Its own pool: every caller is its own connection.
  app: ReturnType<TestDb["app"]>;
}

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  const pool = db.openDb(2);
  pools.push(pool);
  return { userId, bearer, app: db.app({ db: pool }) };
}

/** An owner with a business, and techs who joined it by invite, as in the pilot. */
async function shop(techCount: number) {
  const owner = await person();
  const businessId = randomUUID();
  const created = await post(owner.app, owner.bearer, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const ownerToken = await db.tokenFor(owner.userId);
  const ownerCaller: Person = { ...owner, bearer: ownerToken.bearer };

  const techs: Person[] = [];
  for (let i = 0; i < techCount; i++) {
    const tech = await person();
    const phone = await db.admin`select phone from auth.users where id = ${tech.userId}`;
    const invite = await post(ownerCaller.app, ownerCaller.bearer, "/v1/invites", {
      businessId,
      phone: `+${phone[0]?.phone}`,
      name: `Tech ${i}`,
    });
    expect(invite.status).toBe(201);
    const { token } = (await invite.json()) as { token: string };
    const joined = await post(tech.app, tech.bearer, "/v1/invites/join", { token });
    expect(joined.status).toBe(200);
    techs.push({ ...tech, bearer: (await db.tokenFor(tech.userId)).bearer });
  }
  return { businessId, owner: ownerCaller, techs };
}

type Shop = Awaited<ReturnType<typeof shop>>;

/** A job offered to the given techs. */
async function offeredJob(s: Shop, offeredTo: Person[]) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const created = await post(s.owner.app, s.owner.bearer, "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    urgent: true,
    customFields,
  });
  expect(created.status, await created.clone().text()).toBe(201);
  const sent = await post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/offers`, {
    businessId: s.businessId,
    techIds: offeredTo.map((tech) => tech.userId),
  });
  expect(sent.status).toBe(201);
  return jobId;
}

const accept = (s: Shop, tech: Person, jobId: string) =>
  post(tech.app, tech.bearer, `/v1/jobs/${jobId}/accept`, { businessId: s.businessId });

const assign = (s: Shop, jobId: string, techId: string) =>
  post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId,
    allowOverlap: true,
  });

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

const inOrderAtJobRow = (jobId: string, calls: (() => Response | Promise<Response>)[]) =>
  inOrderAt(db.admin, jobId, calls);

const statusesOf = (answers: Response[]) => answers.map((a) => a.status).sort();

describe("two accepts against the real database", () => {
  it("given a job offered to two techs and both accepts held at the job row, when the row is let go, then one tech gets 200 with the job and the other gets 409 job_taken, and neither gets 500", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await offeredJob(s, [ann, dan]);

    const [annAnswer, danAnswer] = (await inOrderAtJobRow(jobId, [
      () => accept(s, ann, jobId),
      () => accept(s, dan, jobId),
    ])) as [Response, Response];

    await expectNoCrash([annAnswer, danAnswer]);
    expect(annAnswer.status).toBe(200);
    expect(((await annAnswer.json()) as { job: { id: string } }).job.id).toBe(jobId);
    expect(danAnswer.status).toBe(409);
    expect(await codeOf(danAnswer)).toBe("job_taken");
  });

  it("given that race, when it is over, then the job is accepted with the winner as its tech, the winner's offer is accepted and the other offer is taken", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await offeredJob(s, [ann, dan]);
    const answers = await inOrderAtJobRow(jobId, [
      () => accept(s, ann, jobId),
      () => accept(s, dan, jobId),
    ]);
    await expectNoCrash(answers);

    const [job] = await db.admin`select status, tech_id from jobs.jobs where id = ${jobId}`;
    const offers = await db.admin`
      select tech_id, answer from dispatch.job_offers where job_id = ${jobId}`;

    expect(job).toEqual({ status: "accepted", tech_id: ann.userId });
    expect(offers.find((o) => o.tech_id === ann.userId)?.answer).toBe("accepted");
    expect(offers.find((o) => o.tech_id === dan.userId)?.answer).toBe("taken");
  });

  // B898, spec 2026-12-28-1400-servlex-look.
  it.each([
    { first: "undo", statuses: [200, 200], after: { status: "accepted", isDans: true } },
    { first: "accept", statuses: [409, 200], after: { status: "offered", isDans: false } },
  ])(
    "given Ann took the job, when her undo and Dan's accept meet and the $first is first, then the job is Dan's or open for both, never both or stuck",
    async ({ first, statuses, after }) => {
      const s = await shop(2);
      const [ann, dan] = s.techs as [Person, Person];
      const jobId = await offeredJob(s, [ann, dan]);
      expect((await accept(s, ann, jobId)).status).toBe(200);
      const undo = () =>
        post(ann.app, ann.bearer, `/v1/jobs/${jobId}/accept/undo`, { businessId: s.businessId });
      const danAccepts = () => accept(s, dan, jobId);

      const answers = await inOrderAt(
        db.admin,
        jobId,
        first === "undo" ? [undo, danAccepts] : [danAccepts, undo],
      );

      await expectNoCrash(answers);
      expect(answers.map((answer) => answer.status)).toEqual(statuses);
      const [job] = await db.admin`select status, tech_id from jobs.jobs where id = ${jobId}`;
      expect(job).toEqual({ status: after.status, tech_id: after.isDans ? dan.userId : null });
      const open = await db.admin`
      select 1 from dispatch.job_offers where job_id = ${jobId} and answer is null`;
      expect(open).toHaveLength(after.isDans ? 0 : 2);
    },
  );

  it("given a job offered to two techs, when both accept at the same time in 20 rounds, then every round has exactly one 200 and one 409 job_taken, and no 500", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const rounds: Response[][] = [];

    for (let round = 0; round < 20; round++) {
      const jobId = await offeredJob(s, [ann, dan]);
      rounds.push(await Promise.all([accept(s, ann, jobId), accept(s, dan, jobId)]));
    }

    for (const answers of rounds) {
      await expectNoCrash(answers);
      expect(statusesOf(answers)).toEqual([200, 409]);
      const loser = answers.find((a) => a.status === 409) as Response;
      expect(await codeOf(loser)).toBe("job_taken");
    }
  }, 60_000);
});

describe("assign against accept against the real database", () => {
  async function noOpenOffer(jobId: string) {
    return db.admin`select id from dispatch.job_offers where job_id = ${jobId} and answer is null`;
  }

  it("given a job offered to tech A, when A's accept gets the job row first and the owner's assign to tech B waits behind it, then accept gets 200, assign gets 409 job_not_open, A is the job's tech, no offer is left open and no 500", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await offeredJob(s, [ann]);

    const [annAccept, danAssign] = (await inOrderAtJobRow(jobId, [
      () => accept(s, ann, jobId),
      () => assign(s, jobId, dan.userId),
    ])) as [Response, Response];

    await expectNoCrash([annAccept, danAssign]);
    expect(annAccept.status).toBe(200);
    expect(danAssign.status).toBe(409);
    expect(await codeOf(danAssign)).toBe("job_not_open");
    const [job] = await db.admin`select status, tech_id from jobs.jobs where id = ${jobId}`;
    expect(job).toEqual({ status: "accepted", tech_id: ann.userId });
    expect(await noOpenOffer(jobId)).toEqual([]);
  });

  it("given a job offered to tech A, when the owner's assign to tech B gets the job row first and A's accept waits behind it, then assign gets 200, accept gets 409 job_taken, B is the job's tech, no offer is left open and no 500", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await offeredJob(s, [ann]);

    const [danAssign, annAccept] = (await inOrderAtJobRow(jobId, [
      () => assign(s, jobId, dan.userId),
      () => accept(s, ann, jobId),
    ])) as [Response, Response];

    await expectNoCrash([danAssign, annAccept]);
    expect(danAssign.status).toBe(200);
    expect(annAccept.status).toBe(409);
    expect(await codeOf(annAccept)).toBe("job_taken");
    const [job] = await db.admin`select status, tech_id from jobs.jobs where id = ${jobId}`;
    expect(job).toEqual({ status: "accepted", tech_id: dan.userId });
    expect(await noOpenOffer(jobId)).toEqual([]);
  });

  it("given a job offered to tech A, when the owner assigns it to tech B and A accepts at the same time in 20 rounds, then every round has exactly one winner and no 500", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const rounds: [Response, Response][] = [];

    for (let round = 0; round < 20; round++) {
      const jobId = await offeredJob(s, [ann]);
      rounds.push(await Promise.all([accept(s, ann, jobId), assign(s, jobId, dan.userId)]));
    }

    for (const [annAccept, danAssign] of rounds) {
      await expectNoCrash([annAccept, danAssign]);
      const assignWon = danAssign.status === 200 && annAccept.status === 409;
      const acceptWon = annAccept.status === 200 && danAssign.status === 409;
      expect(assignWon || acceptWon).toBe(true);
      expect(await codeOf(assignWon ? annAccept : danAssign)).toBe(
        assignWon ? "job_taken" : "job_not_open",
      );
    }
  }, 60_000);
});

// B75 availability. Spec: agent-os/specs/2026-12-14-2350-quiet-hours (acceptance "API", "Permissions").
const call = (person: Person, method: string, path: string, body?: unknown) =>
  person.app.request(path, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${person.bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** A new job in the shop, not offered yet. The same phone twice is the same customer. */
async function newJob(s: Shop, phone = nextPhone()) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const created = await call(s.owner, "POST", "/v1/jobs", {
    id: jobId,
    businessId: s.businessId,
    phone,
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    urgent: false,
    customFields,
  });
  expect(created.status, await created.clone().text()).toBe(201);
  return jobId;
}

const setAvailable = (s: Shop, tech: Person, available: boolean) =>
  call(tech, "PUT", "/v1/availability", { businessId: s.businessId, available });

const sendOffersTo = (s: Shop, jobId: string, techIds?: string[]) =>
  call(s.owner, "POST", `/v1/jobs/${jobId}/offers`, {
    businessId: s.businessId,
    ...(techIds ? { techIds } : {}),
  });

const errorOf = async (response: Response) => ((await response.clone().json()) as ApiError).error;

describe("availability against the real database", () => {
  it("given a tech, when they get availability, then 200 with available true; putting false answers false", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];

    const read = await call(ann, "GET", `/v1/availability?businessId=${s.businessId}`);
    const off = await setAvailable(s, ann, false);

    expect(read.status).toBe(200);
    expect(await read.json()).toEqual({ availability: { available: true } });
    expect(off.status).toBe(200);
    expect(await off.json()).toEqual({ availability: { available: false } });
  });

  it("given a picked tech who is unavailable, when the owner sends offers, then 400 validation_failed with path techIds.<n>", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await newJob(s);
    expect((await setAvailable(s, dan, false)).status).toBe(200);

    const response = await sendOffersTo(s, jobId, [ann.userId, dan.userId]);

    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe("validation_failed");
    expect(error.details).toEqual([{ path: "techIds.1", message: "Not available for offers" }]);
  });

  it("given everyone else unavailable, when the owner sends offers to everyone, then 409 no_techs", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await newJob(s);
    expect((await setAvailable(s, ann, false)).status).toBe(200);
    expect((await setAvailable(s, dan, false)).status).toBe(200);

    const response = await sendOffersTo(s, jobId);

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("no_techs");
  });

  it("given a person of business A, when they set availability, then nothing changes for business B", async () => {
    const a = await shop(1);
    const b = await shop(0);
    const [ann] = a.techs as [Person];

    const read = await call(ann, "GET", `/v1/availability?businessId=${b.businessId}`);
    const change = await call(ann, "PUT", "/v1/availability", {
      businessId: b.businessId,
      available: false,
    });

    expect([read.status, change.status]).toEqual([404, 404]);
    for (const answer of [read, change]) {
      expect(await errorOf(answer)).toMatchObject({ code: "not_found", message: "Not found" });
    }
    const saved = await db.admin`
      select count(*)::int as n from dispatch.availability where business_id = ${b.businessId}`;
    expect(saved[0]?.n).toBe(0);
  });
});

// Spec: agent-os/specs/2026-12-15-0450-event-outbox
describe("offer send writes the event against the real database (B76)", () => {
  /** A new job, not yet sent to anyone. */
  async function newJob(s: Shop) {
    const [type] = await db.admin`
      select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
    const customFields = Object.fromEntries(
      ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
        .filter((field) => field.required)
        .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
    );
    const jobId = randomUUID();
    const created = await post(s.owner.app, s.owner.bearer, "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone: nextPhone(),
      customerName: "Carla",
      address: "1 Main St, Austin",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
    });
    expect(created.status, await created.clone().text()).toBe(201);
    return jobId;
  }

  const send = (s: Shop, jobId: string, techIds?: string[]) =>
    post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/offers`, {
      businessId: s.businessId,
      ...(techIds ? { techIds } : {}),
    });

  const outboxRows = (jobId: string) =>
    db.admin`select business_id, name, payload from platform.outbox where payload->>'jobId' = ${jobId}`;

  it("given an owner sends offers, when the send commits, then one `OffersSent` row for that job and business is in the outbox", async () => {
    const s = await shop(1);
    const jobId = await newJob(s);

    const sent = await send(s, jobId, [(s.techs[0] as Person).userId]);

    expect(sent.status).toBe(201);
    const rows = await outboxRows(jobId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ business_id: s.businessId, name: "OffersSent" });
  });

  it("given an owner sends offers and the event write fails, when the send runs, then no offer is saved (one transaction)", async () => {
    const s = await shop(1);
    const jobId = await newJob(s);
    // Makes this business's event write fail, to prove the send and the event commit together.
    const trigger = `fail_outbox_${s.businessId.replaceAll("-", "")}`;
    await db.admin.unsafe(`
      create function platform.${trigger}() returns trigger language plpgsql as $$
      begin raise exception 'outbox write refused'; end $$;
      create trigger ${trigger} before insert on platform.outbox for each row
        when (new.business_id = '${s.businessId}') execute function platform.${trigger}()`);

    try {
      const sent = await send(s, jobId, [(s.techs[0] as Person).userId]);

      expect(sent.status).toBeGreaterThanOrEqual(500);
      const offers = await db.admin`select 1 from dispatch.job_offers where job_id = ${jobId}`;
      const [job] = await db.admin`select status from jobs.jobs where id = ${jobId}`;
      expect(offers).toHaveLength(0);
      expect(job?.status).toBe("new");
    } finally {
      await db.admin.unsafe(`
        drop trigger ${trigger} on platform.outbox;
        drop function platform.${trigger}()`);
    }
  });

  it("given a send refused (job not open, bad techs, no techs), when it runs, then no outbox row is written", async () => {
    const s = await shop(1);
    const tech = s.techs[0] as Person;
    const closed = await newJob(s);
    const assigned = await assign(s, closed, tech.userId);
    expect(assigned.status).toBe(200);
    const badTechs = await newJob(s);
    // Everyone who could take it is out of the business's reach: only the owner is left.
    const alone = await shop(0);
    const aloneJob = await newJob(alone);
    // B234: the direct assign told the tech (one NotificationSaved row); the send adds none.
    const before = await Promise.all([closed, badTechs, aloneJob].map(outboxRows));

    const answers = [
      await send(s, closed),
      await send(s, badTechs, [randomUUID()]),
      await send(alone, aloneJob),
    ];

    expect(answers.map((a) => a.status)).toEqual([409, 400, 409]);
    expect(before.map((rows) => rows.map((row) => row.name))).toEqual([
      ["NotificationSaved"],
      [],
      [],
    ]);
    const after = await Promise.all([closed, badTechs, aloneJob].map(outboxRows));
    expect(after).toEqual(before);
  });

  it("given an owner of business A, when they send offers for a job of business B, then they get 404 and no outbox row is written", async () => {
    const a = await shop(1);
    const b = await shop(1);
    const jobOfB = await newJob(b);

    const answer = await post(a.owner.app, a.owner.bearer, `/v1/jobs/${jobOfB}/offers`, {
      businessId: a.businessId,
    });

    expect(answer.status).toBe(404);
    expect(await outboxRows(jobOfB)).toHaveLength(0);
  });
});

// B140. Spec: agent-os/specs/2026-12-15-0724-accept-overlap-lock (acceptance "Accept against assign").
const assignNoOverlap = (s: Shop, jobId: string, techId: string) =>
  post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId,
    allowOverlap: false,
  });

// Every job type of the shop takes 60 minutes, so 16:30 and 17:00 overlap.
const hourLong = (s: Shop) =>
  db.admin`update jobs.job_types set duration_minutes = 60 where business_id = ${s.businessId}`;

const startsAt = (jobId: string, iso: string) =>
  db.admin`update jobs.jobs set scheduled_at = ${iso} where id = ${jobId}`;

/**
 * Holds the tech's advisory lock (same key as assign), starts the calls one by one, waits until
 * each one waits on it, then lets go. Throws when a call does not wait. Returns what was seen.
 */
async function inOrderAtTechLock(
  s: Shop,
  techId: string,
  calls: (() => Response | Promise<Response>)[],
) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held: (pid: number) => void = () => undefined;
  let failed: (error: unknown) => void = () => undefined;
  const isHeld = new Promise<number>((resolve, reject) => {
    held = resolve;
    failed = reject;
  });
  const holder = db.admin.begin(async (tx) => {
    const [me] = await tx`select pg_backend_pid() as pid`;
    await tx`select pg_advisory_xact_lock(hashtextextended(${`jobs.tech_time:${s.businessId}:${techId}`}, 0))`;
    held(me?.pid as number);
    await gate;
  });
  holder.catch(failed);
  const started: Promise<Response>[] = [];
  const waiting: number[] = [];
  try {
    const holderPid = await isHeld;
    for (const call of calls) {
      started.push(Promise.resolve(call()));
      await untilWaiting(db.admin, holderPid, started.length);
      waiting.push(await waitingBehind(db.admin, holderPid));
    }
  } finally {
    release();
    await holder;
  }
  return { answers: await Promise.all(started), waiting };
}

describe("accept against assign at the tech's lock against the real database (B140)", () => {
  /** Mike is offered X (16:30) and Y (17:00, new) is waiting for an assign. */
  async function mikeOfferedX() {
    const s = await shop(1);
    await hourLong(s);
    const [mike] = s.techs as [Person];
    const x = await offeredJob(s, [mike]);
    const y = await newJob(s);
    await startsAt(x, "2031-02-03T21:30:00Z");
    await startsAt(y, "2031-02-03T22:00:00Z");
    return { s, mike, x, y };
  }

  it("given Mike is offered job X at 16:30 for 60 min and the owner assigns him job Y at 17:00 without allowOverlap, when Mike's accept and the assign are held at Mike's lock with the accept first, then accept gets 200, assign gets 409 tech_busy with X in details (path busyJobIds), Y stays unassigned and no 500", async () => {
    const { s, mike, x, y } = await mikeOfferedX();

    const { answers } = await inOrderAtTechLock(s, mike.userId, [
      () => accept(s, mike, x),
      () => assignNoOverlap(s, y, mike.userId),
    ]);
    const [mikeAccept, ownerAssign] = answers as [Response, Response];

    await expectNoCrash(answers);
    expect(mikeAccept.status).toBe(200);
    expect(ownerAssign.status).toBe(409);
    const error = ((await ownerAssign.json()) as ApiError).error;
    expect(error.code).toBe("tech_busy");
    expect(error.details).toContainEqual({ path: "busyJobIds", message: x });
    const [job] = await db.admin`select status, tech_id from jobs.jobs where id = ${y}`;
    expect(job).toEqual({ status: "new", tech_id: null });
  });

  it("given the same two calls held at Mike's lock, when the gate is let go, then both were seen waiting on the lock (accept takes Mike's lock)", async () => {
    const { s, mike, x, y } = await mikeOfferedX();

    const { answers, waiting } = await inOrderAtTechLock(s, mike.userId, [
      () => accept(s, mike, x),
      () => assignNoOverlap(s, y, mike.userId),
    ]);

    await expectNoCrash(answers);
    expect(waiting).toEqual([1, 2]);
  });

  it("given Mike is offered X and the owner assigns him overlapping Y, when both run at the same time in 20 rounds, then every answer is 200 or 409 tech_busy, and no 500", async () => {
    const s = await shop(1);
    await hourLong(s);
    const [mike] = s.techs as [Person];
    const rounds: Response[][] = [];

    for (let round = 0; round < 20; round++) {
      const x = await offeredJob(s, [mike]);
      const y = await newJob(s);
      const day = String(round + 1).padStart(2, "0");
      await startsAt(x, `2031-03-${day}T21:30:00Z`);
      await startsAt(y, `2031-03-${day}T22:00:00Z`);
      rounds.push(await Promise.all([accept(s, mike, x), assignNoOverlap(s, y, mike.userId)]));
    }

    for (const answers of rounds) {
      await expectNoCrash(answers);
      for (const answer of answers) {
        if (answer.status !== 200) {
          expect(answer.status).toBe(409);
          expect(await codeOf(answer)).toBe("tech_busy");
        }
      }
    }
  }, 60_000);

  it("given the owner assigns Mike two overlapping jobs from two connections at once (allowOverlap false), when both are held at Mike's lock, then one gets 200 and the other 409 tech_busy, and no 500", async () => {
    const s = await shop(1);
    await hourLong(s);
    const [mike] = s.techs as [Person];
    const first = await newJob(s);
    const second = await newJob(s);
    await startsAt(first, "2031-02-03T21:30:00Z");
    await startsAt(second, "2031-02-03T22:00:00Z");
    const otherOwner: Shop = { ...s, owner: { ...s.owner, app: db.app({ db: db.openDb(2) }) } };

    const { answers } = await inOrderAtTechLock(s, mike.userId, [
      () => assignNoOverlap(s, first, mike.userId),
      () => assignNoOverlap(otherOwner, second, mike.userId),
    ]);

    await expectNoCrash(answers);
    expect(statusesOf(answers)).toEqual([200, 409]);
    const loser = answers.find((a) => a.status === 409) as Response;
    expect(await codeOf(loser)).toBe("tech_busy");
  });
});

// B72 job taken. Spec: agent-os/specs/2026-12-15-1600-more-notifications (acceptance "API").
describe("job taken push against the real database (B72)", () => {
  /** An app for the tech with its own pool, push sender and error log. */
  function techApp(push: PushSender) {
    const errors: { message: string; fields: LogFields | undefined }[] = [];
    const quiet = createLogger("fatal");
    const spy: Logger = {
      ...quiet,
      error: (message, fields) => errors.push({ message, fields }),
      child: () => spy,
    };
    return { app: db.app({ db: db.openDb(2), push, logger: spy }), errors };
  }

  const takenNoticeIds = async (jobId: string) =>
    (
      await db.admin<{ id: string }[]>`
        select id from messaging.notifications where job_id = ${jobId} and category = 'job_taken'`
    ).map((row) => row.id);

  it("given a tech who accepts an offer, when the route answers 200, then the owner got one push with the job id and category `job_taken`, and the answer is the same as before", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await offeredJob(s, [ann]);
    const push = createFakePushSender();
    const { app } = techApp(push);

    const answer = await post(app, ann.bearer, `/v1/jobs/${jobId}/accept`, {
      businessId: s.businessId,
    });

    expect(answer.status, await answer.clone().text()).toBe(200);
    const body = (await answer.json()) as {
      job: { id: string; status: string };
      customer: unknown;
    };
    expect(Object.keys(body).sort()).toEqual(["customer", "job"]);
    expect(body.job).toMatchObject({ id: jobId, status: "accepted" });
    const taken = push.sent.filter((m) => m.jobId === jobId && m.category === "job_taken");
    expect(taken).toEqual([
      expect.objectContaining({ userId: s.owner.userId, jobId, category: "job_taken" }),
    ]);
  }, 60_000);

  it("given the push adapter fails, when a tech accepts, then the accept still answers 200 and the failure is logged", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await offeredJob(s, [ann]);
    const failing: PushSender = {
      send: async () => {
        throw new Error("push down");
      },
    };
    const { app, errors } = techApp(failing);

    const answer = await post(app, ann.bearer, `/v1/jobs/${jobId}/accept`, {
      businessId: s.businessId,
    });

    expect(answer.status, await answer.clone().text()).toBe(200);
    const noticeIds = await takenNoticeIds(jobId);
    expect(noticeIds).toHaveLength(1);
    const logged = errors.filter(
      (e) => e.message === "push failed" && noticeIds.includes(String(e.fields?.notificationId)),
    );
    expect(logged).toHaveLength(1);
  }, 60_000);
});

// B297 resend to picked techs. Spec: agent-os/specs/2026-12-20-2033-resend-pick-techs
// (acceptance "API" and "Permissions"). The SQL rules are in supabase/tests/resend_picked_offers.sql.
describe("resend to picked techs against the real database (B297)", () => {
  /** A job with the fake maps provider's Brooklyn place, sent to the given techs 12 minutes ago. */
  async function offeredTwelveMinutesAgo(s: Shop, offeredTo: Person[]) {
    const [type] = await db.admin<{ id: string; name: string }[]>`
      select id, name from jobs.job_types
       where business_id = ${s.businessId} and fields = '[]'::jsonb order by sort limit 1`;
    const jobId = randomUUID();
    const created = await post(s.owner.app, s.owner.bearer, "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone: nextPhone(),
      customerName: "Carla",
      address: "412 7th Ave, Brooklyn, NY 11215",
      placeId: "fake-412-7th-ave",
      jobTypeId: type?.id,
      customFields: {},
      allowOpenJob: true,
    });
    expect(created.status, await created.clone().text()).toBe(201);
    const sent = await post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/offers`, {
      businessId: s.businessId,
      techIds: offeredTo.map((tech) => tech.userId),
    });
    expect(sent.status, await sent.clone().text()).toBe(201);
    await db.admin`
      update dispatch.job_offers set sent_at = sent_at - interval '12 minutes' where job_id = ${jobId}`;
    await db.admin`
      update messaging.notifications set created_at = created_at - interval '12 minutes'
       where job_id = ${jobId} and category = 'job_offer'`;
    return { jobId, jobTypeName: type?.name as string };
  }

  const sentAtOf = async (jobId: string, techId: string) =>
    (
      await db.admin<{ sent_at: Date }[]>`
        select sent_at from dispatch.job_offers where job_id = ${jobId} and tech_id = ${techId}`
    )[0]?.sent_at.toISOString();

  /** The owner with an app of its own that pushes to the given fake. */
  const ownerWithPush = (s: Shop, push: PushSender): Person => ({
    ...s.owner,
    app: db.app({ db: db.openDb(2), push }),
  });

  const offerPushes = (push: ReturnType<typeof createFakePushSender>, jobId: string) =>
    push.sent.filter((m) => m.jobId === jobId && m.category === "job_offer");

  it("Given Dani holds an open offer, when the owner posts `techIds` [Dani], then 201 answers Dani's offer `open` with a newer `sentAt`, and Dani gets one more push with the job type and area", async () => {
    const s = await shop(1);
    const [dani] = s.techs as [Person];
    const { jobId, jobTypeName } = await offeredTwelveMinutesAgo(s, [dani]);
    const oldSentAt = (await sentAtOf(jobId, dani.userId)) as string;
    const push = createFakePushSender();
    const owner = ownerWithPush(s, push);

    const resent = await post(owner.app, owner.bearer, `/v1/jobs/${jobId}/offers`, {
      businessId: s.businessId,
      techIds: [dani.userId],
    });

    expect(resent.status, await resent.clone().text()).toBe(201);
    const body = (await resent.json()) as {
      offers: { techId: string; sentAt: string; state: string }[];
    };
    const daniOffer = body.offers.find((offer) => offer.techId === dani.userId);
    expect(daniOffer?.state).toBe("open");
    expect(Date.parse(daniOffer?.sentAt ?? "")).toBeGreaterThan(Date.parse(oldSentAt));
    const pushes = offerPushes(push, jobId);
    expect(pushes).toHaveLength(1);
    expect(pushes[0]?.userId).toBe(dani.userId);
    expect(pushes[0]?.text?.body).toContain(jobTypeName);
    expect(pushes[0]?.text?.body).toContain("Brooklyn");
  }, 60_000);

  it("Given Dani holds an open offer and Mike too, when the owner posts `techIds` [Dani], then only Dani gets a push", async () => {
    const s = await shop(2);
    const [dani, mike] = s.techs as [Person, Person];
    const { jobId } = await offeredTwelveMinutesAgo(s, [dani, mike]);
    const push = createFakePushSender();
    const owner = ownerWithPush(s, push);

    const resent = await post(owner.app, owner.bearer, `/v1/jobs/${jobId}/offers`, {
      businessId: s.businessId,
      techIds: [dani.userId],
    });

    expect(resent.status, await resent.clone().text()).toBe(201);
    expect(offerPushes(push, jobId).map((m) => m.userId)).toEqual([dani.userId]);
  }, 60_000);

  it("Given a member without `job.assign`, when they post `sendOffers` with `techIds`, then 403 and no `sent_at` changes (existing check, covered for the list case)", async () => {
    const s = await shop(2);
    const [dani, mike] = s.techs as [Person, Person];
    const { jobId } = await offeredTwelveMinutesAgo(s, [dani, mike]);
    const before = [await sentAtOf(jobId, dani.userId), await sentAtOf(jobId, mike.userId)];

    const answer = await post(mike.app, mike.bearer, `/v1/jobs/${jobId}/offers`, {
      businessId: s.businessId,
      techIds: [dani.userId],
    });

    expect(answer.status).toBe(403);
    expect([await sentAtOf(jobId, dani.userId), await sentAtOf(jobId, mike.userId)]).toEqual(
      before,
    );
  }, 60_000);
});

// B309 resend push cooldown. Spec: agent-os/specs/2026-12-20-2230-resend-push-cooldown
// (acceptance "API"). The SQL rules are in supabase/tests/resend_push_cooldown.sql.
describe("resend push cooldown against the real database (B309)", () => {
  /** A job sent to Dani, with Dani's offer and its notification moved `age` back. */
  async function offeredAgo(s: Shop, dani: Person, age: string) {
    const [type] = await db.admin<{ id: string }[]>`
      select id from jobs.job_types
       where business_id = ${s.businessId} and fields = '[]'::jsonb order by sort limit 1`;
    const jobId = randomUUID();
    const created = await post(s.owner.app, s.owner.bearer, "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone: nextPhone(),
      customerName: "Carla",
      address: "412 7th Ave, Brooklyn, NY 11215",
      placeId: "fake-412-7th-ave",
      jobTypeId: type?.id,
      customFields: {},
      allowOpenJob: true,
    });
    expect(created.status, await created.clone().text()).toBe(201);
    const sent = await post(s.owner.app, s.owner.bearer, `/v1/jobs/${jobId}/offers`, {
      businessId: s.businessId,
      techIds: [dani.userId],
    });
    expect(sent.status, await sent.clone().text()).toBe(201);
    await db.admin`
      update dispatch.job_offers set sent_at = sent_at - ${age}::interval where job_id = ${jobId}`;
    await db.admin`
      update messaging.notifications set created_at = created_at - ${age}::interval
       where job_id = ${jobId} and category = 'job_offer'`;
    return jobId;
  }

  const sentAtOf = async (jobId: string, techId: string) =>
    (
      await db.admin<{ sent_at: Date }[]>`
        select sent_at from dispatch.job_offers where job_id = ${jobId} and tech_id = ${techId}`
    )[0]?.sent_at.toISOString();

  const ownerWithPush = (s: Shop, push: PushSender): Person => ({
    ...s.owner,
    app: db.app({ db: db.openDb(2), push }),
  });

  const offerPushes = (push: ReturnType<typeof createFakePushSender>, jobId: string) =>
    push.sent.filter((m) => m.jobId === jobId && m.category === "job_offer");

  it("Given Dani holds an open offer sent 30 seconds ago, when the owner posts `techIds` [Dani], then 201 answers Dani's offer `open` with the same `sentAt`, and Dani gets no new push", async () => {
    const s = await shop(1);
    const [dani] = s.techs as [Person];
    const jobId = await offeredAgo(s, dani, "30 seconds");
    const oldSentAt = (await sentAtOf(jobId, dani.userId)) as string;
    const push = createFakePushSender();
    const owner = ownerWithPush(s, push);

    const resent = await post(owner.app, owner.bearer, `/v1/jobs/${jobId}/offers`, {
      businessId: s.businessId,
      techIds: [dani.userId],
    });

    expect(resent.status, await resent.clone().text()).toBe(201);
    const body = (await resent.json()) as {
      offers: { techId: string; sentAt: string; state: string }[];
    };
    const daniOffer = body.offers.find((offer) => offer.techId === dani.userId);
    expect(daniOffer?.state).toBe("open");
    expect(Date.parse(daniOffer?.sentAt ?? "")).toBe(Date.parse(oldSentAt));
    expect(offerPushes(push, jobId)).toHaveLength(0);
  }, 60_000);

  it("Given Dani holds an open offer sent 12 minutes ago, when the owner posts `techIds` [Dani] twice in a row, then both answer 201 and Dani gets exactly one more push", async () => {
    const s = await shop(1);
    const [dani] = s.techs as [Person];
    const jobId = await offeredAgo(s, dani, "12 minutes");
    const push = createFakePushSender();
    const owner = ownerWithPush(s, push);
    const resend = () =>
      post(owner.app, owner.bearer, `/v1/jobs/${jobId}/offers`, {
        businessId: s.businessId,
        techIds: [dani.userId],
      });

    const first = await resend();
    const second = await resend();

    expect(first.status, await first.clone().text()).toBe(201);
    expect(second.status, await second.clone().text()).toBe(201);
    expect(offerPushes(push, jobId).map((m) => m.userId)).toEqual([dani.userId]);
  }, 60_000);
});

// Spec: agent-os/specs/2026-12-22-2109-today-live-more (acceptance "Locks").
// Every write that changes the owner's Today bumps the one signal row of the business (B122). The
// calls below are held at that row, then let go in a known order: a circle would answer 500.

/** A job the tech has, not started. */
async function acceptedJob(s: Shop, tech: Person) {
  const jobId = await newJob(s);
  expect((await assign(s, jobId, tech.userId)).status).toBe(200);
  return jobId;
}

const pass = (s: Shop, tech: Person, jobId: string) =>
  call(tech, "POST", `/v1/jobs/${jobId}/decline`, { businessId: s.businessId });
const setOff = (s: Shop, tech: Person, jobId: string) =>
  call(tech, "POST", `/v1/jobs/${jobId}/status`, {
    businessId: s.businessId,
    status: "on_the_way",
  });
const turnOff = (s: Shop, tech: Person) =>
  call(s.owner, "POST", "/v1/members/disable", { businessId: s.businessId, userId: tech.userId });
/** Erase refuses a customer with an open job. */
async function canceledJob(s: Shop, phone: string) {
  const jobId = await newJob(s, phone);
  const canceled = await call(s.owner, "POST", `/v1/jobs/${jobId}/cancel`, {
    businessId: s.businessId,
    reason: "other",
  });
  expect(canceled.status, await canceled.clone().text()).toBe(200);
  return jobId;
}
const moveToDenver = (s: Shop) =>
  call(s.owner, "PATCH", `/v1/businesses/${s.businessId}`, { timeZone: "America/Denver" });

type Call = () => Response | Promise<Response>;

/** Both calls held at the business's signal row, `first` in front; answers in the order given. */
async function heldAtSignal(s: Shop, calls: [Call, Call], first: 0 | 1) {
  const lined = first === 0 ? calls : [calls[1], calls[0]];
  const answers = await inOrderAtRow(
    db.admin,
    (tx) => tx`select 1 from jobs.board_changes where business_id = ${s.businessId} for update`,
    lined,
  );
  await expectNoCrash(answers);
  return (first === 0 ? answers : answers.reverse()).map((answer) => answer.status);
}

const orders = [
  ["the first call in front", 0],
  ["the second call in front", 1],
] as const;

describe("two writes that signal the owner's Today, against the real database", () => {
  it.each(orders)(
    "Given a tech with two accepted jobs, when the owner turns them off while they set off on the second, in either order, then neither call is a 500 (%s)",
    async (_, first) => {
      const s = await shop(1);
      const [ann] = s.techs as [Person];
      // Turn off gives the jobs back by id: it has the first one when it wants the second.
      const jobs = [await acceptedJob(s, ann), await acceptedJob(s, ann)].sort();
      const second = jobs[1] as string;

      const [off, started] = await heldAtSignal(
        s,
        [() => turnOff(s, ann), () => setOff(s, ann, second)],
        first,
      );

      expect(off).toBe(200);
      const [job] = await db.admin`select status, tech_id from jobs.jobs where id = ${second}`;
      expect(job).toEqual(
        started === 200
          ? { status: "on_the_way", tech_id: ann.userId }
          : { status: "new", tech_id: null },
      );
    },
  );

  it.each(orders)(
    "Given a job offered to two techs, one with an accepted job, when the other accepts while the owner turns that one off, in either order, then neither call is a 500 (%s)",
    async (_, first) => {
      const s = await shop(2);
      const [ann, dan] = s.techs as [Person, Person];
      await acceptedJob(s, dan);
      const jobId = await offeredJob(s, [ann, dan]);

      const statuses = await heldAtSignal(
        s,
        [() => accept(s, ann, jobId), () => turnOff(s, dan)],
        first,
      );

      expect(statuses).toEqual([200, 200]);
      const open = await db.admin`
        select 1 from dispatch.job_offers where job_id = ${jobId} and answer is null`;
      expect(open).toHaveLength(0);
    },
  );

  it.each(orders)(
    "Given a job offered to a tech, when they pass while the owner turns them off, in either order, then neither call is a 500 (%s)",
    async (_, first) => {
      const s = await shop(1);
      const [ann] = s.techs as [Person];
      const jobId = await offeredJob(s, [ann]);

      const [, off] = await heldAtSignal(
        s,
        [() => pass(s, ann, jobId), () => turnOff(s, ann)],
        first,
      );

      expect(off).toBe(200);
      const [offer] = await db.admin`
        select answer from dispatch.job_offers where job_id = ${jobId}`;
      expect(["declined", "taken"]).toContain(offer?.answer);
    },
  );

  it.each(orders)(
    "Given a job offered to two techs, when one accepts while the owner changes the time zone, in either order, then neither call is a 500 (%s)",
    async (_, first) => {
      const s = await shop(2);
      const [ann, dan] = s.techs as [Person, Person];
      const jobId = await offeredJob(s, [ann, dan]);

      const statuses = await heldAtSignal(
        s,
        [() => accept(s, ann, jobId), () => moveToDenver(s)],
        first,
      );

      expect(statuses).toEqual([200, 200]);
    },
  );

  // Turn off and erase signal more than once: the second one must not touch the business row, which
  // the time zone change holds.
  it.each(orders)(
    "Given a tech with an open offer, when the owner turns them off while the time zone changes, in either order, then neither call is a 500 (%s)",
    async (_, first) => {
      const s = await shop(1);
      const [ann] = s.techs as [Person];
      await offeredJob(s, [ann]);

      const statuses = await heldAtSignal(s, [() => turnOff(s, ann), () => moveToDenver(s)], first);

      expect(statuses).toEqual([200, 200]);
    },
  );

  it.each(orders)(
    "Given a customer with two jobs, when the owner erases them while the time zone changes, in either order, then neither call is a 500 (%s)",
    async (_, first) => {
      const s = await shop(0);
      const phone = nextPhone();
      const jobId = await canceledJob(s, phone);
      await canceledJob(s, phone);
      const [job] = await db.admin`select customer_id from jobs.jobs where id = ${jobId}`;
      const erase = () =>
        call(s.owner, "POST", `/v1/customers/${job?.customer_id}/erase`, {
          businessId: s.businessId,
        });

      const statuses = await heldAtSignal(s, [erase, () => moveToDenver(s)], first);

      expect(statuses).toEqual([200, 200]);
    },
  );

  it("Given a signal from another write with the very same time, when a job changes, then the business still signals", async () => {
    const s = await shop(0);
    const jobId = await newJob(s);
    const signal = () => db.admin`
      select xmin::text as written_by from jobs.board_changes where business_id = ${s.businessId}`;

    const before = await db.admin.begin(async (tx) => {
      const [clock] = await tx`select now()::text as now`;
      // Another connection saves this transaction's own time first.
      await db.admin`
        update jobs.board_changes set changed_at = ${clock?.now}::timestamptz
         where business_id = ${s.businessId}`;
      const written = await signal();
      await tx`update jobs.jobs set deleted_at = now() where id = ${jobId}`;
      return written;
    });

    expect(await signal()).not.toEqual(before);
  });

  it("Given the signal row is held past the lock limit, when a tech passes, then the answer is 503 `database_busy` and the offer is still open", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await offeredJob(s, [ann]);

    const answer = await db.admin.begin(async (tx) => {
      await tx`select 1 from jobs.board_changes where business_id = ${s.businessId} for update`;
      return pass(s, ann, jobId);
    });

    expect(answer.status).toBe(503);
    expect(((await answer.json()) as ApiError).error.code).toBe("database_busy");
    const [offer] = await db.admin`select answer from dispatch.job_offers where job_id = ${jobId}`;
    expect(offer).toEqual({ answer: null });
  });
});

describe("the migration that adds the signals", () => {
  it("Given a business from before this change with no signal row, when the migration runs, then it has one", async () => {
    const old = await startTestDb({ stopBefore: "20261223080000" });
    try {
      const id = randomUUID();
      await old.admin`
        insert into identity.businesses (id, name, time_zone) values (${id}, 'Key Pro', 'America/Chicago')`;
      const rows = () => old.admin`select business_id from jobs.board_changes`;
      expect(await rows()).toEqual([]);

      await old.migrateRest();

      expect(await rows()).toEqual([{ business_id: id }]);
    } finally {
      await old.stop();
    }
  });
});

// B501 only free techs. Spec: agent-os/specs/2026-12-23-1120-offers-free-techs-only
// (acceptance lines marked (a)). The SQL rules are in supabase/tests/offers_free_techs_only.sql.
describe("send offers to free techs only against the real database (B501)", () => {
  const sendOnly = (
    s: Shop,
    jobId: string,
    body: { techIds?: string[]; only?: string },
    caller: Person = s.owner,
  ) => call(caller, "POST", `/v1/jobs/${jobId}/offers`, { businessId: s.businessId, ...body });

  /** Gives the tech a job that runs now, so they are busy for another job made now. */
  async function makeBusy(s: Shop, tech: Person) {
    const assigned = await assign(s, await newJob(s), tech.userId);
    expect(assigned.status).toBe(200);
  }

  /** What a send could leave behind for a job. */
  async function savedFor(jobId: string) {
    const [job] = await db.admin`select status from jobs.jobs where id = ${jobId}`;
    const offers = await db.admin`select 1 from dispatch.job_offers where job_id = ${jobId}`;
    const events = await db.admin`
      select 1 from platform.outbox where payload->>'jobId' = ${jobId} and name = 'OffersSent'`;
    return { status: job?.status, offers: offers.length, events: events.length };
  }

  it("Given `only` skips everyone, then the answer is 409 `no_techs`, no offer or event is saved and a new job stays new", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    await makeBusy(s, ann);
    await makeBusy(s, dan);
    const jobId = await newJob(s);

    const answer = await sendOnly(s, jobId, { only: "free" });

    expect(answer.status, await answer.clone().text()).toBe(409);
    expect((await errorOf(answer)).code).toBe("no_techs");
    expect(await savedFor(jobId)).toEqual({ status: "new", offers: 0, events: 0 });
  }, 60_000);

  it("Given a send with `only`, then the API answers 201 with `askedTechIds` and `skipped`, and the asked techs get the push", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    await makeBusy(s, dan);
    const jobId = await newJob(s);
    const push = createFakePushSender();
    const owner: Person = { ...s.owner, app: db.app({ db: db.openDb(2), push }) };

    const answer = await sendOnly(s, jobId, { only: "free" }, owner);

    expect(answer.status, await answer.clone().text()).toBe(201);
    expect(await answer.json()).toMatchObject({
      askedTechIds: [ann.userId],
      skipped: [{ techId: dan.userId, reason: "busy" }],
    });
    const pushed = push.sent.filter((m) => m.jobId === jobId && m.category === "job_offer");
    expect(pushed.map((m) => m.userId)).toEqual([ann.userId]);
  }, 60_000);

  it("Given an unknown `only`, then the answer is 400 `validation_failed`", async () => {
    const s = await shop(1);
    const jobId = await newJob(s);

    const answer = await sendOnly(s, jobId, { only: "nearby" });

    expect(answer.status).toBe(400);
    expect((await errorOf(answer)).code).toBe("validation_failed");
    expect(await savedFor(jobId)).toEqual({ status: "new", offers: 0, events: 0 });
  }, 60_000);

  it("Given no `only` and a listed tech who takes no offers, then the whole send is refused with 400 at `techIds.<n>`, as before", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await newJob(s);
    expect((await setAvailable(s, dan, false)).status).toBe(200);

    const answer = await sendOnly(s, jobId, { techIds: [ann.userId, dan.userId] });

    expect(answer.status).toBe(400);
    expect((await errorOf(answer)).details).toEqual([
      { path: "techIds.1", message: "Not available for offers" },
    ]);
    expect(await savedFor(jobId)).toEqual({ status: "new", offers: 0, events: 0 });
  }, 60_000);

  it("Given a caller without `job.assign`, then the send is refused with `only` too", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await newJob(s);

    const answer = await sendOnly(s, jobId, { techIds: [dan.userId], only: "free" }, ann);

    expect(answer.status).toBe(403);
    expect(await savedFor(jobId)).toEqual({ status: "new", offers: 0, events: 0 });
  }, 60_000);

  it("Given an owner of business A, when they send a job of business B with `only`, then they get 404", async () => {
    const a = await shop(1);
    const b = await shop(1);
    const jobOfB = await newJob(b);

    const answer = await sendOnly(a, jobOfB, { only: "taking_offers" });

    expect(answer.status).toBe(404);
    expect(await savedFor(jobOfB)).toEqual({ status: "new", offers: 0, events: 0 });
  }, 60_000);
});

// Spec: agent-os/specs/2026-12-26-0520-offers-once (B698).
describe("send offers once per key against the real database (B698)", () => {
  /** An owner whose pushes go to a fake, a tech, and a job sent to them with `key`. */
  async function sentWithKey() {
    const s = await shop(2);
    const [dani, mike] = s.techs as [Person, Person];
    const push = createFakePushSender();
    const pool = db.openDb(3);
    pools.push(pool);
    const app = db.app({ db: pool, push });
    const jobId = await newJob(s);
    const key = randomUUID();
    const send = (withKey: string | null, body: object = { techIds: [dani.userId] }) =>
      app.request(`/v1/jobs/${jobId}/offers`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${s.owner.bearer}`,
          ...(withKey === null ? {} : { "idempotency-key": withKey }),
        },
        body: JSON.stringify({ businessId: s.businessId, ...body }),
      });
    /** Past the pause of B309. */
    const age = async () => {
      await db.admin`
        update dispatch.job_offers set sent_at = sent_at - interval '12 minutes' where job_id = ${jobId}`;
      await db.admin`
        update messaging.notifications set created_at = created_at - interval '12 minutes'
         where job_id = ${jobId} and category = 'job_offer'`;
    };
    const pushes = () =>
      push.sent.filter((m) => m.jobId === jobId && m.category === "job_offer").map((m) => m.userId);
    const events = async () =>
      (
        await db.admin`
          select 1 from platform.outbox where payload->>'jobId' = ${jobId} and name = 'OffersSent'`
      ).length;
    return { s, dani, mike, jobId, key, send, age, pushes, events };
  }
  const bodyOf = async (response: Response) => {
    expect(response.status, await response.clone().text()).toBe(201);
    return (await response.json()) as {
      job: { status: string; techId: string | null };
      offers: { techId: string; sentAt: string; state: string }[];
      askedTechIds: string[];
      skipped: { techId: string; reason: string }[];
    };
  };

  it("Given a send whose offer is now 12 minutes old, when it is sent again with the same key, then 201 with the job and offers as they are now, no new `sentAt`, no event and no push", async () => {
    const { dani, key, send, age, pushes, events } = await sentWithKey();
    const first = await bodyOf(await send(key));
    await age();

    const again = await bodyOf(await send(key));

    expect(again).toMatchObject({
      job: { status: "offered" },
      offers: [{ techId: dani.userId, state: "open" }],
      askedTechIds: [dani.userId],
      skipped: [],
    });
    const moved =
      Date.parse(first.offers[0]?.sentAt ?? "") - Date.parse(again.offers[0]?.sentAt ?? "");
    expect(moved).toBe(12 * 60_000);
    expect(pushes()).toEqual([dani.userId]);
    expect(await events()).toBe(1);
  }, 60_000);

  it("Given an open offer 12 minutes old, when two sends with one key arrive at once, then both answer 201 and the tech gets one push", async () => {
    const { dani, jobId, send, age, pushes, events } = await sentWithKey();
    await bodyOf(await send(randomUUID()));
    await age();
    const key = randomUUID();

    // The first holds the key and waits at the job's row, so the second is sent while it runs.
    const answers = await inOrderAtJobRow(jobId, [() => send(key), () => send(key)]);
    for (const answer of answers) {
      expect((await bodyOf(answer)).askedTechIds).toEqual([dani.userId]);
    }

    expect(pushes()).toEqual([dani.userId, dani.userId]);
    expect(await events()).toBe(2);
  }, 60_000);

  it.each([
    ["a new key", () => randomUUID()],
    ["none", () => null],
  ])(
    "Given an open offer 12 minutes old, when it is sent with %s, then the tech gets one more push",
    async (_name, nextKey) => {
      const { dani, key, send, age, pushes } = await sentWithKey();
      await bodyOf(await send(key));
      await age();

      await bodyOf(await send(nextKey()));

      expect(pushes()).toEqual([dani.userId, dani.userId]);
    },
    60_000,
  );

  it("Given a send that was refused, when the same key is sent again once it can work, then it is sent", async () => {
    const { s, dani, key, send, pushes } = await sentWithKey();
    const setAvailable = (available: boolean) =>
      call(dani, "PUT", "/v1/availability", { businessId: s.businessId, available });
    expect((await setAvailable(false)).status).toBe(200);
    const refused = await send(key);
    expect((await setAvailable(true)).status).toBe(200);

    const again = await send(key);

    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ error: { details: [{ path: "techIds.0" }] } });
    expect((await bodyOf(again)).askedTechIds).toEqual([dani.userId]);
    expect(pushes()).toEqual([dani.userId]);
  }, 60_000);

  it("Given a used key, when it comes with other techs, then 409 `idempotency_key_reused`; a key that is no UUID is 400", async () => {
    const { mike, key, send, pushes } = await sentWithKey();
    await bodyOf(await send(key));

    const other = await send(key, { techIds: [mike.userId] });
    const bad = await send("again");

    expect([other.status, await codeOf(other)]).toEqual([409, "idempotency_key_reused"]);
    expect([bad.status, await codeOf(bad)]).toEqual([400, "idempotency_key_required"]);
    expect(pushes()).not.toContain(mike.userId);
  }, 60_000);

  it("Given a repeat after the job was taken, then 201 with the job as it is now and nothing is written", async () => {
    const { s, dani, jobId, key, send, pushes, events } = await sentWithKey();
    await bodyOf(await send(key));
    expect((await accept(s, dani, jobId)).status).toBe(200);

    const again = await bodyOf(await send(key));

    expect(again).toMatchObject({
      job: { status: "accepted", techId: dani.userId },
      offers: [{ techId: dani.userId, state: "accepted" }],
      askedTechIds: [],
    });
    expect(pushes()).toEqual([dani.userId]);
    expect(await events()).toBe(1);
  }, 60_000);

  it("Given `job.assign` was taken away, when the send is repeated, then 403; a caller of another business gets 404", async () => {
    const { s, jobId, key, send } = await sentWithKey();
    await bodyOf(await send(key));
    const other = await shop(0);
    await db.admin`
      update identity.role_permissions set deleted_at = now()
       where business_id = ${s.businessId} and permission_key = 'job.assign'`;

    const again = await send(key);
    const stranger = await other.owner.app.request(`/v1/jobs/${jobId}/offers`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${other.owner.bearer}`,
        "idempotency-key": key,
      },
      body: JSON.stringify({ businessId: other.businessId }),
    });

    expect([again.status, await codeOf(again)]).toEqual([403, "permission_denied"]);
    expect([stranger.status, await codeOf(stranger)]).toEqual([404, "not_found"]);
  }, 60_000);

  it("Given a job of another business, when an owner sends it with a key under their own business, then 404 and nothing is written or kept", async () => {
    const { jobId, send, pushes, events } = await sentWithKey();
    await bodyOf(await send(randomUUID()));
    const other = await shop(1);
    const key = randomUUID();

    const answer = await other.owner.app.request(`/v1/jobs/${jobId}/offers`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${other.owner.bearer}`,
        "idempotency-key": key,
      },
      body: JSON.stringify({ businessId: other.businessId }),
    });

    expect([answer.status, await codeOf(answer)]).toEqual([404, "not_found"]);
    expect(await db.admin`select 1 from platform.idempotency_keys where key = ${key}`).toHaveLength(
      0,
    );
    expect(await events()).toBe(1);
    expect(pushes()).toHaveLength(1);
  }, 60_000);

  it("Given a job of another business, when `send_offers_again` is asked for it, then `not_found` and nothing of the job", async () => {
    const { jobId } = await sentWithKey();
    const other = await shop(0);
    const pool = db.openDb(1);
    pools.push(pool);

    const rows = await pool.asCaller(other.owner.userId, (query) =>
      query<{ answer: unknown }>(
        "select dispatch.send_offers_again($1, $2, null, '{}', '[]') as answer",
        [other.businessId, jobId],
      ),
    );

    expect(rows[0]?.answer).toEqual({ outcome: "not_found" });
  }, 60_000);

  it("Given a send that skipped a tech who takes no offers, when the caller lost `job.view_all` and repeats it, then that tech is not named", async () => {
    const { s, dani, mike, key, send } = await sentWithKey();
    const off = { businessId: s.businessId, available: false };
    expect((await call(mike, "PUT", "/v1/availability", off)).status).toBe(200);
    const first = await bodyOf(await send(key, { only: "free" }));
    const same = await bodyOf(await send(key, { only: "free" }));
    await db.admin`
      update identity.role_permissions set deleted_at = now()
       where business_id = ${s.businessId} and permission_key = 'job.view_all'`;

    const again = await bodyOf(await send(key, { only: "free" }));

    expect(first.skipped).toEqual([{ techId: mike.userId, reason: "unavailable" }]);
    expect(same.skipped).toEqual(first.skipped);
    expect(again).toMatchObject({ askedTechIds: [dani.userId], skipped: [] });
  }, 60_000);
});
