// Spec: agent-os/specs/2026-12-14-2130-two-connection-accept (acceptance "Two accepts", "Assign against accept").
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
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
  return { userId, bearer, app: db.app({ db: db.openDb(2) }) };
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

// Below the API's lock_timeout (3 s), so a stuck gate fails here and not as an API error.
const GATE_WAIT_MS = 1_000;

/**
 * How many backends wait on the holder: blocked by it, or queued behind a backend that is.
 * Postgres queues the second row waiter behind the first (tuple lock), not behind the holder.
 */
async function waitingBehind(holderPid: number) {
  const rows = await db.admin`
    with recursive behind as (
      select a.pid from pg_stat_activity a where ${holderPid}::int = any (pg_blocking_pids(a.pid))
      union
      select a.pid from pg_stat_activity a join behind b on b.pid = any (pg_blocking_pids(a.pid))
    )
    select count(*)::int as waiting from behind`;
  return (rows[0]?.waiting ?? 0) as number;
}

async function untilWaiting(holderPid: number, want: number) {
  const deadline = Date.now() + GATE_WAIT_MS;
  let seen = await waitingBehind(holderPid);
  while (seen !== want && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    seen = await waitingBehind(holderPid);
  }
  if (seen !== want) {
    throw new Error(
      `gate: wanted ${want} calls waiting on the job row behind pid ${holderPid}, saw ${seen} after ${GATE_WAIT_MS} ms`,
    );
  }
}

/**
 * Holds the job row, starts the calls one by one and waits until each one waits on the row, then
 * lets go. Postgres hands the row out in queue order, so the first call surely gets it first.
 */
async function inOrderAtJobRow(jobId: string, calls: (() => Response | Promise<Response>)[]) {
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
    await tx`select 1 from jobs.jobs where id = ${jobId} for update`;
    held(me?.pid as number);
    await gate;
  });
  holder.catch(failed);
  const started: Promise<Response>[] = [];
  try {
    const holderPid = await isHeld;
    for (const call of calls) {
      started.push(Promise.resolve(call()));
      await untilWaiting(holderPid, started.length);
    }
  } finally {
    release();
    await holder;
  }
  return Promise.all(started);
}

/** No answer is a crash: no 500 and no deadlock (40P01) leaking out. */
async function expectNoCrash(answers: Response[]) {
  for (const answer of answers) {
    expect(answer.status).not.toBe(500);
    expect(await answer.clone().text()).not.toContain("40P01");
  }
}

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

/** A new job in the shop, not offered yet. */
async function newJob(s: Shop) {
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
    phone: nextPhone(),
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
