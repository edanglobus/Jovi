// B663 part a: a link for anyone, for the owner: make it, stop it, read who asked, remove one, through
// the real routes on a real Postgres. When it ends and when names go away: supabase/tests/open_links.sql.
// The page: open-link.page.db.test.ts. Two at once: open-links.repo.db.test.ts.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b663.md
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type {
  ApiError,
  JobAsk,
  JobLink,
  MadeJobLink,
  MadeOpenLink,
  OpenLink,
  PermissionKey,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../../../../platform/db";
import { createPostgresRateLimits } from "../../../../platform/rate-limit";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;
let pool: Db;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512552${String(1000 + phoneCount++).padStart(4, "0")}`;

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
  const rateLimits = createPostgresRateLimits({ db: pool, hmacSecret: "open-links-test-secret" });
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

const inShop = (s: Shop, method: string, path: string, more: object = {}, key = randomUUID()) =>
  call(s.owner, method, path, { businessId: s.businessId, ...more }, key);
const make = (s: Shop, jobId: string, { percent = 40, key = randomUUID() } = {}) =>
  inShop(s, "POST", `/v1/jobs/${jobId}/open-link`, { techPercent: percent }, key);
const made = (s: Shop, jobId: string, options: Parameters<typeof make>[2] = {}) =>
  ok<MadeOpenLink>(make(s, jobId, options), 201);
const stop = (s: Shop, jobId: string) => inShop(s, "POST", `/v1/jobs/${jobId}/open-link/stop`);
const list = (s: Shop, jobId: string) =>
  call(s.owner, "GET", `/v1/jobs/${jobId}/asks?businessId=${s.businessId}`);
const listed = (s: Shop, jobId: string) =>
  ok<{ openLink: OpenLink | null; asks: JobAsk[] }>(list(s, jobId));
const names = async (s: Shop, jobId: string) =>
  (await listed(s, jobId)).asks.map((ask) => ask.name);
const remove = (s: Shop, jobId: string, askId: string) =>
  call(s.owner, "DELETE", `/v1/jobs/${jobId}/asks/${askId}?businessId=${s.businessId}`);
const sendPersonal = (s: Shop, jobId: string, phone = nextPhone()) =>
  ok<MadeJobLink>(
    inShop(s, "POST", `/v1/jobs/${jobId}/links`, { name: "Rosa", phone, techPercent: 40 }),
    201,
  );
const openToAnn = (s: Shop, jobId: string, techId: string) =>
  ok(inShop(s, "POST", `/v1/jobs/${jobId}/offers`, { techIds: [techId] }), 201);

const tokenOf = ({ url }: { url: string }) => url.slice(url.lastIndexOf("/") + 1);
const hashOf = (text: string) => createHash("sha256").update(text).digest("hex");

/** One person's browser on a link: it keeps its cookie. */
async function browserAt(link: { url: string }) {
  const app = db.app({ db: pool });
  const path = `/j/${tokenOf(link)}`;
  const first = await app.request(path);
  const cookie = (first.headers.getSetCookie()[0] ?? "").split(";")[0] ?? "";
  const press = (button: string, body = "") =>
    app.request(`${path}/${button}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie },
      body,
    });
  const shown = async () => {
    const response = await app.request(path, { headers: { cookie } });
    return (await response.text())
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&#39;|&rsquo;|’/g, "'")
      .replace(/\s+/g, " ");
  };
  return {
    shown,
    ask: (name: string, phone: string) =>
      press("ask", new URLSearchParams({ name, phone }).toString()),
    withdraw: () => press("withdraw"),
    accept: (digits: string) => press("accept", `digits=${digits}`),
  };
}
/** Opened the link and pressed I want this job. */
async function asked(link: { url: string }, name = "Sam", phone = nextPhone()) {
  const browser = await browserAt(link);
  expect((await browser.ask(name, phone)).status).toBe(303);
  return { ...browser, phone };
}

const linksOf = async (jobId: string) => [
  ...(await db.admin`
    select id, encode(token_hash, 'hex') as hash, end_reason from dispatch.open_links
     where job_id = ${jobId} order by id`),
];
/** This link's token is on a row that has not ended. */
const works = async (link: { url: string }) => {
  const [row] = await db.admin`
    select count(*)::int as n from dispatch.open_links
     where encode(token_hash, 'hex') = ${hashOf(tokenOf(link))} and ended_at is null`;
  return row?.n === 1;
};
const statusOf = async (jobId: string) =>
  (await db.admin`select status from jobs.jobs where id = ${jobId}`)[0]?.status as string;
const passEnd = (jobId: string) =>
  db.admin`update dispatch.open_links set ends_at = now() - interval '1 minute' where job_id = ${jobId}`;
/** A done or canceled job, written straight. */
const close = (jobId: string, status: "done" | "canceled") =>
  db.admin.begin(async (tx) => {
    await tx`set local session_replication_role = replica`;
    await tx`update jobs.jobs set status = ${status} where id = ${jobId}`;
  });
/** Every row a call could have written for the business. */
const written = async ({ businessId }: Shop) => {
  const [row] = await db.admin`
    select (select jsonb_agg(to_jsonb(l) order by l.id) from dispatch.open_links l where business_id = ${businessId}) as links,
           (select jsonb_agg(to_jsonb(k) order by k.id) from dispatch.link_asks k where business_id = ${businessId}) as asks,
           (select count(*)::int from dispatch.job_links where business_id = ${businessId}) as personal,
           (select count(*)::int from dispatch.job_offers where business_id = ${businessId}) as offers,
           (select count(*)::int from identity.outside_techs where business_id = ${businessId}) as people,
           (select count(*)::int from audit.log where business_id = ${businessId}) as audited`;
  return row;
};

describe("make and stop a link for anyone", () => {
  it("Given a job with no tech, when an open link is made, then no phone is asked and the message names no person; the job keeps its status, and the database holds only the hash", async () => {
    const s = await shop();
    const jobId = await newJob(s);

    const link = await made(s, jobId, { percent: 37 });

    const [type] = await db.admin`
      select t.name from jobs.jobs j join jobs.job_types t on t.id = j.job_type_id where j.id = ${jobId}`;
    const typeName = String(type?.name);
    expect(link.url).toMatch(/^https:\/\/api\.jovi\.invalid\/j\/[A-Za-z0-9_-]{43}$/);
    expect(link.openLink).toMatchObject({ state: "open", techPercent: 37, endedAt: null });
    expect(link.message.toLowerCase()).toBe(
      `Hi, I have an open job: ${typeName}, Austin 78702, now.\n\nWant it? Ask here:\n${link.url}`.toLowerCase(),
    );
    expect(await statusOf(jobId)).toBe("new");
    expect(await written(s)).toMatchObject({ asks: null, personal: 0, offers: 0, people: 0 });
    expect(await linksOf(jobId)).toMatchObject([
      { id: link.openLink.id, hash: hashOf(tokenOf(link)), end_reason: null },
    ]);
    const [stored] = await db.admin`
      select (select count(*)::int from dispatch.open_links l where to_jsonb(l)::text like ${`%${tokenOf(link)}%`}) as links,
             (select count(*)::int from platform.idempotency_keys k where to_jsonb(k)::text like ${`%${tokenOf(link)}%`}) as keys`;
    expect(stored).toEqual({ links: 0, keys: 0 });
  });

  it("Given app offers and personal links, when an open link is made, then all stay open", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    await openToAnn(s, jobId, (await techOf(s)).userId);
    await sendPersonal(s, jobId);

    const link = await made(s, jobId);

    const open = await db.admin`
      select (select count(*)::int from dispatch.job_offers where job_id = ${jobId} and answer is null) as offers,
             (select count(*)::int from dispatch.job_links where job_id = ${jobId} and ended_at is null) as links`;
    expect([...open]).toEqual([{ offers: 2, links: 1 }]);
    expect([await works(link), await statusOf(jobId)]).toEqual([true, "offered"]);
  });

  it("Given a taken, done or canceled job, when an open link is asked, then 409 `job_not_open` and nothing is saved", async () => {
    const s = await shop();
    const jobs = { taken: await newJob(s), done: await newJob(s), canceled: await newJob(s) };
    const tech = await techOf(s);
    await ok(inShop(s, "POST", `/v1/jobs/${jobs.taken}/assign`, { techId: tech.userId }));
    await close(jobs.done, "done");
    await close(jobs.canceled, "canceled");

    const answers = [];
    for (const jobId of Object.values(jobs)) answers.push(await codeOf(make(s, jobId)));

    expect(answers).toEqual(Array(3).fill("409 job_not_open"));
    expect(await written(s)).toMatchObject({ links: null });
  });

  it("Given a working open link, when another is asked, then 409 `open_link_exists`; given it was stopped or ran out, then a new one is made", async () => {
    const s = await shop();
    const [stopped, late] = [await newJob(s), await newJob(s)];
    const first = await made(s, stopped);
    await made(s, late);

    const refused = await codeOf(make(s, stopped));
    const stillWorks = await works(first);
    await ok(stop(s, stopped));
    await passEnd(late);
    const next = [await made(s, stopped), await made(s, late)];

    expect([refused, stillWorks]).toEqual(["409 open_link_exists", true]);
    expect(await Promise.all(next.map(works))).toEqual([true, true]);
    expect((await linksOf(stopped)).map((row) => row.end_reason)).toEqual(["stopped", null]);
    expect((await linksOf(late)).map((row) => row.end_reason)).toEqual(["ran_out", null]);
  });

  it("Given a copy of another business's job, when an open link is asked, then 409 `passed_job`", async () => {
    const [sender, receiver] = [await shop(), await shop()];
    const jobId = await newJob(sender);
    const phone = nextPhone();
    const link = await sendPersonal(sender, jobId, phone);
    const browser = await browserAt(link);
    expect((await browser.accept(phone.slice(-4))).status).toBe(303);
    // No route makes the code yet (B725).
    const code = randomBytes(32).toString("base64url");
    await db.admin`
      select dispatch.make_pass_code(l.token_hash, l.cookie_hash, decode(${hashOf(code)}, 'hex'))
        from dispatch.job_links l where l.id = ${link.link.id}`;
    const { job } = await ok<{ job: { id: string } }>(
      inShop(receiver, "POST", "/v1/passed-jobs/take", { code }),
      201,
    );

    const answer = await codeOf(make(receiver, job.id));

    expect(answer).toBe("409 passed_job");
    expect(await written(receiver)).toMatchObject({ links: null });
  });

  it("Given the same `Idempotency-Key` twice, one after the other or at once, when it is sent, then there is one row and only the last link works", async () => {
    const s = await shop();
    const [later, atOnce] = [await newJob(s), await newJob(s)];
    const [key, otherKey] = [randomUUID(), randomUUID()];

    const first = await made(s, later, { key });
    const second = await made(s, later, { key });
    const both = await Promise.all([
      made(s, atOnce, { key: otherKey }),
      made(s, atOnce, { key: otherKey }),
    ]);

    expect([(await linksOf(later)).length, (await linksOf(atOnce)).length]).toEqual([1, 1]);
    expect(second.openLink.id).toBe(first.openLink.id);
    expect([await works(first), await works(second)]).toEqual([false, true]);
    expect((await Promise.all(both.map(works))).sort()).toEqual([false, true]);
  });

  it("Given a repeat of a key whose link is over, or on which somebody asked, when it is sent, then 409 `link_ended` and the link stays as it is", async () => {
    const s = await shop();
    const start = async () => {
      const [jobId, key] = [await newJob(s), randomUUID()];
      return { jobId, key, link: await made(s, jobId, { key }) };
    };
    const [stopped, late, used] = [await start(), await start(), await start()];
    await ok(stop(s, stopped.jobId));
    await passEnd(late.jobId);
    await asked(used.link);
    const before = await written(s);

    const answers = [];
    for (const { jobId, key } of [stopped, late, used]) {
      answers.push(await codeOf(make(s, jobId, { key })));
    }

    expect(answers).toEqual(Array(3).fill("409 link_ended"));
    expect(await written(s)).toEqual(before);
    expect(await works(used.link)).toBe(true);
  });

  it("Given 60 links in a day, personal and open together, when an open one is asked, then 429 and nothing is saved", async () => {
    const s = await shop();
    const [personal, opened, last] = [await newJob(s), await newJob(s), await newJob(s)];
    for (let n = 0; n < 59; n++) await sendPersonal(s, personal);
    await made(s, opened);
    const before = await written(s);

    const refused = await make(s, last);

    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await codeOf(refused)).toBe("429 rate_limited");
    expect(await written(s)).toEqual(before);
  }, 60_000);

  it("Given an open link, when it is stopped, then nobody new can ask, and who asked is still in the list and on their page; stopped again: 200 and nothing is written", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const link = await made(s, jobId);
    const sam = await asked(link, "Sam");
    const late = await browserAt(link);

    const first = await ok<{ openLink: OpenLink }>(stop(s, jobId));
    const refused = await late.ask("Lee", nextPhone());
    const before = await written(s);
    const again = await ok<{ openLink: OpenLink }>(stop(s, jobId));

    expect(first.openLink).toMatchObject({ id: link.openLink.id, state: "stopped" });
    expect(first.openLink).not.toHaveProperty("techPercent");
    expect(refused.status).toBe(410);
    expect(await names(s, jobId)).toEqual(["Sam"]);
    expect(await sam.shown()).toContain("You're on the list, Sam");
    expect(again).toEqual(first);
    expect(await written(s)).toEqual(before);
  });

  it("Given `listJobLinks`, renew or stop of a personal link, when a job has an open link, then their answers are as before", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const personal = await sendPersonal(s, jobId);
    const readLinks = async () =>
      (
        await ok<{ links: JobLink[] }>(
          call(s.owner, "GET", `/v1/jobs/${jobId}/links?businessId=${s.businessId}`),
        )
      ).links;
    const before = await readLinks();

    const open = await made(s, jobId);

    const at = (linkId: string, act: string) =>
      inShop(s, "POST", `/v1/jobs/${jobId}/links/${linkId}/${act}`);
    expect(await readLinks()).toEqual(before);
    expect(await codeOf(at(open.openLink.id, "renew"))).toBe("404 not_found");
    expect(await codeOf(at(open.openLink.id, "stop"))).toBe("404 not_found");
    const renewed = await ok<MadeJobLink>(at(personal.link.id, "renew"), 201);
    const stopped = await ok<{ link: JobLink }>(at(renewed.link.id, "stop"));
    expect(stopped.link).toMatchObject({ techId: personal.link.techId, state: "stopped" });
    expect(await works(open)).toBe(true);
  });
});

describe("who asked", () => {
  it("Given two asks with one phone, when the list is read, then the number is in it once, by the first one; if that one withdraws, by the other", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const link = await made(s, jobId);
    const phone = nextPhone();
    const first = await asked(link, "Sam", phone);
    await asked(link, "Sammy", phone);
    await asked(link, "Lee");

    const before = await names(s, jobId);
    await first.withdraw();
    const after = await listed(s, jobId);

    // Newest first.
    expect(before).toEqual(["Lee", "Sam"]);
    expect(after.asks.map((ask) => ask.name)).toEqual(["Lee", "Sammy"]);
    expect(after.asks[1]).toMatchObject({ phone, who: "new", savedName: null, jobs: 0 });
    expect(after.openLink).toEqual(link.openLink);
  });

  it("Given a removed ask, when the same number asks again on this job, then the list stays without it and the page doesn't tell", async () => {
    const s = await shop();
    const jobId = await newJob(s);
    const link = await made(s, jobId);
    const sam = await asked(link, "Sam");
    const askId = (await listed(s, jobId)).asks[0]?.id as string;

    await ok(remove(s, jobId, askId), 204);
    const repeated = await codeOf(remove(s, jobId, askId));
    const onSameLink = await asked(link, "Sam", sam.phone);
    await ok(stop(s, jobId));
    const onNextLink = await asked(await made(s, jobId), "Sam", sam.phone);

    expect(repeated).toBe("204");
    expect(await names(s, jobId)).toEqual([]);
    for (const page of [sam, onSameLink, onNextLink]) {
      expect(await page.shown()).toContain("You're on the list, Sam");
    }
  });

  it("Given a saved number, when the list is read, then it has the saved name beside the typed one and its jobs; a member's has their name", async () => {
    const s = await shop();
    const tech = await techOf(s);
    const saved = nextPhone();
    const personal = await sendPersonal(s, await newJob(s), saved);
    expect((await (await browserAt(personal)).accept(saved.slice(-4))).status).toBe(303);
    const jobId = await newJob(s);
    const link = await made(s, jobId);

    await asked(link, "Rosie", saved);
    await asked(link, "Annie", tech.phone);
    await asked(link, "Lee");

    const { asks } = await listed(s, jobId);
    const lines = asks.map(({ name, who, savedName, jobs }) => [name, who, savedName, jobs]);
    expect(lines).toEqual([
      ["Lee", "new", null, 0],
      ["Annie", "member", "Ann", 0],
      ["Rosie", "saved", "Rosa", 1],
    ]);
  });
});

/** The four routes, as one caller, on one job and ask of `s`. */
const fourRoutes = async (s: Shop, who: Person, jobId: string, askId: string) => {
  const as = { businessId: s.businessId, owner: who };
  return {
    make: await codeOf(make(as, jobId)),
    list: await codeOf(list(as, jobId)),
    remove: await codeOf(remove(as, jobId, askId)),
    stop: await codeOf(stop(as, jobId)),
  };
};
async function askedOnce() {
  const s = await shop();
  const jobId = await newJob(s);
  await asked(await made(s, jobId));
  return { s, jobId, askId: (await listed(s, jobId)).asks[0]?.id as string };
}
const denied = "403 permission_denied";

describe("permissions of the open link", () => {
  it("Given a tech, when they call any of the four routes, then 403; given `job.assign` without `team.manage` or the other way round, when making, listing or removing, then 403; also with a right taken away after the token was made", async () => {
    const [tech, assigns, manages] = [await askedOnce(), await askedOnce(), await askedOnce()];
    const before = await written(tech.s);

    const techSaid = await fourRoutes(tech.s, await techOf(tech.s), tech.jobId, tech.askId);
    await takeRights(assigns.s, "team.manage");
    await takeRights(manages.s, "job.assign");
    const said = [];
    for (const { s, jobId, askId } of [assigns, manages]) {
      // With the old token, which still holds both rights, and with a new one.
      said.push(await fourRoutes(s, s.owner, jobId, askId));
      said.push(await fourRoutes(s, await freshToken(s.owner), jobId, askId));
    }

    const all = { make: denied, list: denied, remove: denied, stop: denied };
    expect(techSaid).toEqual(all);
    expect(said).toEqual([{ ...all, stop: "200" }, { ...all, stop: "200" }, all, all]);
    expect((await written(tech.s))?.asks).toEqual(before?.asks);
    const [kept] = await db.admin`
      select count(*)::int as n from dispatch.link_asks
       where business_id in (${assigns.s.businessId}, ${manages.s.businessId}) and removed_at is null`;
    expect(kept?.n).toBe(2);
  });

  it("Given an owner of business B, when they use a job or ask of A, with either business id, then 404", async () => {
    const { s: a, jobId, askId } = await askedOnce();
    const b = await shop();
    const ownJob = await newJob(b);
    await made(b, ownJob);
    const before = await written(a);

    const answers = [
      ...Object.values(await fourRoutes(a, b.owner, jobId, askId)),
      ...Object.values(await fourRoutes(b, b.owner, jobId, askId)),
      await codeOf(remove(b, ownJob, askId)),
    ];

    expect(answers).toEqual(Array(9).fill("404 not_found"));
    expect(await written(a)).toEqual(before);
  });
});
