// Spec: agent-os/specs/2026-12-15-1025-hand-back (acceptance "Hand back", "Owner notice",
// "Permissions"). The route on a real database: the answer, what changed, and who may do it.
// The function itself is in supabase/tests/hand_back.sql.
import { randomUUID } from "node:crypto";
import type { ApiError, Board, BoardJob } from "@jovi/shared";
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
const nextPhone = () => `+1512555${String(9000 + phoneCount++).padStart(4, "0")}`;

interface Person {
  userId: string;
  bearer: string;
  app: ReturnType<TestDb["app"]>;
}

const call = (
  person: Person,
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
) =>
  person.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${person.bearer}`,
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: db.app({ db: db.openDb(2) }) };
}

/** An owner with a business, and techs who joined it by invite, as in the pilot. */
async function shop(techCount: number) {
  const owner = await person();
  const businessId = randomUUID();
  const created = await call(owner, "POST", "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const ownerCaller: Person = { ...owner, bearer: (await db.tokenFor(owner.userId)).bearer };

  const techs: Person[] = [];
  for (let i = 0; i < techCount; i++) {
    const tech = await person();
    const phone = await db.admin`select phone from auth.users where id = ${tech.userId}`;
    const invite = await call(ownerCaller, "POST", "/v1/invites", {
      businessId,
      phone: `+${phone[0]?.phone}`,
      name: `Tech ${i}`,
    });
    expect(invite.status).toBe(201);
    const { token } = (await invite.json()) as { token: string };
    const joined = await call(tech, "POST", "/v1/invites/join", { token });
    expect(joined.status).toBe(200);
    techs.push({ ...tech, bearer: (await db.tokenFor(tech.userId)).bearer });
  }
  return { businessId, owner: ownerCaller, techs };
}

type Shop = Awaited<ReturnType<typeof shop>>;

/** An office person with only these actions (no role in the pilot has this mix). */
async function officePerson(s: Shop, key: string, actions: string[]): Promise<Person> {
  const office = await person();
  await db.admin`
    insert into identity.users (id, phone, name)
    select id, '+' || phone, ${key} from auth.users where id = ${office.userId}
    on conflict (id) do nothing`;
  const roleId = randomUUID();
  await db.admin`
    insert into identity.roles (id, business_id, key, name) values (${roleId}, ${s.businessId}, ${key}, ${key})`;
  for (const action of actions) {
    await db.admin`
      insert into identity.role_permissions (business_id, role_id, permission_key)
      values (${s.businessId}, ${roleId}, ${action})`;
  }
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id, active)
    values (${s.businessId}, ${office.userId}, ${roleId}, true)`;
  return { ...office, bearer: (await db.tokenFor(office.userId)).bearer };
}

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

/** A job offered to these techs, and accepted by the first. */
async function acceptedJob(s: Shop, offeredTo: Person[]) {
  const jobId = await newJob(s);
  const sent = await call(s.owner, "POST", `/v1/jobs/${jobId}/offers`, {
    businessId: s.businessId,
    techIds: offeredTo.map((tech) => tech.userId),
  });
  expect(sent.status).toBe(201);
  const accepted = await accept(s, offeredTo[0] as Person, jobId);
  expect(accepted.status).toBe(200);
  return jobId;
}

const accept = (s: Shop, tech: Person, jobId: string) =>
  call(tech, "POST", `/v1/jobs/${jobId}/accept`, { businessId: s.businessId });

const move = async (s: Shop, tech: Person, jobId: string, status: "on_the_way" | "arrived") => {
  const moved = await call(tech, "POST", `/v1/jobs/${jobId}/status`, {
    businessId: s.businessId,
    status,
  });
  expect(moved.status, await moved.clone().text()).toBe(200);
};

const handBack = (
  caller: Person,
  businessId: string,
  jobId: string,
  reason: string,
  key: string = randomUUID(),
) =>
  call(
    caller,
    "POST",
    `/v1/jobs/${jobId}/hand-back`,
    { businessId, reason },
    {
      "idempotency-key": key,
    },
  );

const jobRow = async (jobId: string) =>
  (await db.admin`select status, tech_id, accepted_at from jobs.jobs where id = ${jobId}`)[0];

const handBackRows = (jobId: string) =>
  db.admin`select tech_id, reason, from_status from dispatch.hand_backs where job_id = ${jobId}`;

const handedBackNotices = (jobId: string) =>
  db.admin`
    select id, user_id from messaging.notifications
     where job_id = ${jobId} and category = 'job_handed_back' order by user_id`;

/** "Not found" from the database or the member check, never "No such route". */
const expectNotFound = async (response: Response) => {
  expect(response.status).toBe(404);
  expect(((await response.clone().json()) as ApiError).error).toMatchObject({
    code: "not_found",
    message: "Not found",
  });
};

const codeOf = async (response: Response) =>
  ((await response.clone().json()) as ApiError).error.code;

describe("POST /v1/jobs/{jobId}/hand-back against the real database", () => {
  it("given a tech who accepted a job, when they hand it back with a reason, then they get 204 and the job is `new` with no tech", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);

    const response = await handBack(ann, s.businessId, jobId, "Flat tire");

    expect(response.status, await response.clone().text()).toBe(204);
    expect(await jobRow(jobId)).toEqual({ status: "new", tech_id: null, accepted_at: null });
  }, 60_000);

  it("given a tech on the way to their job, when they hand it back with a reason, then they get 204 and the job is `new` with no tech", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);
    await move(s, ann, jobId, "on_the_way");

    const response = await handBack(ann, s.businessId, jobId, "Flat tire");

    expect(response.status, await response.clone().text()).toBe(204);
    expect(await jobRow(jobId)).toMatchObject({ status: "new", tech_id: null });
  }, 60_000);

  it("given a handed-back job, when the owner reads the board, then it shows as not taken (Unassigned) with no tech", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);
    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);

    const response = await call(s.owner, "GET", `/v1/board?businessId=${s.businessId}`);

    expect(response.status).toBe(200);
    const board = (await response.json()) as Board;
    const shown = [...board.openNow, ...board.today].find((job: BoardJob) => job.id === jobId);
    expect(shown).toMatchObject({ status: "new", techId: null, techName: null });
  }, 60_000);

  it("given a handed-back job, when the job's history is read, then it has one event from the old status to `new` by that tech", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);
    await move(s, ann, jobId, "on_the_way");

    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);

    const events = await db.admin`
      select from_status, to_status, user_id from jobs.job_events
       where job_id = ${jobId} and to_status = 'new' and from_status is not null`;
    expect(events).toEqual([{ from_status: "on_the_way", to_status: "new", user_id: ann.userId }]);
  }, 60_000);

  it("given a handed-back job, when the office reads the hand-backs, then there is one row with the tech, the trimmed reason and the old status", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);

    expect((await handBack(ann, s.businessId, jobId, "  Flat tire on I-35  ")).status).toBe(204);

    expect(await handBackRows(jobId)).toEqual([
      { tech_id: ann.userId, reason: "Flat tire on I-35", from_status: "accepted" },
    ]);
  }, 60_000);

  it("given a tech who arrived, when they hand the job back, then they get 409 `illegal_status_change` and the job is unchanged", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);
    await move(s, ann, jobId, "on_the_way");
    await move(s, ann, jobId, "arrived");

    const response = await handBack(ann, s.businessId, jobId, "Flat tire");

    expect(response.status).toBe(409);
    expect(await codeOf(response)).toBe("illegal_status_change");
    expect(await jobRow(jobId)).toMatchObject({ status: "arrived", tech_id: ann.userId });
    expect(await handBackRows(jobId)).toEqual([]);
  }, 60_000);

  it("given a done or canceled job, when its tech hands it back, then they get 409 `illegal_status_change`", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const doneJob = await acceptedJob(s, [ann]);
    await move(s, ann, doneJob, "on_the_way");
    await move(s, ann, doneJob, "arrived");
    const once = () => ({ "idempotency-key": randomUUID() });
    const closed = await call(
      ann,
      "POST",
      `/v1/jobs/${doneJob}/close`,
      {
        businessId: s.businessId,
        result: "done",
        amountCents: 18500,
        parts: [],
        paymentMethod: "cash",
      },
      once(),
    );
    expect(closed.status, await closed.clone().text()).toBe(200);
    const canceledJob = await acceptedJob(s, [ann]);
    const canceled = await call(
      ann,
      "POST",
      `/v1/jobs/${canceledJob}/close`,
      {
        businessId: s.businessId,
        result: "customer_canceled",
        cancelReason: "Got in on their own",
      },
      once(),
    );
    expect(canceled.status, await canceled.clone().text()).toBe(200);

    const answers = [
      await handBack(ann, s.businessId, doneJob, "Flat tire"),
      await handBack(ann, s.businessId, canceledJob, "Flat tire"),
    ];

    expect(answers.map((a) => a.status)).toEqual([409, 409]);
    for (const answer of answers) expect(await codeOf(answer)).toBe("illegal_status_change");
  }, 60_000);

  it.each([
    ["empty", ""],
    ["only spaces", "    "],
    ["longer than 300 characters", "x".repeat(301)],
  ])(
    "given a reason that is %s, when the tech hands back, then they get 400 `validation_failed` and the job is unchanged",
    async (_name, reason) => {
      const s = await shop(1);
      const [ann] = s.techs as [Person];
      const jobId = await acceptedJob(s, [ann]);

      const response = await handBack(ann, s.businessId, jobId, reason);

      expect(response.status).toBe(400);
      expect(await codeOf(response)).toBe("validation_failed");
      expect(await jobRow(jobId)).toMatchObject({ status: "accepted", tech_id: ann.userId });
    },
    60_000,
  );

  it("given a hand-back sent with an Idempotency-Key, when the same request is sent again with that key, then it answers 204 and writes no second row, event or notification", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);
    const key = randomUUID();

    const first = await handBack(ann, s.businessId, jobId, "Flat tire", key);
    const again = await handBack(ann, s.businessId, jobId, "Flat tire", key);

    expect([first.status, again.status]).toEqual([204, 204]);
    expect(await handBackRows(jobId)).toHaveLength(1);
    const events = await db.admin`
      select id from jobs.job_events where job_id = ${jobId} and to_status = 'new' and from_status is not null`;
    expect(events).toHaveLength(1);
    expect(await handedBackNotices(jobId)).toHaveLength(1);
  }, 60_000);

  // Spec: agent-os/specs/2026-12-24-0040-clean-after-deploy
  it("given a refused hand back, when it answers 409 `illegal_status_change`, then its Idempotency-Key is not kept", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);
    await move(s, ann, jobId, "on_the_way");
    await move(s, ann, jobId, "arrived");
    const key = randomUUID();

    const response = await handBack(ann, s.businessId, jobId, "Flat tire", key);

    expect([response.status, await codeOf(response)]).toEqual([409, "illegal_status_change"]);
    expect(
      await db.admin`select key from platform.idempotency_keys where key = ${key}`,
    ).toHaveLength(0);
  }, 60_000);

  it("given a tech who handed a job back, when they ask for the job's work, then they get 404 (the address and customer are gone)", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);
    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);

    const response = await call(ann, "GET", `/v1/jobs/${jobId}/work?businessId=${s.businessId}`);

    expect(response.status).toBe(404);
    const text = await response.text();
    expect(text).not.toContain("1 Main St");
    expect(text).not.toContain("Carla");
  }, 60_000);

  it("given a job that came by offer, when its tech hands it back, then their offer reads `handed_back` and accepting it again answers 404", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);
    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);

    const offer = await call(ann, "GET", `/v1/jobs/${jobId}/offer?businessId=${s.businessId}`);
    const again = await accept(s, ann, jobId);

    expect(offer.status).toBe(200);
    expect(((await offer.json()) as { offer: { state: string } }).offer.state).toBe("handed_back");
    expect(again.status).toBe(404);
  }, 60_000);

  it("given a handed-back job, when the owner sends it to everyone again, then techs whose offers read `taken` get open offers and a new `job_offer` notification, and the tech who handed it back gets none", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await acceptedJob(s, [ann, dan]);
    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);
    const offersBefore = async (techId: string) =>
      (
        await db.admin`
          select count(*)::int as n from messaging.notifications
           where job_id = ${jobId} and user_id = ${techId} and category = 'job_offer'`
      )[0]?.n as number;
    const [annBefore, danBefore] = [await offersBefore(ann.userId), await offersBefore(dan.userId)];

    const sent = await call(s.owner, "POST", `/v1/jobs/${jobId}/offers`, {
      businessId: s.businessId,
    });

    expect(sent.status, await sent.clone().text()).toBe(201);
    const answers = await db.admin`
      select tech_id, answer from dispatch.job_offers where job_id = ${jobId}`;
    expect(answers.find((o) => o.tech_id === dan.userId)?.answer).toBeNull();
    expect(answers.find((o) => o.tech_id === ann.userId)?.answer).toBe("handed_back");
    expect(await offersBefore(dan.userId)).toBe(danBefore + 1);
    expect(await offersBefore(ann.userId)).toBe(annBefore);
  }, 60_000);

  it("given a handed-back job, when the owner assigns it straight to a tech (also the one who gave it back), then it is accepted by that tech", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);
    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);

    const assigned = await call(s.owner, "POST", `/v1/jobs/${jobId}/assign`, {
      businessId: s.businessId,
      techId: ann.userId,
      allowOverlap: true,
    });

    expect(assigned.status, await assigned.clone().text()).toBe(200);
    expect(await jobRow(jobId)).toMatchObject({ status: "accepted", tech_id: ann.userId });
  }, 60_000);

  it("given a hand-back, when it is saved, then no ledger line is written", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);

    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);

    const lines = await db.admin`select id from ledger.entries where business_id = ${s.businessId}`;
    expect(lines).toEqual([]);
  }, 60_000);
});

describe("owner notice for a hand-back against the real database", () => {
  it("given a hand-back, when it is saved, then each person with `job.assign` in the business except the tech gets one `job_handed_back` notification for the job", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const dispatcher = await officePerson(s, "dispatcher", ["job.assign", "job.view_all"]);
    const jobId = await acceptedJob(s, [ann]);

    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);

    const notices = await handedBackNotices(jobId);
    expect(notices.map((n) => n.user_id).sort()).toEqual(
      [s.owner.userId, dispatcher.userId].sort(),
    );
  }, 60_000);

  it("given an owner who turned `job_handed_back` off, when a tech hands a job back, then the owner gets no notification", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const off = await call(s.owner, "PUT", "/v1/notification-settings/job_handed_back", {
      businessId: s.businessId,
      enabled: false,
    });
    expect(off.status, await off.clone().text()).toBe(200);
    const jobId = await acceptedJob(s, [ann]);

    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);

    expect(await handedBackNotices(jobId)).toEqual([]);
  }, 60_000);

  it("given a `job_handed_back` notification that should push, when it is saved, then one `NotificationSaved` outbox row is written in the same transaction", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);

    expect((await handBack(ann, s.businessId, jobId, "Flat tire")).status).toBe(204);

    const [notice] = await handedBackNotices(jobId);
    expect(notice).toBeDefined();
    const queued = await db.admin`
      select id from platform.outbox
       where name = 'NotificationSaved' and payload ->> 'notificationId' = ${String(notice?.id)}`;
    expect(queued).toHaveLength(1);
  }, 60_000);
});

describe("hand-back permissions against the real database", () => {
  it("given a tech, when they hand back another tech's job in the same business, then they get 404 and the job is unchanged", async () => {
    const s = await shop(2);
    const [ann, dan] = s.techs as [Person, Person];
    const jobId = await acceptedJob(s, [ann]);

    const response = await handBack(dan, s.businessId, jobId, "Flat tire");

    await expectNotFound(response);
    expect(await jobRow(jobId)).toMatchObject({ status: "accepted", tech_id: ann.userId });
  }, 60_000);

  it("given an owner who does not hold the job, when they hand it back, then they get 404", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const jobId = await acceptedJob(s, [ann]);

    const response = await handBack(s.owner, s.businessId, jobId, "Flat tire");

    await expectNotFound(response);
    expect(await jobRow(jobId)).toMatchObject({ status: "accepted", tech_id: ann.userId });
  }, 60_000);

  it("given a person in business A, when they hand back a job of business B, then they get 404", async () => {
    const a = await shop(1);
    const b = await shop(1);
    const [bea] = b.techs as [Person];
    const jobId = await acceptedJob(b, [bea]);
    const [ann] = a.techs as [Person];

    const asB = await handBack(ann, b.businessId, jobId, "Flat tire");
    const asA = await handBack(ann, a.businessId, jobId, "Flat tire");

    await expectNotFound(asB);
    await expectNotFound(asA);
    expect(await jobRow(jobId)).toMatchObject({ status: "accepted", tech_id: bea.userId });
  }, 60_000);

  it("given a person without `job.accept`, when they hand back, then they get 403 `permission_denied`", async () => {
    const s = await shop(1);
    const [ann] = s.techs as [Person];
    const office = await officePerson(s, "office", ["job.view_all"]);
    const jobId = await acceptedJob(s, [ann]);

    const response = await handBack(office, s.businessId, jobId, "Flat tire");

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("permission_denied");
  }, 60_000);
});
