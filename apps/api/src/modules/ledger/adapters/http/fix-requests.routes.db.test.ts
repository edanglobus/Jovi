// Spec: agent-os/specs/2026-12-15-2200-fix-request-notices (B197, acceptance "API": the owner's
// push after a tech's ask, on a real database). The functions are in
// supabase/tests/fix_request_notices.sql.
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakePushSender, type PushSender } from "../../../../integrations/push";
import { createLogger, type LogFields, type Logger } from "../../../../platform/logger";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512559${String(1970 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const post = (app: App, bearer: string, path: string, body: unknown, key?: string) =>
  app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    body: JSON.stringify(body),
  });

interface Person {
  userId: string;
  bearer: string;
  app: App;
}

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: db.app({ db: db.openDb(2) }) };
}

/** An owner and one tech who joined by invite, and a job the tech closed done for $100. */
async function doneJob() {
  const owner = await person();
  const businessId = randomUUID();
  const created = await post(owner.app, owner.bearer, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const olive: Person = { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer };

  const tech = await person();
  const [phone] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await post(olive.app, olive.bearer, "/v1/invites", {
    businessId,
    phone: `+${phone?.phone}`,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await post(tech.app, tech.bearer, "/v1/invites/join", { token });
  expect(joined.status).toBe(200);
  const ann: Person = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };

  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const job = await post(olive.app, olive.bearer, "/v1/jobs", {
    id: jobId,
    businessId,
    phone: nextPhone(),
    customerName: "Carla",
    address: "1 Main St, Austin",
    jobTypeId: type?.id,
    urgent: true,
    customFields,
  });
  expect(job.status, await job.clone().text()).toBe(201);
  const assigned = await post(olive.app, olive.bearer, `/v1/jobs/${jobId}/assign`, {
    businessId,
    techId: ann.userId,
    allowOverlap: true,
  });
  expect(assigned.status, await assigned.clone().text()).toBe(200);
  for (const status of ["on_the_way", "arrived"]) {
    const moved = await post(ann.app, ann.bearer, `/v1/jobs/${jobId}/status`, {
      businessId,
      status,
    });
    expect(moved.status, await moved.clone().text()).toBe(200);
  }
  const closed = await post(
    ann.app,
    ann.bearer,
    `/v1/jobs/${jobId}/close`,
    { businessId, result: "done", amountCents: 10_000, parts: [], paymentMethod: "card" },
    randomUUID(),
  );
  expect(closed.status, await closed.clone().text()).toBe(200);
  return { businessId, olive, ann, jobId };
}

/** An app with its own pool, push sender and error log. */
function appWith(push: PushSender) {
  const errors: { message: string; fields: LogFields | undefined }[] = [];
  const quiet = createLogger("fatal");
  const spy: Logger = {
    ...quiet,
    error: (message, fields) => errors.push({ message, fields }),
    child: () => spy,
  };
  return { app: db.app({ db: db.openDb(2), push, logger: spy }), errors };
}

const askedNoticeIds = async (jobId: string) =>
  (
    await db.admin<{ id: string }[]>`
      select id from messaging.notifications where job_id = ${jobId} and category = 'fix_requested'`
  ).map((row) => row.id);

const askBody = (businessId: string) => ({
  businessId,
  reason: "wrong_price",
  note: "Customer paid $120",
});

describe("a tech's ask for a fix notifies the owner, on the real database (B197)", () => {
  it("Given a tech who asks for a fix, when `createFixRequest` answers 201, then the owner got one push with the job id and category `fix_requested`, and the answer is the same as before", async () => {
    const { businessId, olive, ann, jobId } = await doneJob();
    const push = createFakePushSender();
    const { app } = appWith(push);

    const answer = await post(
      app,
      ann.bearer,
      `/v1/jobs/${jobId}/fix-requests`,
      askBody(businessId),
      randomUUID(),
    );

    expect(answer.status, await answer.clone().text()).toBe(201);
    const body = (await answer.json()) as { fixRequest: Record<string, unknown> };
    expect(Object.keys(body)).toEqual(["fixRequest"]);
    expect(body.fixRequest).toMatchObject({
      businessId,
      jobId,
      techId: ann.userId,
      techName: "Ann",
      reason: "wrong_price",
      note: "Customer paid $120",
      answeredAt: null,
    });
    const asked = push.sent.filter((m) => m.jobId === jobId && m.category === "fix_requested");
    expect(asked).toEqual([
      expect.objectContaining({ userId: olive.userId, jobId, category: "fix_requested" }),
    ]);
  }, 60_000);

  it("Given the push adapter fails, when a tech asks for a fix, then the route still answers 201 and the failure is logged", async () => {
    const { businessId, ann, jobId } = await doneJob();
    const failing: PushSender = {
      send: async () => {
        throw new Error("push down");
      },
    };
    const { app, errors } = appWith(failing);

    const answer = await post(
      app,
      ann.bearer,
      `/v1/jobs/${jobId}/fix-requests`,
      askBody(businessId),
      randomUUID(),
    );

    expect(answer.status, await answer.clone().text()).toBe(201);
    const noticeIds = await askedNoticeIds(jobId);
    expect(noticeIds).toHaveLength(1);
    const logged = errors.filter(
      (e) => e.message === "push failed" && noticeIds.includes(String(e.fields?.notificationId)),
    );
    expect(logged).toHaveLength(1);
  }, 60_000);
});

// Spec: agent-os/specs/2026-12-24-0040-clean-after-deploy
describe("a refused fix request, on the real database", () => {
  it("Given an open ask on the job, when the tech asks again with a new key, then it answers 409 `fix_already_asked` and that key is not kept", async () => {
    const { businessId, ann, jobId } = await doneJob();
    const { app } = appWith(createFakePushSender());
    const ask = (key: string) =>
      post(app, ann.bearer, `/v1/jobs/${jobId}/fix-requests`, askBody(businessId), key);
    const key = randomUUID();

    const first = await ask(randomUUID());
    const refused = await ask(key);

    expect([first.status, refused.status]).toEqual([201, 409]);
    expect(((await refused.json()) as ApiError).error.code).toBe("fix_already_asked");
    expect(
      await db.admin`select key from platform.idempotency_keys where key = ${key}`,
    ).toHaveLength(0);
  }, 60_000);
});
