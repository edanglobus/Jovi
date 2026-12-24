// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577): POST /v1/jobs/{jobId}/status on a real
// Postgres. A move made for a tech who no longer has the job leaves nothing behind.
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

interface Person {
  userId: string;
  bearer: string;
}

let db: TestDb;
let app: ReturnType<TestDb["app"]>;
let s: Awaited<ReturnType<typeof shop>>;

beforeAll(async () => {
  db = await startTestDb();
  app = db.app();
  s = await shop();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512558${String(1000 + phoneCount++).padStart(4, "0")}`;

const post = (who: Person, path: string, body: unknown) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${who.bearer}` },
    body: JSON.stringify(body),
  });

/** Posts a step a test only needs done; answers its body. */
async function done<T = unknown>(who: Person, path: string, body: unknown): Promise<T> {
  const response = await post(who, path, body);
  expect(response.ok, await response.clone().text()).toBe(true);
  return (await response.json()) as T;
}

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  return { userId, bearer: (await db.tokenFor(userId)).bearer };
}

/** A token taken after joining, so it holds the business. */
const signedInAgain = async (who: Person): Promise<Person> => ({
  ...who,
  bearer: (await db.tokenFor(who.userId)).bearer,
});

async function business() {
  const owner = await person();
  const businessId = randomUUID();
  await done(owner, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  return { businessId, owner: await signedInAgain(owner) };
}

/** Olive's business, where she works as a tech too, with techs Ann and Mike; and Bob's business. */
async function shop() {
  const { businessId, owner: olive } = await business();
  const join = async (name: string) => {
    const tech = await person();
    const [row] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
    const { token } = await done<{ token: string }>(olive, "/v1/invites", {
      businessId,
      phone: `+${row?.phone}`,
      name,
    });
    await done(tech, "/v1/invites/join", { token });
    return signedInAgain(tech);
  };
  return {
    businessId,
    olive,
    ann: await join("Ann"),
    mike: await join("Mike"),
    other: await business(),
  };
}

/** A new job of a business, with nobody on it. */
async function newJob(businessId: string, owner: Person) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  await done(owner, "/v1/jobs", {
    id: jobId,
    businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    urgent: true,
    customFields,
  });
  return jobId;
}

type Move = "on_the_way" | "arrived";
const move = (who: Person, jobId: string, status: Move, more: Record<string, unknown> = {}) =>
  post(who, `/v1/jobs/${jobId}/status`, { businessId: s.businessId, status, ...more });

/** A job given to `tech`, then moved by them through `steps`. */
async function jobOf(tech: Person, steps: Move[] = []) {
  const jobId = await newJob(s.businessId, s.olive);
  await done(s.olive, `/v1/jobs/${jobId}/assign`, {
    businessId: s.businessId,
    techId: tech.userId,
    allowOverlap: true,
  });
  for (const status of steps) {
    await done(tech, `/v1/jobs/${jobId}/status`, { businessId: s.businessId, status });
  }
  return jobId;
}

/** Olive's job, given to Mike since. */
async function givenToMike() {
  const jobId = await jobOf(s.olive);
  await done(s.olive, `/v1/jobs/${jobId}/take-back`, {
    businessId: s.businessId,
    techId: s.mike.userId,
    allowOverlap: true,
  });
  return jobId;
}

/** Everything a move may write: the job, its events and what waits to be told. */
async function keptOf(jobId: string) {
  const [job] = await db.admin`select to_jsonb(j) as row from jobs.jobs j where id = ${jobId}`;
  const events = await db.admin`
    select to_jsonb(e) as row from jobs.job_events e where job_id = ${jobId} order by id`;
  const outbox = await db.admin`
    select id, name from platform.outbox where payload ->> 'jobId' = ${jobId} order by id`;
  return { job: job?.row, events: events.map((event) => event.row), outbox: [...outbox] };
}

const statusOf = async (jobId: string) => (await keptOf(jobId)).job.status;

async function expectError(response: Response, status: number, code: string) {
  expect(response.status, await response.clone().text()).toBe(status);
  expect(((await response.json()) as ApiError).error.code).toBe(code);
}

describe("a move is for the tech the person saw", () => {
  it("Given Olive's own job, when she moves it with her id as `techId`, then it moves", async () => {
    const jobId = await jobOf(s.olive);

    const response = await move(s.olive, jobId, "on_the_way", { techId: s.olive.userId });

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await statusOf(jobId)).toBe("on_the_way");
  });

  it("Given a job that is Mike's now, when Olive moves it with her id, then 409 `job_tech_changed`, and its status, events and outbox are as before", async () => {
    const jobId = await givenToMike();
    const before = await keptOf(jobId);

    const response = await move(s.olive, jobId, "on_the_way", {
      techId: s.olive.userId,
      location: { lat: 30.27, lng: -97.74 },
    });

    await expectError(response, 409, "job_tech_changed");
    expect(before.job.status).toBe("accepted");
    expect(await keptOf(jobId)).toEqual(before);
  });

  it("Given Mike's job that is already on the way, when Olive sends on the way with her id, then 409 `job_tech_changed`", async () => {
    const jobId = await jobOf(s.mike, ["on_the_way"]);
    const before = await keptOf(jobId);

    const response = await move(s.olive, jobId, "on_the_way", { techId: s.olive.userId });

    await expectError(response, 409, "job_tech_changed");
    expect(await keptOf(jobId)).toEqual(before);
  });

  it("Given Mike's job, when Olive moves it with no `techId`, then it moves, as today", async () => {
    const jobId = await jobOf(s.mike);

    const response = await move(s.olive, jobId, "on_the_way");

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await statusOf(jobId)).toBe("on_the_way");
  });

  it("Given Mike's arrived job, when Olive sends on the way with her id, then 409 `illegal_status_change`", async () => {
    const jobId = await jobOf(s.mike, ["on_the_way", "arrived"]);

    const response = await move(s.olive, jobId, "on_the_way", { techId: s.olive.userId });

    await expectError(response, 409, "illegal_status_change");
    expect(await statusOf(jobId)).toBe("arrived");
  });

  it("Given Olive's own job, when she moves it with her id in upper case, then it moves", async () => {
    const jobId = await jobOf(s.olive);

    const response = await move(s.olive, jobId, "on_the_way", {
      techId: s.olive.userId.toUpperCase(),
    });

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await statusOf(jobId)).toBe("on_the_way");
  });
});

describe("permissions", () => {
  it("Given Ann (no `job.view_all`) and Mike's job, when she moves it with her own id or Mike's, then 404", async () => {
    const jobId = await jobOf(s.mike);

    const withHers = await move(s.ann, jobId, "on_the_way", { techId: s.ann.userId });
    const withMikes = await move(s.ann, jobId, "on_the_way", { techId: s.mike.userId });

    await expectError(withHers, 404, "not_found");
    await expectError(withMikes, 404, "not_found");
    expect(await statusOf(jobId)).toBe("accepted");
  });

  it("Given a job of another business, when Olive moves it with a `techId`, then 404", async () => {
    const jobId = await newJob(s.other.businessId, s.other.owner);

    const answers = [
      await move(s.olive, jobId, "on_the_way", { techId: s.olive.userId }),
      await move(s.olive, jobId, "on_the_way", {
        techId: s.other.owner.userId,
        businessId: s.other.businessId,
      }),
    ];

    for (const answer of answers) await expectError(answer, 404, "not_found");
    expect(await statusOf(jobId)).toBe("new");
  });
});
