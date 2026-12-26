// B653: send a job by link, through the real routes on a real Postgres.
// Rules that need no route are in supabase/tests/job_links.sql.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b653.md
import { createHash, randomUUID } from "node:crypto";
import type { ApiError, JobLink, MadeJobLink, PermissionKey } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../../../../platform/db";
import { createPostgresRateLimits } from "../../../../platform/rate-limit";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;
let pool: Db;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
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

const call = (who: Person, method: string, path: string, body?: unknown, key = randomUUID()) =>
  who.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(method === "POST" ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function ok<T = unknown>(pending: Response | Promise<Response>, status = 200): Promise<T> {
  const response = await pending;
  expect(response.status, await response.clone().text()).toBe(status);
  return (status === 204 ? undefined : await response.json()) as T;
}
/** The status and the error's code, like "409 job_not_open"; only the status when it worked. */
async function codeOf(pending: Response | Promise<Response>) {
  const response = await pending;
  if (response.ok) return `${response.status}`;
  return `${response.status} ${((await response.json()) as ApiError).error.code}`;
}

async function person(): Promise<Person> {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  const { bearer } = await db.tokenFor(userId);
  const rateLimits = createPostgresRateLimits({ db: pool, hmacSecret: "job-links-test-secret" });
  return { userId, phone, bearer, app: db.app({ db: pool, rateLimits }) };
}
const freshToken = async (who: Person): Promise<Person> => ({
  ...who,
  bearer: (await db.tokenFor(who.userId)).bearer,
});

/** An owner with a business in Chicago. */
async function shop() {
  const founder = await person();
  const businessId = randomUUID();
  const body = {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  };
  await ok(call(founder, "POST", "/v1/businesses", body), 201);
  return { businessId, owner: await freshToken(founder) };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** A tech who joined by invite. */
async function techOf({ businessId, owner }: Shop) {
  const joiner = await person();
  const invite = { businessId, phone: joiner.phone, name: "Ann" };
  const { token } = await ok<{ token: string }>(call(owner, "POST", "/v1/invites", invite), 201);
  await ok(call(joiner, "POST", "/v1/invites/join", { token }));
  return freshToken(joiner);
}

/** Takes rights from the owner's role. Without a new token: the old one still holds them. */
const takeRights = ({ businessId }: Shop, ...keys: PermissionKey[]) => db.admin`
  update identity.role_permissions set deleted_at = now()
   where business_id = ${businessId} and permission_key = any (${keys})
     and role_id in (select id from identity.roles where business_id = ${businessId} and key = 'owner')`;

/** A job for now, at a picked place. */
async function newJob(s: Shop) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  const body = {
    id: jobId,
    businessId: s.businessId,
    phone: nextPhone(),
    customerName: "Grace Kim",
    address: "7 Cedar Ct, Austin",
    jobTypeId: type?.id,
    urgent: true,
    quotedPriceCents: 18_500,
    customFields,
  };
  await ok(call(s.owner, "POST", "/v1/jobs", body), 201);
  await db.admin`
    insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng)
    values (${s.businessId}, ${jobId}, 'Austin', '78702', 30.26, -97.71)`;
  return jobId;
}

type Who = { techId: string } | { name: string; phone: string };
const newName = () => ({ name: "Rosa", phone: nextPhone() });
const links = (jobId: string) => `/v1/jobs/${jobId}/links`;

const send = (s: Shop, jobId: string, who: Who | object, percent = 40, key = randomUUID()) =>
  call(
    s.owner,
    "POST",
    links(jobId),
    { businessId: s.businessId, ...who, techPercent: percent },
    key,
  );
const sent = (s: Shop, jobId: string, who: Who, percent = 40, key = randomUUID()) =>
  ok<MadeJobLink>(send(s, jobId, who, percent, key), 201);
const renew = (s: Shop, jobId: string, linkId: string, key = randomUUID()) =>
  call(s.owner, "POST", `${links(jobId)}/${linkId}/renew`, { businessId: s.businessId }, key);
const stop = (s: Shop, jobId: string, linkId: string) =>
  call(s.owner, "POST", `${links(jobId)}/${linkId}/stop`, { businessId: s.businessId });
const list = (s: Shop, jobId: string, who = s.owner) =>
  call(who, "GET", `${links(jobId)}?businessId=${s.businessId}`);
const listed = async (s: Shop, jobId: string) =>
  (await ok<{ links: JobLink[] }>(list(s, jobId))).links;

const tokenOf = (made: MadeJobLink) => made.url.slice(made.url.lastIndexOf("/") + 1);
const hashOf = (made: MadeJobLink) => createHash("sha256").update(tokenOf(made)).digest("hex");

const rowsOf = async (jobId: string) => [
  ...(await db.admin<
    {
      id: string;
      tech_id: string;
      offer_id: string;
      percent: number;
      hash: string;
      end_reason: string | null;
      cookie: boolean;
      wrong_tries: number;
    }[]
  >`
    select id, tech_id, offer_id, tech_percent::int as percent, encode(token_hash, 'hex') as hash,
           end_reason, cookie_hash is not null as cookie, wrong_tries::int as wrong_tries
      from dispatch.job_links where job_id = ${jobId} order by created_at, id`),
];
/** The link this url opens works: its hash is on a row that has not ended. */
const works = async (made: MadeJobLink) => {
  const [row] = await db.admin`
    select count(*)::int as n from dispatch.job_links
     where encode(token_hash, 'hex') = ${hashOf(made)} and ended_at is null`;
  return row?.n === 1;
};
const statusOf = async (jobId: string) =>
  (await db.admin`select status from jobs.jobs where id = ${jobId}`)[0]?.status as string;
const offersOf = async (jobId: string) =>
  [
    ...(await db.admin`
      select tech_id, answer from dispatch.job_offers where job_id = ${jobId} order by sent_at, id`),
  ].map((o) => o.answer as string | null);
const counts = async ({ businessId }: Shop) => {
  const [row] = await db.admin`
    select (select count(*)::int from identity.outside_techs where business_id = ${businessId}) as people,
           (select count(*)::int from dispatch.job_links where business_id = ${businessId}) as links,
           (select count(*)::int from dispatch.job_offers where business_id = ${businessId}) as offers`;
  return row;
};
/** As B654 will leave it: the person's offer accepted and the job theirs. */
async function take(jobId: string, linkId: string) {
  await db.admin`
    update dispatch.job_offers set answer = 'accepted', answered_at = now()
     where id = (select offer_id from dispatch.job_links where id = ${linkId})`;
  await db.admin`
    update jobs.jobs set status = 'accepted', accepted_at = now(),
           tech_id = (select tech_id from dispatch.job_links where id = ${linkId})
     where id = ${jobId}`;
}
/** A done or canceled job, written straight. */
const close = (jobId: string, status: "done" | "canceled") =>
  db.admin.begin(async (tx) => {
    await tx`set local session_replication_role = replica`;
    await tx`update jobs.jobs set status = ${status} where id = ${jobId}`;
  });

describe("send a job by link", () => {
  it("Given a job with no tech, when it is sent to a new name and phone, then the person is saved, the link comes back once, the database holds only its hash, and the job is offered and waits for an answer", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const who = newName();

    const made = await sent(s, jobId, who);

    expect(made.url).toMatch(/^https:\/\/api\.jovi\.invalid\/j\/[A-Za-z0-9_-]{43}$/);
    expect(made.link).toMatchObject({ name: "Rosa", phone: who.phone, state: "waiting" });
    expect(await rowsOf(jobId)).toMatchObject([{ hash: hashOf(made), end_reason: null }]);
    const [stored] = await db.admin`
      select (select count(*)::int from dispatch.job_links l where to_jsonb(l)::text like ${`%${tokenOf(made)}%`}) as links,
             (select count(*)::int from platform.idempotency_keys k where to_jsonb(k)::text like ${`%${tokenOf(made)}%`}) as keys`;
    expect(stored).toEqual({ links: 0, keys: 0 });
    expect(await counts(s)).toEqual({ people: 1, links: 1, offers: 1 });
    expect([await statusOf(jobId), await offersOf(jobId)]).toEqual(["offered", [null]]);
  });

  it("Given a saved person, by id or by typed phone with another name, when the job is sent, then no second person is made, the saved name stays and the share is their last share", async () => {
    const s = await shop();
    const who = newName();
    const first = await sent(s, await newJob(s), who, 40);

    const byPhone = await sent(s, await newJob(s), { name: "Rosita", phone: who.phone }, 55);
    const byId = await sent(s, await newJob(s), { techId: first.link.techId }, 60);

    expect([byPhone.link.techId, byId.link.techId]).toEqual([first.link.techId, first.link.techId]);
    expect([byPhone.link.name, byId.link.name]).toEqual(["Rosa", "Rosa"]);
    const saved = await db.admin`
      select name, tech_percent::int as percent from identity.outside_techs where business_id = ${s.businessId}`;
    expect([...saved]).toEqual([{ name: "Rosa", percent: 60 }]);
  });

  it("Given the message, when it is read, then it has job type, city and ZIP, time and link, and no customer, street, price or share", async () => {
    const s = await shop();
    const jobId = await newJob(s);

    const made = await sent(s, jobId, newName(), 37);

    const [type] = await db.admin`
      select t.name from jobs.jobs j join jobs.job_types t on t.id = j.job_type_id where j.id = ${jobId}`;
    expect(made.message.toLowerCase()).toContain(String(type?.name).toLowerCase());
    expect(made.message).toContain("Austin 78702");
    expect(made.message).toContain("now");
    expect(made.message).toContain(`See it and accept here:\n${made.url}`);
    const rest = made.message.replace(made.url, "").replace("78702", "");
    expect(rest).not.toMatch(/Grace|Kim|Cedar|185|\$|37|%/);
  });

  it("Given the phone of an active member, typed or saved, when the job is sent, then 409 `already_member` and nothing is saved", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const saved = await sent(s, await newJob(s), newName());
    const tech = await techOf(s);
    await db.admin`update identity.outside_techs set phone = ${tech.phone} where user_id = ${saved.link.techId}`;
    const before = await counts(s);

    const answers = [
      await codeOf(send(s, jobId, { name: "Ann", phone: tech.phone })),
      await codeOf(send(s, jobId, { techId: saved.link.techId })),
    ];

    expect(answers).toEqual(["409 already_member", "409 already_member"]);
    expect(await counts(s)).toEqual(before);
    expect(await statusOf(jobId)).toBe("new");
  });

  it("Given a done, canceled or taken job, when it is sent to a new person, then 409 `job_not_open`, and no person is saved", async () => {
    const s = await shop();
    const jobs = { done: await newJob(s), canceled: await newJob(s), taken: await newJob(s) };
    const made = await sent(s, jobs.taken, newName());
    await take(jobs.taken, made.link.id);
    await close(jobs.done, "done");
    await close(jobs.canceled, "canceled");
    const before = await counts(s);

    const answers = [];
    for (const jobId of Object.values(jobs)) answers.push(await codeOf(send(s, jobId, newName())));

    expect(answers).toEqual(Array(3).fill("409 job_not_open"));
    expect(await counts(s)).toEqual(before);
  });

  it("Given the same `Idempotency-Key` twice, one after the other or at once, when it is sent, then there is one link row and only the last answer's link works", async () => {
    const s = await shop();
    const [later, atOnce] = [await newJob(s), await newJob(s)];
    const [who, other] = [newName(), newName()];
    const [key, otherKey] = [randomUUID(), randomUUID()];

    const first = await sent(s, later, who, 40, key);
    const second = await sent(s, later, who, 40, key);
    const both = await Promise.all([
      sent(s, atOnce, other, 40, otherKey),
      sent(s, atOnce, other, 40, otherKey),
    ]);

    expect([await rowsOf(later), await rowsOf(atOnce)].map((rows) => rows.length)).toEqual([1, 1]);
    expect(second.link.id).toBe(first.link.id);
    expect([await works(first), await works(second)]).toEqual([false, true]);
    expect((await Promise.all(both.map(works))).sort()).toEqual([false, true]);
  });

  it("Given a repeat of a key whose link was accepted, stopped, ran out or was replaced, when it is sent, then 409 `link_ended` and the newer link still works", async () => {
    const s = await shop();
    const made = async () => {
      const [jobId, who, key] = [await newJob(s), newName(), randomUUID()];
      const first = await sent(s, jobId, who, 40, key);
      return { jobId, who, key, first };
    };
    const accepted = await made();
    await take(accepted.jobId, accepted.first.link.id);
    const stopped = await made();
    await ok(stop(s, stopped.jobId, stopped.first.link.id));
    const ranOut = await made();
    await db.admin`update dispatch.job_links set ends_at = now() - interval '1 minute' where id = ${ranOut.first.link.id}`;
    await db.admin`select dispatch.end_old_links(100)`;
    const replaced = await made();
    const newer = await sent(s, replaced.jobId, replaced.who);

    const answers = [];
    for (const one of [accepted, stopped, ranOut, replaced]) {
      answers.push(await codeOf(send(s, one.jobId, one.who, 40, one.key)));
    }

    expect(answers).toEqual(Array(4).fill("409 link_ended"));
    expect(await works(newer)).toBe(true);
  });

  it("Given 60 links in a day, when one more is asked, then 429 with `Retry-After` and nothing is saved, not the person either; a repeat, a new link and a refused send don't count", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const tech = await techOf(s);
    const [who, key] = [newName(), randomUUID()];
    const first = await sent(s, jobId, who, 40, key);
    await sent(s, jobId, who, 40, key);
    await ok(renew(s, jobId, first.link.id), 201);
    expect(await codeOf(send(s, jobId, { name: "Ann", phone: tech.phone }))).toBe(
      "409 already_member",
    );
    for (let i = 1; i < 60; i++) await sent(s, jobId, newName());
    const before = await counts(s);

    const refused = await send(s, jobId, newName());

    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await codeOf(refused)).toBe("429 rate_limited");
    expect(await counts(s)).toEqual(before);
  }, 60_000);

  it("Given a person with a waiting link for the job, when it is sent to them again with another share, then the old link stops and the new one has the new share", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const who = newName();
    const old = await sent(s, jobId, who, 40);

    const next = await sent(s, jobId, who, 55);

    expect([await works(old), await works(next)]).toEqual([false, true]);
    expect((await rowsOf(jobId)).map((row) => row.percent)).toEqual([40, 55]);
  });

  it("Given a link that was stopped, ran out, was given back or got a no, when the same job is sent to the same person, then only the new link works", async () => {
    const s = await shop();
    const ends = {
      stopped: async (jobId: string, linkId: string) => {
        await ok(stop(s, jobId, linkId));
      },
      ran_out: async (_jobId: string, linkId: string) => {
        await db.admin`update dispatch.job_links set ends_at = now() - interval '1 minute' where id = ${linkId}`;
        await db.admin`select dispatch.end_old_links(100)`;
      },
      given_back: async (jobId: string, linkId: string) => {
        await take(jobId, linkId);
        await db.admin`
          update dispatch.job_offers set answer = 'handed_back', answered_at = now()
           where id = (select offer_id from dispatch.job_links where id = ${linkId})`;
        await db.admin`
          select jobs.take_back(id, tech_id, array['accepted']) from jobs.jobs where id = ${jobId}`;
      },
      said_no: async (_jobId: string, linkId: string) => {
        await db.admin`
          update dispatch.job_offers set answer = 'declined', answered_at = now()
           where id = (select offer_id from dispatch.job_links where id = ${linkId})`;
      },
    };

    for (const [reason, end] of Object.entries(ends)) {
      const [jobId, who] = [await newJob(s), newName()];
      const old = await sent(s, jobId, who);
      await end(jobId, old.link.id);

      const next = await sent(s, jobId, who);

      expect([await works(old), await works(next)], reason).toEqual([false, true]);
      expect((await rowsOf(jobId))[0]?.end_reason, reason).toBe(reason);
      expect([await statusOf(jobId), await offersOf(jobId)], reason).toEqual(["offered", [null]]);
    }
  });

  it("Given app offers and links to several people, when a job is sent to one more, then all stay open", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const tech = await techOf(s);
    await ok(
      call(s.owner, "POST", `/v1/jobs/${jobId}/offers`, {
        businessId: s.businessId,
        techIds: [tech.userId],
      }),
      201,
    );
    const first = await sent(s, jobId, newName());

    const second = await sent(s, jobId, newName());

    expect([await works(first), await works(second)]).toEqual([true, true]);
    expect(await offersOf(jobId)).toEqual([null, null, null]);
    const detail = await ok<{ job: { openOffers: unknown[] } }>(
      call(s.owner, "GET", `/v1/jobs/${jobId}?businessId=${s.businessId}`),
    );
    expect(detail.job.openOffers).toHaveLength(3);
  });

  it("Given both `techId` and a name, or neither, when it is sent, then 400", async () => {
    const s = await shop();
    const jobId = await newJob(s);

    const answers = [
      await codeOf(send(s, jobId, { techId: randomUUID(), ...newName() })),
      await codeOf(send(s, jobId, {})),
    ];

    expect(answers).toEqual(["400 validation_failed", "400 validation_failed"]);
  });
});

describe("list, new link, stop", () => {
  it("Given links of a job, when the list is read, then each person is in it once, by the newest link, with name, state, made and ends, and never the link, hash or share", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const who = newName();
    await sent(s, jobId, who, 40);
    const other = await sent(s, jobId, { name: "Sam", phone: nextPhone() });
    const newest = await sent(s, jobId, who, 55);

    const answer = await ok<{ links: JobLink[] }>(list(s, jobId));

    expect(answer.links.map((l) => [l.id, l.name, l.state])).toEqual([
      [newest.link.id, "Rosa", "waiting"],
      [other.link.id, "Sam", "waiting"],
    ]);
    expect(Object.keys(answer.links[0] as JobLink).sort()).toEqual(
      ["endedAt", "endsAt", "id", "madeAt", "name", "phone", "state", "techId"].sort(),
    );
    expect(JSON.stringify(answer)).not.toMatch(
      new RegExp(`${tokenOf(newest)}|${hashOf(newest)}|/j/|[Pp]ercent`),
    );
  });

  it("Given `job.assign` without `team.manage`, when the list is read, then `phone` is null", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await sent(s, jobId, newName());
    await takeRights(s, "team.manage");

    const rows = await listed(s, jobId);

    expect(rows).toMatchObject([{ name: "Rosa", phone: null }]);
  });

  it("Given a waiting link, when a new link is made, then the old one stops, and share, offer and job status stay; it ends by the rule from now", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const old = await sent(s, jobId, newName(), 45);
    await db.admin`update dispatch.job_links set ends_at = now() + interval '5 minutes' where id = ${old.link.id}`;

    const next = await ok<MadeJobLink>(renew(s, jobId, old.link.id), 201);

    expect([await works(old), await works(next)]).toEqual([false, true]);
    const [first, second] = await rowsOf(jobId);
    expect(first?.end_reason).toBe("replaced");
    expect([second?.offer_id, second?.percent]).toEqual([first?.offer_id, 45]);
    expect(await statusOf(jobId)).toBe("offered");
    const fromNow = Date.parse(next.link.endsAt as string) - Date.parse(next.link.madeAt);
    expect(fromNow).toBe(2 * 3_600_000);
    expect(next.message).toContain("See it and accept here:");
  });

  it("Given a new link asked twice with one key, then there is one new row and only the second url works; once it is stopped, the same key is 409 `link_ended`", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const old = await sent(s, jobId, newName());
    const key = randomUUID();

    const first = await ok<MadeJobLink>(renew(s, jobId, old.link.id, key), 201);
    const second = await ok<MadeJobLink>(renew(s, jobId, old.link.id, key), 201);
    const working = [await works(old), await works(first), await works(second)];
    await ok(stop(s, jobId, second.link.id));
    const ended = await codeOf(renew(s, jobId, old.link.id, key));

    expect(second.link.id).toBe(first.link.id);
    expect(await rowsOf(jobId)).toHaveLength(2);
    expect(working).toEqual([false, false, true]);
    expect(ended).toBe("409 link_ended");
    expect(await works(second)).toBe(false);
  });

  it("Given an accepted, on the way or arrived job of theirs, when a new link is made, then the old one stops, the job keeps its status, no browser is tied and tries are 0", async () => {
    const s = await shop();
    const steps = { accepted: [], on_the_way: ["on_the_way"], arrived: ["on_the_way", "arrived"] };

    for (const [status, path] of Object.entries(steps)) {
      const jobId = await newJob(s);
      const old = await sent(s, jobId, newName());
      await take(jobId, old.link.id);
      for (const step of path)
        await db.admin`update jobs.jobs set status = ${step} where id = ${jobId}`;
      await db.admin`
        update dispatch.job_links set cookie_hash = sha256('browser'), wrong_tries = 3 where id = ${old.link.id}`;

      const next = await ok<MadeJobLink>(renew(s, jobId, old.link.id), 201);

      expect([await works(old), await works(next)], status).toEqual([false, true]);
      expect((await rowsOf(jobId))[1], status).toMatchObject({ cookie: false, wrong_tries: 0 });
      expect(next.link, status).toMatchObject({ state: "accepted", endsAt: null });
      expect(await statusOf(jobId), status).toBe(status);
      expect(next.message, status).toContain("Open it here:");
    }
  });

  it("Given a done or canceled job, someone else's job, or a link that is over, when a new link is asked, then 409 `job_closed`, `link_not_theirs`, `link_ended`", async () => {
    const s = await shop();
    const made = async () => {
      const jobId = await newJob(s);
      return { jobId, linkId: (await sent(s, jobId, newName())).link.id };
    };
    const done = await made();
    await take(done.jobId, done.linkId);
    await close(done.jobId, "done");
    const canceled = await made();
    await ok(
      call(s.owner, "POST", `/v1/jobs/${canceled.jobId}/cancel`, {
        businessId: s.businessId,
        reason: "Customer changed their mind",
      }),
    );
    const others = await made();
    const winner = await sent(s, others.jobId, newName());
    await take(others.jobId, winner.link.id);
    const over = await made();
    await ok(stop(s, over.jobId, over.linkId));

    const answers = [];
    for (const one of [done, canceled, others, over]) {
      answers.push(await codeOf(renew(s, one.jobId, one.linkId)));
    }

    expect(answers).toEqual([
      "409 job_closed",
      "409 job_closed",
      "409 link_not_theirs",
      "409 link_ended",
    ]);
  });

  it("Given a waiting link, when it is stopped, then it is over, its offer closes, other links still work, and with no one left the job is new again", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const first = await sent(s, jobId, newName());
    const second = await sent(s, jobId, newName());

    const stopped = await ok<{ link: JobLink }>(stop(s, jobId, first.link.id));
    const between = [await works(second), await statusOf(jobId), await offersOf(jobId)];
    await ok(stop(s, jobId, second.link.id));

    expect(stopped.link).toMatchObject({ id: first.link.id, state: "stopped" });
    expect(stopped.link.endedAt).not.toBeNull();
    expect(await works(first)).toBe(false);
    expect(between).toEqual([true, "offered", ["taken", null]]);
    expect(await statusOf(jobId)).toBe("new");
  });

  it("Given a link that is over, when it is stopped again, then 200 with the same link and nothing is written; an accepted one is 409 `already_taken`", async () => {
    const s = await shop();
    const [jobId, takenJob] = [await newJob(s), await newJob(s)];
    const over = await sent(s, jobId, newName());
    const first = await ok<{ link: JobLink }>(stop(s, jobId, over.link.id));
    const taken = await sent(s, takenJob, newName());
    await take(takenJob, taken.link.id);
    const written = async () => [
      ...(await db.admin`
          select id, updated_at::text from dispatch.job_links where business_id = ${s.businessId} order by id`),
      ...(await db.admin`select count(*)::int as n from audit.log`),
    ];
    const before = await written();

    const again = await ok<{ link: JobLink }>(stop(s, jobId, over.link.id));
    const accepted = await codeOf(stop(s, takenJob, taken.link.id));

    expect(again).toEqual(first);
    expect(accepted).toBe("409 already_taken");
    expect(await written()).toEqual(before);
  });

  it("Given a link that a newer one took the place of, when it is stopped or renewed, then 404", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const who = newName();
    const old = await sent(s, jobId, who);
    const next = await sent(s, jobId, who);

    const answers = [
      await codeOf(stop(s, jobId, old.link.id)),
      await codeOf(renew(s, jobId, old.link.id)),
    ];

    expect(answers).toEqual(["404 not_found", "404 not_found"]);
    expect(await works(next)).toBe(true);
  });
});

/** The four routes, as one caller, on one job and link of `s`. */
const fourRoutes = async (s: Shop, who: Person, jobId: string, linkId: string) => {
  const as = { businessId: s.businessId, owner: who };
  return [
    await codeOf(send(as, jobId, newName())),
    await codeOf(list(as, jobId)),
    await codeOf(renew(as, jobId, linkId)),
    await codeOf(stop(as, jobId, linkId)),
  ];
};
async function sentOnce() {
  const s = await shop();
  const jobId = await newJob(s);
  const [who, key] = [newName(), randomUUID()];
  const made = await sent(s, jobId, who, 40, key);
  return { s, jobId, who, key, linkId: made.link.id };
}

describe("permissions", () => {
  it("Given a tech, when they call any of the four routes, then 403", async () => {
    const { s, jobId, linkId } = await sentOnce();
    const tech = await techOf(s);

    const answers = await fourRoutes(s, tech, jobId, linkId);

    expect(answers).toEqual(Array(4).fill("403 permission_denied"));
  });

  it("Given `job.assign` without `team.manage`, or the other way round, when a job is sent, then 403", async () => {
    const [first, second] = [await sentOnce(), await sentOnce()];
    await takeRights(first.s, "team.manage");
    await takeRights(second.s, "job.assign");
    const before = [await counts(first.s), await counts(second.s)];

    const answers = [];
    for (const { s, jobId } of [first, second]) {
      // With the old token and with a new one.
      answers.push(await codeOf(send(s, jobId, newName())));
      const fresh = { ...s, owner: await freshToken(s.owner) };
      answers.push(await codeOf(send(fresh, jobId, newName())));
    }

    expect(answers).toEqual(Array(4).fill("403 permission_denied"));
    expect([await counts(first.s), await counts(second.s)]).toEqual(before);
  });

  // B654: the page shows the share, so a new link needs both rights, live.
  it("Given `job.assign` without `team.manage`, or the other way round, when a new link is asked or repeated, then 403", async () => {
    const [first, second] = [await sentOnce(), await sentOnce()];
    const keys = [randomUUID(), randomUUID()];
    await ok(renew(first.s, first.jobId, first.linkId, keys[0]), 201);
    await ok(renew(second.s, second.jobId, second.linkId, keys[1]), 201);
    const before = [await rowsOf(first.jobId), await rowsOf(second.jobId)];
    await takeRights(first.s, "team.manage");
    await takeRights(second.s, "job.assign");

    const answers = [];
    for (const [i, { s, jobId, linkId }] of [first, second].entries()) {
      const newest = before[i]?.at(-1)?.id as string;
      // The tokens still hold both rights: only the database knows better.
      answers.push(await codeOf(renew(s, jobId, newest)));
      answers.push(await codeOf(renew(s, jobId, linkId, keys[i])));
    }

    expect(answers).toEqual(Array(4).fill("403 permission_denied"));
    expect([await rowsOf(first.jobId), await rowsOf(second.jobId)]).toEqual(before);
  });

  it("Given `job.assign` without `team.manage`, or the other way round, when a new link is asked or repeated, then 403, also when only the caller's token lacks one", async () => {
    for (const right of ["team.manage", "job.assign"] as const) {
      const { s, jobId, linkId } = await sentOnce();
      // They hold both in a second business, so only a check for this one refuses.
      const other = {
        id: randomUUID(),
        name: "Second Shop",
        timeZone: "America/Chicago",
        tradePack: "locksmith",
      };
      await ok(call(s.owner, "POST", "/v1/businesses", other), 201);
      await takeRights(s, right);
      const lacking = { ...s, owner: await freshToken(s.owner) };
      // Given back after the token was made: the database would say yes.
      await db.admin`
        update identity.role_permissions set deleted_at = null
         where business_id = ${s.businessId} and permission_key = ${right}`;
      const before = await rowsOf(jobId);

      expect(await codeOf(renew(lacking, jobId, linkId)), right).toBe("403 permission_denied");
      expect(await rowsOf(jobId)).toEqual(before);
      await ok(renew(s, jobId, linkId), 201);
    }
  });

  it("Given a right taken away after the token was made, when any route is called, or a send is repeated, then 403", async () => {
    const { s, jobId, who, key, linkId } = await sentOnce();
    await takeRights(s, "job.assign", "team.manage");

    const answers = [
      ...(await fourRoutes(s, s.owner, jobId, linkId)),
      await codeOf(send(s, jobId, who, 40, key)),
    ];

    expect(answers).toEqual(Array(5).fill("403 permission_denied"));
  });

  it("Given an owner of business B, when they use a job, link or outside tech of A, with either business id, then 404", async () => {
    const { s: a, jobId, linkId } = await sentOnce();
    const techId = (await rowsOf(jobId))[0]?.tech_id as string;
    const b = await shop();
    const ownJob = await newJob(b);
    const asB = { businessId: a.businessId, owner: b.owner };
    const before = await counts(a);

    const answers = [
      ...(await fourRoutes(a, b.owner, jobId, linkId)),
      ...(await fourRoutes(b, b.owner, jobId, linkId)),
      await codeOf(send(asB, ownJob, newName())),
      await codeOf(send(b, ownJob, { techId })),
    ];

    expect(answers).toEqual(Array(10).fill("404 not_found"));
    expect(await counts(a)).toEqual(before);
  });
});
