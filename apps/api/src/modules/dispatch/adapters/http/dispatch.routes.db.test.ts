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

/** Holds the job row, starts both calls, lets go once both wait on the row. */
async function bothHeldAtJobRow(
  jobId: string,
  first: () => Response | Promise<Response>,
  second: () => Response | Promise<Response>,
) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let held: () => void = () => undefined;
  const isHeld = new Promise<void>((resolve) => {
    held = resolve;
  });
  const holder = db.admin.begin(async (tx) => {
    await tx`select 1 from jobs.jobs where id = ${jobId} for update`;
    held();
    await gate;
  });
  await isHeld;

  const calls = [first(), second()];
  const deadline = Date.now() + 2_000;
  let waiting = 0;
  while (Date.now() < deadline) {
    const rows = await db.admin`
      select count(*)::int as waiting from pg_stat_activity
       where datname = ${db.name} and wait_event_type = 'Lock' and pid <> pg_backend_pid()`;
    waiting = rows[0]?.waiting ?? 0;
    if (waiting >= 2) break;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  release();
  await holder;
  const answers = await Promise.all(calls);
  return { answers, waiting };
}

const statusesOf = (answers: Response[]) => answers.map((a) => a.status).sort();

describe("two accepts against the real database", () => {
  it("given a job offered to two techs and both accepts held at the job row, when the row is let go, then one tech gets 200 with the job and the other gets 409 job_taken, and neither gets 500", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await offeredJob(s, [ann, dan]);

    const { answers, waiting } = await bothHeldAtJobRow(
      jobId,
      () => accept(s, ann, jobId),
      () => accept(s, dan, jobId),
    );

    expect(waiting).toBe(2);
    expect(statusesOf(answers)).toEqual([200, 409]);
    const loser = answers.find((a) => a.status === 409) as Response;
    expect(await codeOf(loser)).toBe("job_taken");
    const winner = answers.find((a) => a.status === 200) as Response;
    expect(((await winner.json()) as { job: { id: string } }).job.id).toBe(jobId);
  });

  it("given that race, when it is over, then the job is accepted with the winner as its tech, the winner's offer is accepted and the other offer is taken", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await offeredJob(s, [ann, dan]);
    const { answers } = await bothHeldAtJobRow(
      jobId,
      () => accept(s, ann, jobId),
      () => accept(s, dan, jobId),
    );
    const winnerId = answers[0]?.status === 200 ? ann.userId : dan.userId;

    const [job] = await db.admin`select status, tech_id from jobs.jobs where id = ${jobId}`;
    const offers = await db.admin`
      select tech_id, answer from dispatch.job_offers where job_id = ${jobId}`;

    expect(job).toEqual({ status: "accepted", tech_id: winnerId });
    expect(offers.find((o) => o.tech_id === winnerId)?.answer).toBe("accepted");
    expect(offers.filter((o) => o.tech_id !== winnerId).map((o) => o.answer)).toEqual(["taken"]);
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
      expect(statusesOf(answers)).toEqual([200, 409]);
      const loser = answers.find((a) => a.status === 409) as Response;
      expect(await codeOf(loser)).toBe("job_taken");
    }
  }, 60_000);
});

describe("assign against accept against the real database", () => {
  it("given a job offered to tech A, when the owner assigns it to tech B while A accepts, both held at the job row, then exactly one wins: assign 200 and accept 409 job_taken, or accept 200 and assign 409 job_not_open; no 500", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await offeredJob(s, [ann]);

    const {
      answers: [accepted, assigned],
      waiting,
    } = await bothHeldAtJobRow(
      jobId,
      () => accept(s, ann, jobId),
      () => assign(s, jobId, dan.userId),
    );

    expect(waiting).toBe(2);
    const assignWon = assigned?.status === 200 && accepted?.status === 409;
    const acceptWon = accepted?.status === 200 && assigned?.status === 409;
    expect(assignWon || acceptWon).toBe(true);
    if (assignWon) expect(await codeOf(accepted as Response)).toBe("job_taken");
    if (acceptWon) expect(await codeOf(assigned as Response)).toBe("job_not_open");
  });

  it("given that race, when it is over, then the job's tech is the winner and no offer of the job is left open", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await offeredJob(s, [ann]);
    const {
      answers: [accepted],
    } = await bothHeldAtJobRow(
      jobId,
      () => accept(s, ann, jobId),
      () => assign(s, jobId, dan.userId),
    );
    const winnerId = accepted?.status === 200 ? ann.userId : dan.userId;

    const [job] = await db.admin`select status, tech_id from jobs.jobs where id = ${jobId}`;
    const open = await db.admin`
      select id from dispatch.job_offers where job_id = ${jobId} and answer is null`;

    expect(job).toEqual({ status: "accepted", tech_id: winnerId });
    expect(open).toEqual([]);
  });

  it("given a job offered to tech A, when the owner assigns it to tech B and A accepts at the same time in 20 rounds, then every round has exactly one winner and no 500", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const rounds: Response[][] = [];

    for (let round = 0; round < 20; round++) {
      const jobId = await offeredJob(s, [ann]);
      rounds.push(await Promise.all([accept(s, ann, jobId), assign(s, jobId, dan.userId)]));
    }

    for (const [accepted, assigned] of rounds) {
      const assignWon = assigned?.status === 200 && accepted?.status === 409;
      const acceptWon = accepted?.status === 200 && assigned?.status === 409;
      expect(assignWon || acceptWon).toBe(true);
      expect(await codeOf((assignWon ? accepted : assigned) as Response)).toBe(
        assignWon ? "job_taken" : "job_not_open",
      );
    }
  }, 60_000);
});
