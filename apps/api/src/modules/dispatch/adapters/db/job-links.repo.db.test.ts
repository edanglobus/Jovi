// B653: two calls at once, each on its own connection. The job row is held so their order is known.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b653.md ("Lock order and races")
import { randomUUID } from "node:crypto";
import type { ApiError, MadeJobLink } from "@jovi/shared";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  expectNoCrash,
  inOrderAtJobRow,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";

let db: TestDb;
// A second superuser connection: B654's accept by link is not built, so its core is called straight.
let core: postgres.Sql;

beforeAll(async () => {
  db = await startTestDb();
  // biome-ignore lint/style/noProcessEnv: test code; startTestDb has checked this url is local
  core = postgres(process.env.TEST_DATABASE_URL as string, {
    database: db.name,
    max: 1,
    prepare: false,
  });
}, 60_000);

afterAll(async () => {
  await core?.end({ timeout: 5 });
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512557${String(1000 + phoneCount++).padStart(4, "0")}`;

interface Person {
  userId: string;
  phone: string;
  bearer: string;
  app: ReturnType<TestDb["app"]>;
}
const call = (who: Person, method: string, path: string, body?: unknown) =>
  who.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(method === "POST" ? { "idempotency-key": randomUUID() } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
async function ok<T = unknown>(pending: Response | Promise<Response>, status = 200): Promise<T> {
  const response = await pending;
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json()) as T;
}
const codeOf = async (response: Response) =>
  response.ok
    ? `${response.status}`
    : `${response.status} ${((await response.clone().json()) as ApiError).error.code}`;

async function person(): Promise<Person> {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const { bearer } = await db.tokenFor(userId);
  // Its own pool: every caller is its own connection.
  return { userId, phone, bearer, app: db.app({ db: db.openDb(2) }) };
}
const freshToken = async (who: Person) => ({
  ...who,
  bearer: (await db.tokenFor(who.userId)).bearer,
});

/** An owner, a second app of theirs, one tech, and a new job. */
async function setup() {
  const founder = await person();
  const businessId = randomUUID();
  await ok(
    call(founder, "POST", "/v1/businesses", {
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  const owner = await freshToken(founder);
  const owner2 = { ...owner, app: db.app({ db: db.openDb(2) }) };
  const joiner = await person();
  const { token } = await ok<{ token: string }>(
    call(owner, "POST", "/v1/invites", { businessId, phone: joiner.phone, name: "Ann" }),
    201,
  );
  await ok(call(joiner, "POST", "/v1/invites/join", { token }));
  const tech = await freshToken(joiner);
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  await ok(
    call(owner, "POST", "/v1/jobs", {
      id: jobId,
      businessId,
      phone: nextPhone(),
      customerName: "Carla",
      address: "1 Main St, Austin",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
    }),
    201,
  );
  return { businessId, jobId, owner, owner2, tech };
}
type Setup = Awaited<ReturnType<typeof setup>>;

const send = (s: Setup, who: object, from = s.owner) =>
  call(from, "POST", `/v1/jobs/${s.jobId}/links`, {
    businessId: s.businessId,
    ...who,
    techPercent: 40,
  });
const sent = (s: Setup, who: object) => ok<MadeJobLink>(send(s, who), 201);
const accept = (s: Setup) =>
  call(s.tech, "POST", `/v1/jobs/${s.jobId}/accept`, { businessId: s.businessId });
const offerInApp = (s: Setup) =>
  ok(
    call(s.owner, "POST", `/v1/jobs/${s.jobId}/offers`, {
      businessId: s.businessId,
      techIds: [s.tech.userId],
    }),
    201,
  );

const working = async (jobId: string) =>
  (
    await db.admin`
      select count(*)::int as n from dispatch.job_links where job_id = ${jobId} and ended_at is null
         and ends_at is not null`
  )[0]?.n as number;
const jobOf = async (jobId: string) =>
  (await db.admin`select status, tech_id from jobs.jobs where id = ${jobId}`)[0];

describe("two calls at once", () => {
  it("Given two sends to the same new phone at once, when both arrive, then there is one person and one working link", async () => {
    const s = await setup();
    await sent(s, { name: "Sam", phone: nextPhone() });
    const who = { name: "Rosa", phone: nextPhone() };

    const answers = await inOrderAtJobRow(db.admin, s.jobId, [
      () => send(s, who),
      () => send(s, who, s.owner2),
    ]);

    await expectNoCrash(answers);
    expect(answers.map((a) => a.status)).toEqual([201, 201]);
    const [count] = await db.admin`
      select (select count(*)::int from identity.outside_techs
               where business_id = ${s.businessId} and phone = ${who.phone}) as people,
             (select count(*)::int from dispatch.job_links l
                join identity.outside_techs o on o.user_id = l.tech_id
               where o.phone = ${who.phone} and l.ended_at is null) as links`;
    expect(count).toEqual({ people: 1, links: 1 });
  });

  it("Given a send and an accept in the app at once, when both arrive, then the job is taken once, and no link works after", async () => {
    for (const sendFirst of [true, false]) {
      const s = await setup();
      await offerInApp(s);
      await sent(s, { name: "Sam", phone: nextPhone() });
      const toSend = () => send(s, { name: "Rosa", phone: nextPhone() });
      const toAccept = () => accept(s);

      const answers = await inOrderAtJobRow(
        db.admin,
        s.jobId,
        sendFirst ? [toSend, toAccept] : [toAccept, toSend],
      );

      await expectNoCrash(answers);
      expect(await Promise.all(answers.map(codeOf))).toEqual(
        sendFirst ? ["201", "200"] : ["200", "409 job_not_open"],
      );
      expect(await jobOf(s.jobId)).toEqual({ status: "accepted", tech_id: s.tech.userId });
      expect(await working(s.jobId)).toBe(0);
    }
  });

  it("Given a stop and an accept of the same offer at once, when both arrive, then either the job is theirs and stop is `already_taken`, or the link stopped and accept is refused", async () => {
    for (const stopFirst of [true, false]) {
      const s = await setup();
      const made = await sent(s, { name: "Rosa", phone: nextPhone() });
      const toStop = () =>
        call(s.owner, "POST", `/v1/jobs/${s.jobId}/links/${made.link.id}/stop`, {
          businessId: s.businessId,
        });
      // What B654's accept by link will run.
      const toAccept = async () => {
        const [row] = await core`
          select dispatch.accept_offer_as(${s.businessId}, ${s.jobId}, ${made.link.techId}) ->> 'outcome' as outcome`;
        return new Response(row?.outcome as string);
      };

      const answers = await inOrderAtJobRow(
        db.admin,
        s.jobId,
        stopFirst ? [toStop, toAccept] : [toAccept, toStop],
      );

      const [stopped, accepted] = stopFirst ? answers : [answers[1], answers[0]];
      const outcome = await (accepted as Response).text();
      if (stopFirst) {
        expect([await codeOf(stopped as Response), outcome]).toEqual(["200", "taken"]);
        expect(await jobOf(s.jobId)).toEqual({ status: "new", tech_id: null });
      } else {
        expect([await codeOf(stopped as Response), outcome]).toEqual([
          "409 already_taken",
          "accepted",
        ]);
        expect(await jobOf(s.jobId)).toEqual({ status: "accepted", tech_id: made.link.techId });
      }
    }
  });

  it("Given a remove of a person and a send to them at once, when both arrive, then no working link is left to a removed person", async () => {
    for (const removeFirst of [true, false]) {
      const s = await setup();
      const made = await sent(s, { name: "Rosa", phone: nextPhone() });
      const { techId } = made.link;
      const toRemove = () =>
        call(s.owner2, "DELETE", `/v1/outside-techs/${techId}?businessId=${s.businessId}`);
      const toSend = () => send(s, { techId });

      const answers = await inOrderAtJobRow(
        db.admin,
        s.jobId,
        removeFirst ? [toRemove, toSend] : [toSend, toRemove],
      );

      await expectNoCrash(answers);
      expect(await Promise.all(answers.map(codeOf))).toEqual(
        removeFirst ? ["204", "404 not_found"] : ["201", "204"],
      );
      expect(await working(s.jobId)).toBe(0);
      expect(await jobOf(s.jobId)).toEqual({ status: "new", tech_id: null });
    }
  });
});
