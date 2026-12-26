// B654, B655: the page behind a job's link on a real Postgres: open it, press its buttons, and see
// what the owner sees. Words, layout and headers of every state are in job-link.page.test.ts, the
// rules that need no page in supabase/tests/job_link_page.sql and job_link_details.sql.
// Spec: agent-os/specs/2026-12-25-2200-job-by-link (b654.md, b655.md)
import { createHash, randomUUID } from "node:crypto";
import type { JobDetail, JobLink, MadeJobLink } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import type { Db } from "../../../../platform/db";
import { createLogger } from "../../../../platform/logger";
import { createPostgresRateLimits } from "../../../../platform/rate-limit";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;
let pool: Db;
let app: ReturnType<TestDb["app"]>;
const lines: string[] = [];
const email = createFakeEmailSender();

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
  app = db.app({
    db: pool,
    email,
    rateLimits: createPostgresRateLimits({ db: pool, hmacSecret: "job-link-page-test-secret" }),
    logger: createLogger("debug", {}, (line) => lines.push(line)),
  });
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512556${String(1000 + phoneCount++).padStart(4, "0")}`;
const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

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
  // An email to a customer needs the postal address.
  await db.admin`
    update identity.businesses
       set phone = '+15125550100', address_street = '412 7th St', address_city = 'Austin',
           address_region = 'TX', address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  return { businessId, ownerId, bearer: (await db.tokenFor(ownerId)).bearer };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** A job for now with a customer, notes and a price, or `bare`: only what a job must have. Its address
 * is picked, or typed by hand. */
async function newJob(
  s: Shop,
  { picked = true, bare = false, customerEmail = undefined as string | undefined } = {},
) {
  const [type] = await db.admin`
    select id, name, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "fieldword"]),
  );
  const jobId = randomUUID();
  const customerPhone = nextPhone();
  await ok(
    call(s.bearer, "POST", "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone: customerPhone,
      ...(bare
        ? {}
        : { customerName: "Grace Kim", quotedPriceCents: 18_500, notes: "Gate code nine" }),
      ...(customerEmail ? { customerEmail } : {}),
      address: "7 Cedar Ct, Dallas",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
    }),
    201,
  );
  if (picked) {
    await db.admin`
      insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng)
      values (${s.businessId}, ${jobId}, 'Austin', '78702', 30.26, -97.71)`;
  }
  return { jobId, customerPhone, typeName: type?.name as string };
}

async function send(
  s: Shop,
  jobId: string,
  { name = "Rosa Diaz", phone = nextPhone(), percent = 45 } = {},
) {
  const made = await ok<MadeJobLink>(
    call(s.bearer, "POST", `/v1/jobs/${jobId}/links`, {
      businessId: s.businessId,
      name,
      phone,
      techPercent: percent,
    }),
    201,
  );
  return linkOf(made, phone);
}
const linkOf = (made: MadeJobLink, phone: string) => ({
  id: made.link.id,
  techId: made.link.techId,
  token: made.url.slice(made.url.lastIndexOf("/") + 1),
  phone,
  digits: phone.slice(-4),
});
type Link = ReturnType<typeof linkOf>;

/** A business with one offered job and its link. */
async function offered(options: Parameters<typeof newJob>[1] = {}) {
  const s = await shop();
  const job = await newJob(s, options);
  return { s, ...job, link: await send(s, job.jobId) };
}
const renew = async (s: Shop, jobId: string, link: Link) =>
  linkOf(
    await ok<MadeJobLink>(
      call(s.bearer, "POST", `/v1/jobs/${jobId}/links/${link.id}/renew`, {
        businessId: s.businessId,
      }),
      201,
    ),
    link.phone,
  );

/** A phone's browser: it keeps the cookies it is given, as Safari does. */
function browser() {
  const jar = new Map<string, string>();
  const go = async (path: string, init: RequestInit = {}) => {
    const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
    const response = await app.request(path, {
      ...init,
      headers: { ...(cookie ? { cookie } : {}), ...(init.headers as Record<string, string>) },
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
      .replaceAll("&middot;", "·")
      .replace(/\s+/g, " ");
    return { status: response.status, location: response.headers.get("location"), html, shown };
  };
  const post = (path: string, body: string, headers: Record<string, string> = {}) =>
    go(path, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
      body,
    });
  return {
    jar,
    open: (link: Link) => go(`/j/${link.token}`),
    accept: (link: Link, digits = link.digits, headers = {}) =>
      post(`/j/${link.token}/accept`, `digits=${digits}`, headers),
    decline: (link: Link, headers = {}) => post(`/j/${link.token}/decline`, "", headers),
    move: (link: Link, status: string, headers = {}) =>
      post(`/j/${link.token}/status`, `status=${status}`, headers),
    reasons: (link: Link, init: RequestInit = {}) => go(`/j/${link.token}/give-back`, init),
    giveBack: (link: Link, reason = "late", headers = {}) =>
      post(`/j/${link.token}/give-back`, `reason=${reason}`, headers),
  };
}
/** Opened the link and took the job. */
async function takenBy(link: Link) {
  const phone = browser();
  await phone.open(link);
  expect((await phone.accept(link)).status).toBe(303);
  return phone;
}

const jobOf = async (jobId: string) =>
  (
    await db.admin`select status, tech_id, job_percent::int as percent from jobs.jobs where id = ${jobId}`
  )[0];
const cookieHashOf = async (link: Link) =>
  (
    await db.admin`select encode(cookie_hash, 'hex') as hash from dispatch.job_links where id = ${link.id}`
  )[0]?.hash as string | null;
/** Every row a page could have changed, as text. */
async function everything(s: Shop) {
  const id = s.businessId;
  const [row] = await db.admin`
    select (select jsonb_agg(to_jsonb(l) order by l.id) from dispatch.job_links l where business_id = ${id}) as links,
           (select jsonb_agg(to_jsonb(o) order by o.id) from dispatch.job_offers o where business_id = ${id}) as offers,
           (select jsonb_agg(to_jsonb(j) order by j.id) from jobs.jobs j where business_id = ${id}) as jobs,
           (select jsonb_agg(to_jsonb(h) order by h.id) from dispatch.hand_backs h where business_id = ${id}) as hand_backs,
           (select count(*) from jobs.job_events where business_id = ${id}) as moves,
           (select count(*) from platform.outbox where business_id = ${id}) as events,
           (select count(*) from messaging.notifications where business_id = ${id}) as notices,
           (select count(*) from audit.log where business_id = ${id}) as audited`;
  return JSON.stringify(row);
}
const passEnd = (link: Link) =>
  db.admin`update dispatch.job_links set ends_at = now() - interval '1 minute' where id = ${link.id}`;
const told = async (s: Shop, jobId: string, category = "job_taken") =>
  (
    await db.admin`
      select count(*)::int as n from messaging.notifications
       where job_id = ${jobId} and user_id = ${s.ownerId} and category = ${category}`
  )[0]?.n as number;

/** The job as the owner reads it. */
const seenByOwner = async (s: Shop, jobId: string) =>
  (
    await ok<{ job: JobDetail }>(
      call(s.bearer, "GET", `/v1/jobs/${jobId}?businessId=${s.businessId}`),
    )
  ).job;
const inOffice = (s: Shop, jobId: string, route: string, more: object = {}) =>
  ok(call(s.bearer, "POST", `/v1/jobs/${jobId}/${route}`, { businessId: s.businessId, ...more }));
/** What an owner does that ends the link or its browser, and the status its page then has. */
const officeEnds: [
  name: string,
  status: number,
  act: (s: Shop, jobId: string, link: Link) => Promise<unknown>,
][] = [
  ["takes the job back", 410, (s, jobId) => inOffice(s, jobId, "take-back")],
  [
    "cancels it",
    410,
    (s, jobId) => inOffice(s, jobId, "cancel", { reason: "Customer changed their mind" }),
  ],
  [
    "closes it",
    200,
    (s, jobId) =>
      inOffice(s, jobId, "close", {
        result: "done",
        amountCents: 18_500,
        parts: [],
        paymentMethod: "cash",
      }),
  ],
  ["makes a new link", 410, (s, jobId, link) => renew(s, jobId, link)],
];

const PRIVATE = /Grace|Kim|Cedar|Dallas|Gate code|fieldword|185/;
const YOURS = "It's yours, Rosa";

describe("open", () => {
  it("Given a live link, when it opens, then it shows job type, area, time, length and share, and no customer, address, notes or price", async () => {
    const { typeName, link } = await offered();

    const { status, html, shown } = await browser().open(link);

    expect(status).toBe(200);
    for (const words of [
      "Lone Star Locks",
      "Hi Rosa,",
      typeName,
      "Austin, 78702",
      "Now",
      "about ",
      "45%",
    ]) {
      expect(shown).toContain(words);
    }
    // The secret token is random and can hold a short number.
    expect(html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
  });

  it("Given an address typed by hand, when the link opens, then no area shows, only that the address comes after Accept", async () => {
    const { link } = await offered({ picked: false });

    const { status, html, shown } = await browser().open(link);

    expect(status).toBe(200);
    expect(shown).toMatch(/address after you accept/i);
    expect(html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
  });

  it("Given a link preview robot, when it reads the page, then nothing changes", async () => {
    const { s, link } = await offered();
    const before = await everything(s);

    const statuses = [];
    for (let n = 0; n < 3; n++) statuses.push((await browser().open(link)).status);
    statuses.push((await app.request(`/j/${link.token}`, { method: "HEAD" })).status);

    expect(statuses).toEqual([200, 200, 200, 200]);
    expect(await everything(s)).toBe(before);
  });

  it("Given the page sets its cookie, when it is read, then the database holds only its hash, from Accept on", async () => {
    const { link } = await offered();
    const phone = browser();

    await phone.open(link);
    const onOpen = await cookieHashOf(link);
    const [value] = [...phone.jar.values()];
    await phone.accept(link);

    expect(value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(onOpen).toBeNull();
    expect(await cookieHashOf(link)).toBe(hash(value as string));
    const [row] = await db.admin`
      select count(*)::int as n from dispatch.job_links l where to_jsonb(l)::text like ${`%${value}%`}`;
    expect(row?.n).toBe(0);
  });

  it("Given two jobs open in one browser, when each is accepted, then both pages work side by side", async () => {
    const [first, second] = [await offered(), await offered()];
    const phone = browser();

    for (const { link } of [first, second]) await phone.open(link);
    for (const { link } of [first, second]) await phone.accept(link);

    expect(phone.jar.size).toBe(2);
    expect((await phone.open(first.link)).shown).toContain(YOURS);
    expect((await phone.open(second.link)).shown).toContain(YOURS);
  });

  it("Given an unknown token, when it opens, then 404 and no business name", async () => {
    const { link } = await offered();

    const { status, html } = await browser().open({ ...link, token: "A".repeat(43) });

    expect(status).toBe(404);
    expect(html).toContain("This link does not work");
    expect(html).not.toContain("Lone Star");
  });
});

describe("Accept", () => {
  it("Given a preview robot or another browser opened the link first, when the tech opens it and presses Accept, then the job is theirs", async () => {
    const { jobId, link } = await offered();
    await browser().open(link);
    await browser().open(link);
    const phone = browser();
    await phone.open(link);

    const pressed = await phone.accept(link);
    const after = await phone.open(link);

    expect([pressed.status, pressed.location]).toEqual([303, `/j/${link.token}`]);
    expect(await jobOf(jobId)).toMatchObject({ status: "accepted", tech_id: link.techId });
    expect([after.status, after.shown.includes(YOURS)]).toEqual([200, true]);
  });

  it('Given the right 4 digits, when Accept is pressed, then the job is accepted by that person with that share and the owner gets "job taken"', async () => {
    const { s, jobId, link } = await offered();

    await takenBy(link);

    expect(await jobOf(jobId)).toEqual({ status: "accepted", tech_id: link.techId, percent: 45 });
    expect(await told(s, jobId)).toBe(1);
    // Sent on at once, as after an accept in the app: no event of it waits for the timer.
    const waiting = await db.admin`
      select name from platform.outbox where business_id = ${s.businessId} and state = 'waiting'`;
    expect([...waiting]).toEqual([]);
  });

  it("Given wrong digits, when Accept is pressed, then the page says how many tries are left; after 5 the link stops", async () => {
    const { jobId, link } = await offered();
    const phone = browser();
    await phone.open(link);

    const tries = [];
    for (let n = 0; n < 5; n++) tries.push(await phone.accept(link, "0000"));
    const opened = await phone.open(link);

    expect(tries.map((t) => t.status)).toEqual([422, 422, 422, 422, 410]);
    expect(tries.slice(0, 4).map((t) => /(\d) tr(?:y|ies) left/.exec(t.shown)?.[1])).toEqual([
      "4",
      "3",
      "2",
      "1",
    ]);
    expect(tries[4]?.shown).toContain("Too many wrong numbers.");
    expect(opened.status).toBe(410);
    expect(await jobOf(jobId)).toMatchObject({ status: "new", tech_id: null });
  });

  it("Given digits that are not 4 numbers, no cookie, or a press that another website sent, when a button is pressed, then 400 or 403 and nothing changes", async () => {
    const { s, link } = await offered();
    const phone = browser();
    await phone.open(link);
    const before = await everything(s);

    const statuses = [
      (await phone.accept(link, "12")).status,
      (await phone.accept(link, `${link.digits}&digits=0000`)).status,
      (await browser().accept(link)).status,
      (await phone.accept(link, link.digits, { "sec-fetch-site": "cross-site" })).status,
      (await phone.decline(link, { "sec-fetch-site": "cross-site" })).status,
    ];

    expect(statuses).toEqual([400, 400, 403, 403, 403]);
    expect(await everything(s)).toBe(before);
  });

  it("Given Accept was saved and its answer got lost, when it is pressed again in the same browser, then the job page shows, also with other digits", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    const before = await everything(s);

    const again = [await phone.accept(link), await phone.accept(link, "0000")];

    expect(again.map((a) => [a.status, a.location])).toEqual(
      Array(2).fill([303, `/j/${link.token}`]),
    );
    expect((await phone.open(link)).shown).toContain(YOURS);
    expect(await everything(s)).toBe(before);
  });

  it("Given a link past its end that the timer didn't reach yet, when it opens or Accept is pressed, then it is over and nothing changes", async () => {
    const { s, link } = await offered();
    const phone = browser();
    await phone.open(link);
    await passEnd(link);
    const before = await everything(s);

    const answers = [await phone.accept(link), await phone.open(link)];

    expect(answers.map((a) => a.status)).toEqual([410, 410]);
    for (const { shown } of answers) expect(shown).toContain("This link has ended");
    expect(await everything(s)).toBe(before);
  });

  it("Given an accepted job, when its start time passes, then the page still works", async () => {
    const { jobId, link } = await offered();
    const phone = await takenBy(link);

    await db.admin`update jobs.jobs set scheduled_at = now() - interval '1 day', urgent = false where id = ${jobId}`;
    await db.admin`select dispatch.end_old_links(100)`;

    expect((await phone.open(link)).shown).toContain(YOURS);
  });

  it("Given a closed business, when its link opens or a button is pressed, then the link has ended, with no name, and nothing changes", async () => {
    const { s, link } = await offered();
    const phone = browser();
    await phone.open(link);
    await db.admin`update identity.businesses set deleted_at = now() where id = ${s.businessId}`;
    const before = await everything(s);

    const answers = [await phone.accept(link), await phone.decline(link), await phone.open(link)];

    for (const { status, html } of answers) {
      expect(status).toBe(410);
      expect(html).toContain("This link has ended");
      expect(html).not.toMatch(/Lone Star|Rosa/);
    }
    expect(await everything(s)).toBe(before);
  });
});

describe("Not this time", () => {
  it("Given Not this time, when it is pressed, then the owner sees who said no and the other links still work; pressed again, the page says the same and nothing is written", async () => {
    const { s, jobId, link } = await offered();
    const other = await send(s, jobId, { name: "Sam" });
    const phone = browser();

    const no = await phone.decline(link);
    const before = await everything(s);
    const again = await phone.decline(link);

    for (const { status, shown } of [no, again]) {
      expect(status).toBe(200);
      expect(shown).toContain("You said no to this job");
    }
    expect(await everything(s)).toBe(before);
    const { links } = await ok<{ links: JobLink[] }>(
      call(s.bearer, "GET", `/v1/jobs/${jobId}/links?businessId=${s.businessId}`),
    );
    expect(links.map((l) => [l.name, l.state]).sort()).toEqual([
      ["Rosa Diaz", "said_no"],
      ["Sam", "waiting"],
    ]);
    await takenBy(other);
    expect(await jobOf(jobId)).toMatchObject({ status: "accepted", tech_id: other.techId });
  });

  it("Given an accepted job, when Not this time is pressed in an old tab, then nothing changes and the page shows the job as it is now", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    const before = await everything(s);

    const own = await phone.decline(link);
    const stranger = await browser().decline(link);

    expect([own.status, own.shown.includes(YOURS)]).toEqual([200, true]);
    expect(stranger.status).toBe(403);
    expect(await everything(s)).toBe(before);
  });
});

describe("one browser, new link", () => {
  it("Given an accepted link, when another browser opens it, then it shows no job and no customer detail", async () => {
    const { typeName, link } = await offered();
    await takenBy(link);

    const { status, html, shown } = await browser().open(link);

    expect(status).toBe(403);
    expect(shown).toContain("This job is open somewhere else");
    expect(shown).not.toContain(typeName);
    expect(shown).not.toMatch(/Rosa|Austin|45%/);
    expect(html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
  });

  it("Given New link, when it is made, then the old link and old browser stop, and the new one shows nothing of the job until the right 4 digits tie the new browser", async () => {
    const { s, jobId, typeName, link } = await offered();
    const oldPhone = await takenBy(link);

    const next = await renew(s, jobId, link);
    const old = await oldPhone.open(link);
    const newPhone = browser();
    const locked = await newPhone.open(next);
    const wrong = await newPhone.accept(next, "0000");
    const pressed = await newPhone.accept(next);
    const opened = await newPhone.open(next);

    expect([old.status, locked.status, wrong.status, pressed.status]).toEqual([410, 200, 422, 303]);
    expect(old.shown).toContain("There is a newer one.");
    for (const { shown } of [locked, wrong]) {
      expect(shown).toContain("Open your job");
      expect(shown).not.toContain(typeName);
      expect(shown).not.toMatch(/Rosa|Austin|45%/);
    }
    expect(opened.shown).toContain(YOURS);
    expect((await oldPhone.open(next)).status).toBe(403);
    expect(await jobOf(jobId)).toEqual({ status: "accepted", tech_id: link.techId, percent: 45 });
    expect(await told(s, jobId)).toBe(1);
  });

  it("Given the owner changed the share after Accept, or cleared it, when the page loads or Accept is pressed again, then it shows the percent the job has now, or the one a close would use; before Accept it shows the link's", async () => {
    const { s, jobId, link } = await offered();
    const setPercent = (jobPercent: number | null) =>
      ok(
        call(s.bearer, "PUT", `/v1/jobs/${jobId}/percent`, {
          businessId: s.businessId,
          jobPercent,
        }),
      );
    await setPercent(30);
    const phone = browser();
    expect((await phone.open(link)).shown).toContain("You keep 45%");
    expect((await phone.accept(link)).status).toBe(303);
    expect((await phone.open(link)).shown).toContain("You keep 45%");

    await setPercent(60);
    const changed = await phone.open(link);
    await setPercent(null);
    await db.admin`
      update jobs.job_types set tech_percent = 25
       where id = (select job_type_id from jobs.jobs where id = ${jobId})`;
    const cleared = await phone.open(link);

    expect(changed.shown).toContain("You keep 60%");
    expect(changed.shown).not.toContain("45%");
    expect(cleared.shown).toContain("You keep 25%");
  });

  it("Given the owner takes the job back or cancels it, when the page loads or a button is pressed, then nothing changes and no customer detail shows", async () => {
    const ends = {
      "This job is not yours any more": ["take-back", {}],
      "This job was canceled": ["cancel", { reason: "Customer changed their mind" }],
    } as const;

    for (const [title, [route, more]] of Object.entries(ends)) {
      const { s, jobId, link } = await offered();
      const phone = await takenBy(link);
      const path = `/v1/jobs/${jobId}/${route}`;
      await ok(call(s.bearer, "POST", path, { businessId: s.businessId, ...more }));
      const before = await everything(s);

      const answers = [await phone.accept(link), await phone.decline(link), await phone.open(link)];

      for (const { status, html, shown } of answers) {
        expect([status, shown.includes(title)], title).toEqual([410, true]);
        expect(html.replaceAll(link.token, ""), title).not.toMatch(PRIVATE);
      }
      expect(await everything(s), title).toBe(before);
    }
  });
});

describe("the job (B655)", () => {
  it("Given an accepted job, when its browser opens the link, then it shows the customer's name and phone, address, note, fields, price told and share, and never the email", async () => {
    const { s, jobId, customerPhone, link } = await offered({ customerEmail: "grace@example.com" });
    const phone = await takenBy(link);

    const { status, html, shown } = await phone.open(link);

    expect(status).toBe(200);
    for (const words of [
      YOURS,
      "Grace Kim",
      "7 Cedar Ct, Dallas",
      "Gate code nine",
      "$185.00 told on the phone",
      "You keep 45%, plus parts",
    ]) {
      expect(shown).toContain(words);
    }
    const { customFieldList } = await seenByOwner(s, jobId);
    for (const { label, value } of customFieldList) {
      expect(shown).toContain(`${value} ${label}`);
    }
    expect(html).toContain(`href="tel:${customerPhone}"`);
    expect(html).not.toContain("grace@example.com");
  });

  it("Given a job with no customer name, note, price or area, when it is accepted, moved and given back, then every press is saved and the page shows what there is", async () => {
    const { s, jobId, customerPhone, link } = await offered({ picked: false, bare: true });
    const phone = await takenBy(link);

    const { status, html, shown } = await phone.open(link);
    const left = await phone.move(link, "on_the_way");
    const onTheWay = await jobOf(jobId);
    const given = await phone.giveBack(link);

    expect(status).toBe(200);
    expect(html).toContain(`href="tel:${customerPhone}"`);
    expect(shown).toContain("7 Cedar Ct, Dallas");
    expect(shown).not.toMatch(/· ·|null|undefined|told on the phone/);
    expect([left.status, onTheWay?.status]).toEqual([303, "on_the_way"]);
    expect([given.status, (await seenByOwner(s, jobId)).status]).toEqual([200, "new"]);
  });

  it("Given the owner edits the time, address, note or price, when the page loads again, then it shows the new one", async () => {
    const { s, jobId, link } = await offered();
    const phone = await takenBy(link);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const at = tomorrow.toLocaleTimeString("en-US", {
      timeZone: "America/Chicago",
      hour: "numeric",
      minute: "2-digit",
    });

    await ok(
      call(s.bearer, "PATCH", `/v1/jobs/${jobId}`, {
        businessId: s.businessId,
        scheduledAt: tomorrow.toISOString(),
        urgent: false,
        address: "9 Birch Rd, Dallas",
        notes: "Ring twice\nBlue door",
        quotedPriceCents: 21_050,
        taxBasisPoints: 825,
        allowOverlap: true,
      }),
    );
    const { shown } = await phone.open(link);

    // The formatted time may hold a narrow space; the page's words have plain ones here.
    expect(shown).toContain(`Tomorrow, ${at.replace(/\s/g, " ")}`);
    for (const words of ["9 Birch Rd, Dallas", "Ring twice", "Blue door", "$210.50", "8.25%"]) {
      expect(shown).toContain(words);
    }
    expect(shown).not.toMatch(/Cedar|Gate code|185\.00/);
  });

  it("Given the job is closed, when the page opens, then the customer's details are gone", async () => {
    const { s, jobId, link } = await offered();
    const phone = await takenBy(link);
    const before = await phone.open(link);
    await inOffice(s, jobId, "close", {
      result: "done",
      amountCents: 18_500,
      parts: [],
      paymentMethod: "cash",
    });

    const { status, html, shown } = await phone.open(link);

    expect(before.shown).toContain("Grace Kim");
    expect(status).toBe(200);
    expect(shown).toContain("This job is closed");
    expect(html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
  });
});

describe("on my way, arrived (B655)", () => {
  it("Given an accepted job, when I'm on my way and then I've arrived are pressed, then the owner sees each with the tech's name, and the customer gets the same email as from any tech", async () => {
    const to = `grace-${randomUUID()}@example.com`;
    const { s, jobId, link } = await offered({ customerEmail: to });
    const phone = await takenBy(link);

    const left = await phone.move(link, "on_the_way");
    const onTheWay = await seenByOwner(s, jobId);
    const driving = await phone.open(link);
    await app.outbox.deliverDue();
    const there = await phone.move(link, "arrived");
    const arrived = await seenByOwner(s, jobId);
    const atDoor = await phone.open(link);

    for (const { status, location } of [left, there]) {
      expect([status, location]).toEqual([303, `/j/${link.token}`]);
    }
    expect([onTheWay.status, arrived.status]).toEqual(["on_the_way", "arrived"]);
    expect(arrived.timeline.slice(-2).map((e) => [e.toStatus, e.byName])).toEqual([
      ["on_the_way", "Rosa Diaz"],
      ["arrived", "Rosa Diaz"],
    ]);
    expect(driving.shown).toContain("On your way, Rosa");
    expect(atDoor.shown).toContain("You've arrived, Rosa");
    const emails = email.sent.filter((one) => one.to === to);
    expect(emails.map((one) => one.subject)).toEqual([
      "Rosa Diaz from Lone Star Locks is on the way",
    ]);
  });

  it("Given a status pressed twice, or an old tab, when the second arrives, then nothing changes and the page shows the job as it is", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    const fresh = await everything(s);

    const early = await phone.move(link, "arrived");
    const afterEarly = await everything(s);
    await phone.move(link, "on_the_way");
    const once = await everything(s);
    const again = await phone.move(link, "on_the_way");
    const twice = await everything(s);
    await phone.move(link, "arrived");
    const atDoor = await everything(s);
    const late = await phone.move(link, "on_the_way");

    expect([early, again, late].map(({ status }) => status)).toEqual([303, 303, 303]);
    expect(afterEarly).toBe(fresh);
    expect(once).not.toBe(fresh);
    expect(twice).toBe(once);
    expect(await everything(s)).toBe(atDoor);
    expect((await phone.open(link)).shown).toContain("You've arrived, Rosa");
  });

  it("Given a status that is not one of the two, none, or two values, when it is posted, then 400 and nothing changes", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    const before = await everything(s);

    const answers = [];
    for (const status of ["done", "", "on_the_way&status=arrived"]) {
      answers.push(await phone.move(link, status));
    }

    expect(answers.map(({ status }) => status)).toEqual([400, 400, 400]);
    expect(await everything(s)).toBe(before);
  });
});

describe("give back (B655)", () => {
  it("Given a reason, when the job is given back, then it needs a tech again and the owner gets the notice and reads the reason in the words the tech picked; this link can't take it again", async () => {
    const { s, jobId, link } = await offered();
    const phone = await takenBy(link);
    await phone.move(link, "on_the_way");

    const given = await phone.giveBack(link, "no_part");
    // Sent on at once, as after a hand back in the app: no event of it waits for the timer.
    const waiting = await db.admin`
      select name from platform.outbox
       where business_id = ${s.businessId} and state = 'waiting' and name <> 'JobMovedOnTheWay'`;
    const job = await seenByOwner(s, jobId);
    const after = [await phone.open(link), await phone.accept(link)];

    expect([given.status, given.shown.includes("You gave this job back")]).toEqual([200, true]);
    expect([...waiting]).toEqual([]);
    expect([job.status, job.techId, job.givenBack?.techName]).toEqual(["new", null, "Rosa Diaz"]);
    expect(job.givenBack?.reason.replaceAll("’", "'")).toBe("I don't have the part or tool");
    expect(await told(s, jobId, "job_handed_back")).toBe(1);
    expect(after.map(({ status }) => status)).toEqual([410, 410]);
    for (const { html } of [given, ...after]) {
      expect(html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
    }
    expect((await seenByOwner(s, jobId)).status).toBe("new");
  });

  it("Given the reasons are opened, when the page is asked for, also by a robot, then nothing changes", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    const before = await everything(s);

    const answers = [
      await phone.reasons(link),
      await phone.reasons(link, { method: "HEAD" }),
      await browser().reasons(link),
    ];

    expect(answers.map(({ status }) => status)).toEqual([200, 200, 403]);
    expect(answers[0]?.shown).toContain("Give the job back?");
    expect(await everything(s)).toBe(before);
  });

  it("Given no reason, an unknown one, or two, when Give it back is pressed, then 400 and nothing changes", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    const before = await everything(s);

    const answers = [];
    for (const reason of ["", "bored", "late&reason=other"]) {
      answers.push(await phone.giveBack(link, reason));
    }

    expect(answers.map(({ status }) => status)).toEqual([400, 400, 400]);
    expect(await everything(s)).toBe(before);
  });

  it("Given the tech has arrived, when the reasons are opened or Give it back is pressed, then 409, the page says to call, and nothing changes", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    await phone.move(link, "on_the_way");
    await phone.move(link, "arrived");
    const before = await everything(s);

    const answers = [await phone.reasons(link), await phone.giveBack(link)];

    for (const { status, shown } of answers) {
      expect(status).toBe(409);
      expect(shown).toContain("Can't finish? Call Lone Star Locks");
    }
    expect(await everything(s)).toBe(before);
  });

  it("Given a job was given back and the answer got lost, when it is pressed again, then the page says it was given back and nothing is written", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    // The first answer never came, so the browser still has its cookie.
    const cookies = [...phone.jar];
    await phone.giveBack(link);
    for (const [name, value] of cookies) phone.jar.set(name, value);
    const before = await everything(s);

    const again = [await phone.giveBack(link), await browser().giveBack(link, "other")];

    for (const { status, shown } of again) {
      expect([status, shown.includes("You gave this job back")]).toEqual([200, true]);
    }
    expect(await everything(s)).toBe(before);
  });

  it("Given a job with its own percent, when it is given back on the page, then the job has what it had before Accept", async () => {
    const { s, jobId, link } = await offered();
    await ok(
      call(s.bearer, "PUT", `/v1/jobs/${jobId}/percent`, {
        businessId: s.businessId,
        jobPercent: 30,
      }),
    );
    const phone = await takenBy(link);
    const during = await jobOf(jobId);

    await phone.giveBack(link);

    expect(during?.percent).toBe(45);
    expect(await jobOf(jobId)).toEqual({ status: "new", tech_id: null, percent: 30 });
  });
});

describe("only this browser (B655)", () => {
  it("Given another browser, no cookie, or an unknown token, when a status or give back is pressed, then 403 or 404, nothing changes and no customer detail shows", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    const other = browser();
    // Another browser with a cookie of its own for this link.
    for (const name of phone.jar.keys()) other.jar.set(name, "B".repeat(43));
    const unknown = { ...link, token: "A".repeat(43) };
    const before = await everything(s);

    const answers = [];
    for (const [who, where] of [
      [other, link],
      [browser(), link],
      [phone, unknown],
    ] as const) {
      answers.push(await who.move(where, "on_the_way"), await who.giveBack(where));
    }

    expect(answers.map(({ status }) => status)).toEqual([403, 403, 403, 403, 404, 404]);
    for (const { html } of answers) {
      expect(html).toMatch(/This job is open somewhere else|This link does not work/);
      expect(html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
    }
    expect(await everything(s)).toBe(before);
  });

  it("Given a link that waits for digits, when a status or give back is posted, then nothing changes and the digits show", async () => {
    const { s, link } = await offered();
    const phone = browser();
    await phone.open(link);
    const before = await everything(s);

    const answers = [await phone.move(link, "on_the_way"), await phone.giveBack(link)];

    for (const { status, html, shown } of answers) {
      expect([status, shown.includes("Last 4 digits of your phone")]).toEqual([200, true]);
      expect(html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
    }
    expect(await everything(s)).toBe(before);
  });

  it.each(officeEnds)(
    "Given the owner %s, when a status or give back is pressed, then nothing changes and no customer detail shows",
    async (_name, status, act) => {
      const { s, jobId, link } = await offered();
      const phone = await takenBy(link);
      const cookies = [...phone.jar];
      await act(s, jobId, link);
      const before = await everything(s);

      const answers = [];
      for (const press of [
        () => phone.move(link, "on_the_way"),
        () => phone.giveBack(link),
        () => phone.reasons(link),
      ]) {
        for (const [name, value] of cookies) phone.jar.set(name, value);
        answers.push(await press());
      }

      for (const answer of answers) {
        expect(answer.status).toBe(status);
        expect(answer.html.replaceAll(link.token, "")).not.toMatch(PRIVATE);
      }
      expect(await everything(s)).toBe(before);
    },
  );

  it("Given a press that another website sent, when it arrives, then 403 and nothing changes, for both", async () => {
    const { s, link } = await offered();
    const phone = await takenBy(link);
    const before = await everything(s);
    const headers = { "sec-fetch-site": "cross-site" };

    const answers = [
      await phone.move(link, "on_the_way", headers),
      await phone.giveBack(link, "late", headers),
    ];

    for (const { status, shown } of answers) {
      expect(status).toBe(403);
      expect(shown).toContain("This press came from another website.");
    }
    expect(await everything(s)).toBe(before);
  });
});

describe("logs", () => {
  it("Given any page, when it answers, then no log has the token, cookie, reason or customer", async () => {
    const { link, customerPhone } = await offered();
    lines.length = 0;

    const phone = browser();
    await phone.open(link);
    const [cookie] = [...phone.jar.values()];
    await phone.accept(link, "0000");
    await phone.accept(link);
    await phone.open(link);
    await phone.move(link, "on_the_way");
    await phone.reasons(link);
    await phone.giveBack(link, "not_my_work");

    const written = lines.join("\n");
    expect(written).toContain("/j/:token/status");
    expect(written).toContain("/j/:token/give-back");
    expect(cookie).toBeTruthy();
    for (const secret of [
      link.token,
      hash(link.token),
      cookie,
      hash(cookie as string),
      link.phone,
      customerPhone,
      "Grace",
      "Cedar",
      "Gate code",
      "not_my_work",
      "my kind of work",
    ]) {
      expect(written).not.toContain(secret);
    }
  });
});
