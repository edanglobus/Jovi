// B663 part a: the page of a link for anyone on a real Postgres: open it, ask, withdraw, and what the
// owner then reads. Words, layout and headers are in open-link.page.test.ts, the rules that need no page
// in supabase/tests/open_links.sql, two at once in open-links.repo.db.test.ts.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link/b663.md
import { randomUUID } from "node:crypto";
import type { JobAsk, JobDetail, MadeOpenLink, OpenLink } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../../../../platform/db";
import { createPostgresRateLimits } from "../../../../platform/rate-limit";
import { type Pressed, pressButton, startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;
let pool: Db;
let app: ReturnType<TestDb["app"]>;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
  app = db.app({
    db: pool,
    rateLimits: createPostgresRateLimits({ db: pool, hmacSecret: "open-link-page-test-secret" }),
  });
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512558${String(1000 + phoneCount++).padStart(4, "0")}`;

const call = (bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(method === "POST" ? { "idempotency-key": randomUUID() } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
async function ok<T = unknown>(pending: Response | Promise<Response>, status = 200): Promise<T> {
  const response = await pending;
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json()) as T;
}

/** An owner with a business in Chicago. */
async function shop() {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  await ok(
    call((await db.tokenFor(ownerId)).bearer, "POST", "/v1/businesses", {
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  return { businessId, ownerId, bearer: (await db.tokenFor(ownerId)).bearer };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** A job for now with a customer, notes and a price, at a picked place. */
async function newJob(s: Shop) {
  const [type] = await db.admin`
    select id, name, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "fieldword"]),
  );
  const jobId = randomUUID();
  await ok(
    call(s.bearer, "POST", "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone: nextPhone(),
      customerName: "Grace Kim",
      quotedPriceCents: 18_500,
      notes: "Gate code nine",
      address: "7 Cedar Ct, Dallas",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
    }),
    201,
  );
  await db.admin`
    insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng)
    values (${s.businessId}, ${jobId}, 'Austin', '78702', 30.26, -97.71)`;
  return { jobId, typeName: type?.name as string };
}

/** A business with one job that needs a tech, and its open link. */
async function opened() {
  const s = await shop();
  const job = await newJob(s);
  return { s, ...job, link: await openLinkOf(s, job.jobId) };
}
async function openLinkOf(s: Shop, jobId: string) {
  const { url } = await ok<MadeOpenLink>(
    call(s.bearer, "POST", `/v1/jobs/${jobId}/open-link`, {
      businessId: s.businessId,
      techPercent: 45,
    }),
    201,
  );
  return { token: url.slice(url.lastIndexOf("/") + 1) };
}
type Link = Awaited<ReturnType<typeof openLinkOf>>;

const WANT = "I want this job";
const QUIT = "I don’t want it any more";

/** A phone's browser at this address: it keeps the cookies it is given, as Safari does. */
function browser(ip?: string) {
  const jar = new Map<string, string>();
  const go = async (path: string, init: RequestInit = {}) => {
    const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
    const response = await app.request(path, {
      ...init,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(ip ? { "x-forwarded-for": ip } : {}),
        ...(init.headers as Record<string, string>),
      },
    });
    for (const line of response.headers.getSetCookie()) {
      const [pair = "", ...attributes] = line.split(";");
      const at = pair.indexOf("=");
      if (attributes.some((a) => /^\s*max-age=0$/i.test(a))) jar.delete(pair.slice(0, at));
      else jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const html = await response.text();
    const shown = html
      .replace(/<(style|title|svg)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&#39;|&rsquo;|’/g, "'")
      .replace(/\s+/g, " ");
    return { status: response.status, location: response.headers.get("location"), html, shown };
  };
  const post = (path: string, body: string) =>
    go(path, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
  const open = (link: Link) => go(`/j/${link.token}`);
  return {
    jar,
    go,
    post,
    open,
    /** Sends what a button of an open page would send. */
    send: ({ path, body }: Pressed) => post(path, body.toString()),
    /** Opens the link, fills the form and presses I want this job. */
    async ask(link: Link, phone = nextPhone(), name = "Sam Ortiz") {
      const { html } = await open(link);
      return this.send(pressButton(html, WANT, { name, phone }));
    },
  };
}

const listOf = async (s: Shop, jobId: string) =>
  (
    await ok<{ openLink: OpenLink; asks: JobAsk[] }>(
      call(s.bearer, "GET", `/v1/jobs/${jobId}/asks?businessId=${s.businessId}`),
    )
  ).asks;
const asksSaved = async (jobId: string) =>
  (
    await db.admin`
      select count(*)::int as n from dispatch.link_asks k join dispatch.open_links l on l.id = k.open_link_id
       where l.job_id = ${jobId}`
  )[0]?.n as number;
/** Every row a page could have changed, as text. */
async function everything(s: Shop) {
  const id = s.businessId;
  const [row] = await db.admin`
    select (select jsonb_agg(to_jsonb(l) order by l.id) from dispatch.open_links l where business_id = ${id}) as links,
           (select jsonb_agg(to_jsonb(k) order by k.id) from dispatch.link_asks k where business_id = ${id}) as asks,
           (select jsonb_agg(to_jsonb(j) order by j.id) from jobs.jobs j where business_id = ${id}) as jobs,
           (select count(*) from dispatch.job_links where business_id = ${id}) as personal,
           (select count(*) from dispatch.job_offers where business_id = ${id}) as offers,
           (select count(*) from identity.outside_techs where business_id = ${id}) as people,
           (select count(*) from jobs.job_events where business_id = ${id}) as moves,
           (select count(*) from platform.outbox where business_id = ${id}) as events,
           (select count(*) from messaging.notifications where business_id = ${id}) as notices,
           (select count(*) from audit.log where business_id = ${id}) as audited`;
  return JSON.stringify(row);
}

const PRIVATE = /Grace|Kim|Cedar|Dallas|Gate code|fieldword|185/;
const LISTED = "You're on the list, Sam";

describe("the page of a link for anyone", () => {
  it("Given an open link, when it opens, then it asks for a name and phone, has no Accept, and shows no customer, address, notes or price, and nothing in the database changed", async () => {
    const { s, typeName, link } = await opened();
    const before = await everything(s);

    const { status, html, shown } = await browser().open(link);
    const head = await app.request(`/j/${link.token}`, { method: "HEAD" });

    expect([status, head.status]).toEqual([200, 200]);
    for (const words of ["Lone Star Locks", typeName, "Austin, 78702", "45%", WANT]) {
      expect(shown).toContain(words);
    }
    expect(html).toMatch(/<input\b[^>]*name="name"/);
    expect(html).toMatch(/<input\b[^>]*name="phone"/);
    expect(shown).not.toContain("Accept");
    // The secret token is random and can hold a short number.
    expect(html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
    expect(await everything(s)).toBe(before);
  });

  it("Given I want this job, when it is pressed, then the owner sees the name and number, and the job still needs a tech", async () => {
    const { s, jobId, link } = await opened();
    const phone = nextPhone();
    const sam = browser();

    const pressed = await sam.ask(link, phone);
    const after = await sam.open(link);

    expect([pressed.status, pressed.location]).toEqual([303, `/j/${link.token}`]);
    expect([after.status, after.shown.includes(LISTED)]).toEqual([200, true]);
    expect(after.html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
    expect(await listOf(s, jobId)).toMatchObject([{ name: "Sam Ortiz", phone, who: "new" }]);
    const { job } = await ok<{ job: JobDetail }>(
      call(s.bearer, "GET", `/v1/jobs/${jobId}?businessId=${s.businessId}`),
    );
    expect(job).toMatchObject({ status: "new", openOffers: [] });
    const [row] = await db.admin`select tech_id from jobs.jobs where id = ${jobId}`;
    expect(row?.tech_id).toBeNull();
  });

  it("Given a new, a saved, a member's and a repeated number, when each asks, then the page answers the same, now and when it loads again", async () => {
    const { s, link } = await opened();
    const [fresh, saved] = [nextPhone(), nextPhone()];
    const other = await newJob(s);
    await ok(
      call(s.bearer, "POST", `/v1/jobs/${other.jobId}/links`, {
        businessId: s.businessId,
        name: "Rosa Diaz",
        phone: saved,
        techPercent: 45,
      }),
      201,
    );
    const [owner] = await db.admin`select phone from identity.users where id = ${s.ownerId}`;

    const pages = [];
    for (const phone of [fresh, saved, owner?.phone as string, fresh]) {
      const one = browser();
      pages.push({ now: await one.ask(link, phone), again: await one.open(link) });
    }

    expect(pages[0]?.now.status).toBe(303);
    expect(pages[0]?.again.shown).toContain(LISTED);
    for (const page of pages) expect(page).toEqual(pages[0]);
  });

  it("Given no name, over 60 characters, a web address in it, or a bad phone, when it is sent, then 400 and nothing is saved", async () => {
    const { s, link } = await opened();
    const sam = browser();
    const form = await sam.open(link);
    const before = await everything(s);

    const answers = [];
    for (const [name, phone] of [
      ["", nextPhone()],
      ["a".repeat(61), nextPhone()],
      ["Sam www.keys.com", nextPhone()],
      ["Sam", "555-0134"],
    ] as const) {
      answers.push((await sam.send(pressButton(form.html, WANT, { name, phone }))).status);
    }

    expect(answers).toEqual([400, 400, 400, 400]);
    expect(await everything(s)).toBe(before);
  });

  it("Given a browser that keeps no cookie, when it asks, then nothing is saved and it says to open the link in Safari or Chrome", async () => {
    const { s, link } = await opened();
    const before = await everything(s);

    const { status, shown } = await browser().post(
      `/j/${link.token}/ask`,
      new URLSearchParams({ name: "Sam", phone: nextPhone() }).toString(),
    );

    expect(status).toBe(403);
    expect(shown).toContain("Open this link in Safari or Chrome");
    expect(await everything(s)).toBe(before);
  });

  it("Given too many asks from one IP on one link, when one more comes, then it is refused and nobody is added: 429, and an ask on another link works", async () => {
    const { s, jobId, link } = await opened();
    const other = await openLinkOf(s, (await newJob(s)).jobId);
    const ADDRESS = "198.51.100.7";
    const first = [];
    for (let n = 0; n < 10; n++) first.push((await browser(ADDRESS).ask(link)).status);

    const refused = await browser(ADDRESS).ask(link);
    const saved = await asksSaved(jobId);
    const onOther = await browser(ADDRESS).ask(other);
    const elsewhere = await browser("198.51.100.8").ask(link);

    expect(first).toEqual(Array(10).fill(303));
    expect(refused.status).toBe(429);
    expect(refused.html).toMatch(/^<!doctype html>/i);
    expect(saved).toBe(10);
    expect([onOther.status, elsewhere.status]).toEqual([303, 303]);
  });

  it("Given a typed name with HTML, when the page or the list shows it, then it is plain text", async () => {
    const { s, jobId, link } = await opened();
    const sam = browser();

    await sam.ask(link, nextPhone(), "<b>Sam");
    const { html } = await sam.open(link);

    expect(html).toContain("&lt;b&gt;Sam");
    expect(html).not.toContain("<b>Sam");
    expect((await listOf(s, jobId)).map((ask) => ask.name)).toEqual(["<b>Sam"]);
  });

  it("Given I don't want it any more, when it is pressed, then the owner's list has them no more, and the same press again changes nothing", async () => {
    const { s, jobId, link } = await opened();
    const sam = browser();
    await sam.ask(link);
    const press = pressButton((await sam.open(link)).html, QUIT);

    const pressed = await sam.send(press);
    const list = await listOf(s, jobId);
    const before = await everything(s);
    const again = await sam.send(press);
    const after = await sam.open(link);

    expect([pressed.status, pressed.location]).toEqual([303, `/j/${link.token}`]);
    expect(list).toEqual([]);
    expect([again.status, after.status]).toEqual([200, 200]);
    expect(after.shown).toContain("You're off the list");
    expect(await everything(s)).toBe(before);
  });

  it("Given another browser, when it opens the link, then it sees the form and nothing of who asked", async () => {
    const { link } = await opened();
    const phone = nextPhone();
    await browser().ask(link, phone);

    const { status, html, shown } = await browser().open(link);

    expect(status).toBe(200);
    expect(shown).toContain(WANT);
    expect(html.replaceAll(link.token, "")).not.toMatch(
      new RegExp(`Sam|Ortiz|on the list|${phone.slice(-4)}`),
    );
  });

  it("Given an open link's token at accept, decline, status, give back or close, when it is sent, then nothing changes and no job detail shows", async () => {
    const { s, link } = await opened();
    const phone = nextPhone();
    const sam = browser();
    await sam.ask(link, phone);
    const before = await everything(s);
    const close = "amount=150&method=cash&paid_to=tech&parts=&tax=";
    const seen = "&seen_percent=45&seen_total=15000&seen_keep=6750&seen_move=-8250";

    const answers = [];
    for (const [button, body] of [
      ["accept", `digits=${phone.slice(-4)}`],
      ["decline", ""],
      ["status", "status=on_the_way"],
      ["give-back", "reason=late"],
      ["close/check", close],
      ["close", close + seen],
    ] as const) {
      answers.push(await sam.post(`/j/${link.token}/${button}`, body));
    }
    for (const path of ["give-back", "close"])
      answers.push(await sam.go(`/j/${link.token}/${path}`));

    for (const { status, html } of answers) {
      expect(status).toBeLessThan(500);
      expect(html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
      expect(html).not.toMatch(/<button[^>]*>[^<]*(Accept|On my way|Close job)/);
    }
    expect(await everything(s)).toBe(before);
    expect((await sam.open(link)).shown).toContain(LISTED);
  });
});
