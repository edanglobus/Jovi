// Spec: agent-os/specs/2026-12-15-1700-cancel-taken-job (acceptance "API": the push on a real database).
// B219: agent-os/specs/2026-12-18-1900-cancel-tells-offered (an offered tech hears offer_canceled).
import { randomUUID } from "node:crypto";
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
const nextPhone = () => `+1512557${String(3000 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const post = (app: App, bearer: string, path: string, body: unknown) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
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

/** An owner and one tech who joined by invite, and an urgent job offered to the tech. */
async function offeredJob() {
  const owner = await person();
  const businessId = randomUUID();
  const created = await post(owner.app, owner.bearer, "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const ownerCaller: Person = { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer };

  const tech = await person();
  const [phone] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await post(ownerCaller.app, ownerCaller.bearer, "/v1/invites", {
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
  const job = await post(ownerCaller.app, ownerCaller.bearer, "/v1/jobs", {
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
  const sent = await post(ownerCaller.app, ownerCaller.bearer, `/v1/jobs/${jobId}/offers`, {
    businessId,
    techIds: [ann.userId],
  });
  expect(sent.status).toBe(201);
  return { businessId, owner: ownerCaller, ann, jobId };
}

/** The same, after the tech took the job from the offer. */
async function takenJob() {
  const offered = await offeredJob();
  const { ann, businessId, jobId } = offered;
  const accepted = await post(ann.app, ann.bearer, `/v1/jobs/${jobId}/accept`, { businessId });
  expect(accepted.status, await accepted.clone().text()).toBe(200);
  return offered;
}

/** An app for the owner with its own pool, push sender and error log. */
function ownerApp(push: PushSender) {
  const errors: { message: string; fields: LogFields | undefined }[] = [];
  const quiet = createLogger("fatal");
  const spy: Logger = {
    ...quiet,
    error: (message, fields) => errors.push({ message, fields }),
    child: () => spy,
  };
  return { app: db.app({ db: db.openDb(2), push, logger: spy }), errors };
}

const changedNoticeIds = async (jobId: string) =>
  (
    await db.admin<{ id: string }[]>`
      select id from messaging.notifications where job_id = ${jobId} and category = 'job_changed'`
  ).map((row) => row.id);

describe("owner cancels a taken job against the real database (B108)", () => {
  it("given an accepted job, when `POST /v1/jobs/{jobId}/cancel` is sent with a reason, then the answer is 200 with the canceled job and `techNotified` true, and the tech got one push with the job id and category `job_changed`", async () => {
    const { businessId, owner, ann, jobId } = await takenJob();
    const push = createFakePushSender();
    const { app } = ownerApp(push);

    const answer = await post(app, owner.bearer, `/v1/jobs/${jobId}/cancel`, {
      businessId,
      reason: "Customer found keys",
    });

    expect(answer.status, await answer.clone().text()).toBe(200);
    const body = (await answer.json()) as {
      job: { id: string; status: string; techId: string | null };
      techNotified: boolean;
    };
    expect(body).toMatchObject({
      job: { id: jobId, status: "canceled", techId: ann.userId },
      techNotified: true,
    });
    const changed = push.sent.filter((m) => m.jobId === jobId && m.category === "job_changed");
    expect(changed).toEqual([
      expect.objectContaining({ userId: ann.userId, jobId, category: "job_changed" }),
    ]);
  }, 60_000);

  it("given the push adapter fails, when the owner cancels a taken job, then the cancel still answers 200 and the failure is logged", async () => {
    const { businessId, owner, jobId } = await takenJob();
    const failing: PushSender = {
      send: async () => {
        throw new Error("push down");
      },
    };
    const { app, errors } = ownerApp(failing);

    const answer = await post(app, owner.bearer, `/v1/jobs/${jobId}/cancel`, {
      businessId,
      reason: "Customer found keys",
    });

    expect(answer.status, await answer.clone().text()).toBe(200);
    const noticeIds = await changedNoticeIds(jobId);
    expect(noticeIds).toHaveLength(1);
    const logged = errors.filter(
      (e) => e.message === "push failed" && noticeIds.includes(String(e.fields?.notificationId)),
    );
    expect(logged).toHaveLength(1);
  }, 60_000);
});

describe("owner cancels an offered job against the real database (B219)", () => {
  it("given an offered job with a tech's open offer, when `POST /v1/jobs/{jobId}/cancel` is sent, then the answer is 200 with `techNotified` false and the tech got one push with the job id and category `offer_canceled`", async () => {
    const { businessId, owner, ann, jobId } = await offeredJob();
    const push = createFakePushSender();
    const { app } = ownerApp(push);

    const answer = await post(app, owner.bearer, `/v1/jobs/${jobId}/cancel`, {
      businessId,
      reason: "Customer found keys",
    });

    expect(answer.status, await answer.clone().text()).toBe(200);
    expect(await answer.json()).toMatchObject({
      job: { id: jobId, status: "canceled" },
      techNotified: false,
    });
    const told = push.sent.filter((m) => m.jobId === jobId && m.category === "offer_canceled");
    expect(told).toEqual([
      expect.objectContaining({ userId: ann.userId, jobId, category: "offer_canceled" }),
    ]);
  }, 60_000);
});
