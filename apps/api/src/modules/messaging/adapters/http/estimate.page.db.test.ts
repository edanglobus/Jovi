// B333 and B517 on a real database, through the routes: a send emails the link, the page shows the
// frozen version, the answer decides it and tells the office and the tech, and the email limits.
// The vendors are fakes. The page's look and headers are in estimate.page.test.ts, the rights in
// supabase/tests/estimate_approve_page.sql, the daily cap in platform/email-cap.db.test.ts.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page, and for a corrected email (B533)
// agent-os/specs/2026-12-23-2046-estimate-link-email, for one that failed or is resent (B532)
// agent-os/specs/2026-12-23-2155-estimate-email-failed, for one that waits for the next day (B525)
// agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
import { createHash, randomUUID } from "node:crypto";
import type { ApiError, Estimate, ListedNotification, NotificationSetting } from "@jovi/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createFakeEmailSender,
  type EmailMessage,
  EmailSendFailed,
} from "../../../../integrations/email";
import { createFakePushSender } from "../../../../integrations/push";
import { createLogger } from "../../../../platform/logger";
import { createPostgresRateLimits } from "../../../../platform/rate-limit";
import {
  expectNoCrash,
  inOrderAtJobRow,
  inOrderAtRow,
  recordQueries,
  startTestDb,
  type TestDb,
  untilWaiting,
} from "../../../../platform/testing";
import { makeEstimateToken } from "../../index";

const SECRET = "test-email-link-secret-0123456789abcdef";
const SARAH = "sarah.miller@example.com";

let db: TestDb;
// One pool for everyone: a pool per person runs Postgres out of connections in a file this long.
let pool: ReturnType<TestDb["openDb"]>;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(6);
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

// The outbox and the queue claim any business's due row, and the day's email count is one for everyone.
beforeEach(async () => {
  await db.admin`update platform.outbox set state = 'delivered' where state = 'waiting'`;
  await db.admin`update platform.queue set state = 'done', done_at = now() where state = 'waiting'`;
  await db.admin`delete from platform.rate_limit_counters`;
});

function makeWorld(database = pool) {
  const email = createFakeEmailSender();
  const push = createFakePushSender();
  const lines: string[] = [];
  const provider = { down: false, refuses: false, quota: false };
  const app = db.app({
    db: database,
    email: {
      send: async (message: EmailMessage) => {
        if (provider.down) throw new EmailSendFailed("unavailable", 503);
        if (provider.refuses) throw new EmailSendFailed("rejected", 422);
        if (provider.quota) throw new EmailSendFailed("quota", 429);
        return email.send(message);
      },
    },
    push,
    emailLinks: { secret: SECRET, publicApiUrl: "https://api.example.com" },
    // The real store: the email limits count inside the send's own transaction.
    rateLimits: createPostgresRateLimits({ db: pool, hmacSecret: "estimate-page-test-secret" }),
    logger: createLogger("debug", {}, (line) => lines.push(line)),
  });
  const mails = () => email.sent.filter((m) => m.subject.startsWith("Your estimate from"));
  return { app, email, push, lines, provider, mails };
}
type World = ReturnType<typeof makeWorld>;

let phoneCount = 0;
const nextPhone = () => `+1512559${String(1000 + phoneCount++).padStart(4, "0")}`;

interface Person {
  userId: string;
  bearer: string;
}

async function expectStatus(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);
  return response;
}

const callAs = (
  world: World,
  who: Person,
  method: string,
  path: string,
  body?: unknown,
  key: string = randomUUID(),
) =>
  world.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(method === "POST" ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** Bright Home Services with a phone and an address, its owner Olive and one tech, Ann. */
async function shop(world: World) {
  const ownerId = await db.signUp(nextPhone());
  const first = { userId: ownerId, bearer: (await db.tokenFor(ownerId)).bearer };
  const businessId = randomUUID();
  await expectStatus(
    await callAs(world, first, "POST", "/v1/businesses", {
      id: businessId,
      name: "Bright Home Services",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  await db.admin`
    update identity.businesses
       set phone = '+15125550100', address_street = '100 Congress Ave', address_city = 'Austin',
           address_region = 'TX', address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  const olive = { userId: ownerId, bearer: (await db.tokenFor(ownerId)).bearer };

  const phone = nextPhone();
  const techId = await db.signUp(phone);
  const invited = await expectStatus(
    await callAs(world, olive, "POST", "/v1/invites", { businessId, phone, name: "Ann" }),
    201,
  );
  const { token } = (await invited.json()) as { token: string };
  const joining = { userId: techId, bearer: (await db.tokenFor(techId)).bearer };
  await expectStatus(await callAs(world, joining, "POST", "/v1/invites/join", { token }), 200);
  const ann = { userId: techId, bearer: (await db.tokenFor(techId)).bearer };
  return { businessId, olive, ann, world };
}
type Shop = Awaited<ReturnType<typeof shop>>;

const jobTypeOf = async (s: Shop) =>
  (
    await db.admin`
      select id from jobs.job_types where business_id = ${s.businessId} and fields = '[]'::jsonb
       order by sort limit 1`
  )[0]?.id as string;

/**
 * A new customer each time, unless `phone` names one; many customers may share one `email`.
 * `typedEmail` is saved by the route itself, as when the owner types it on the job.
 */
async function newJob(
  s: Shop,
  {
    email = SARAH,
    phone = nextPhone(),
    tech,
    typedEmail,
  }: { email?: string; phone?: string; tech?: Person; typedEmail?: string } = {},
) {
  const jobId = randomUUID();
  await expectStatus(
    await callAs(s.world, s.olive, "POST", "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone,
      customerName: "Sarah Miller",
      address: "12 Oak St, Austin",
      jobTypeId: await jobTypeOf(s),
      customFields: {},
      quotedPriceCents: 13_000,
      allowOpenJob: true,
      ...(typedEmail ? { customerEmail: typedEmail } : {}),
    }),
    201,
  );
  if (!typedEmail) {
    await db.admin`
      update customers.customers set email = ${email}
       where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  }
  if (tech) {
    const body = { businessId: s.businessId, techId: tech.userId, allowOverlap: true };
    await expectStatus(
      await callAs(s.world, s.olive, "POST", `/v1/jobs/${jobId}/assign`, body),
      200,
    );
  }
  return jobId;
}

const LINES = [
  { text: "Rekey cylinder", quantity: 2, unitCents: 4500 },
  { text: "Smart lock", quantity: 1, unitCents: 24_900 },
  { text: "Install labor", quantity: 1, unitCents: 9500 },
];

async function estimateOf(response: Response, status = 200): Promise<Estimate> {
  await expectStatus(response, status);
  return ((await response.json()) as { estimate: Estimate }).estimate;
}

/** A draft of $469.81. */
const draftFor = async (s: Shop, jobId: string) =>
  estimateOf(
    await callAs(s.world, s.olive, "POST", `/v1/jobs/${jobId}/estimates`, {
      businessId: s.businessId,
      lines: LINES,
      taxBasisPoints: 825,
      note: "Old locks taken away.",
    }),
    201,
  );
const send = (s: Shop, id: string, who: Person = s.olive, key?: string) =>
  callAs(s.world, who, "POST", `/v1/estimates/${id}/send`, { businessId: s.businessId }, key);
const revise = async (s: Shop, id: string) =>
  estimateOf(
    await callAs(s.world, s.olive, "POST", `/v1/estimates/${id}/revise`, {
      businessId: s.businessId,
    }),
    201,
  );
const byHand = (s: Shop, id: string, decision: "approved" | "declined", who: Person = s.olive) =>
  callAs(s.world, who, "POST", `/v1/estimates/${id}/decide`, {
    businessId: s.businessId,
    decision,
    how: "phone",
    totalCents: 46_981,
  });

async function sentFor(s: Shop, jobId: string) {
  const draft = await draftFor(s, jobId);
  return estimateOf(await send(s, draft.id));
}

/** A job with a sent estimate and the link its customer got. */
async function sent(s: Shop, options: Parameters<typeof newJob>[1] = {}) {
  const jobId = await newJob(s, options);
  const estimate = await sentFor(s, jobId);
  return { jobId, estimate, path: linkIn(s.world) };
}

/** The path of the link in the newest estimate email. */
function linkIn(world: World) {
  const text = world.mails().at(-1)?.text ?? "";
  const path = /https:\/\/api\.example\.com(\/e\/[A-Za-z0-9._-]+)/.exec(text)?.[1];
  expect(path, "the estimate email has a link").toBeDefined();
  return path as string;
}
/** A link we make ourselves, for a version that was never emailed. */
const pathTo = (s: Shop, estimateId: string) =>
  `/e/${makeEstimateToken(SECRET, s.businessId, estimateId)}`;

const press = (world: World, path: string, decision: string) =>
  world.app.request(path, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `decision=${decision}`,
  });
const read = async (response: Response) => ({
  status: response.status,
  html: await response.text(),
});

const rowOf = async (id: string) => {
  const [row] = await db.admin`
    select status, decided_how, decided_by from jobs.estimates where id = ${id}`;
  return row;
};
const quotedPrice = async (jobId: string) =>
  (await db.admin`select quoted_price_cents from jobs.jobs where id = ${jobId}`)[0]
    ?.quoted_price_cents;
const events = async (s: Shop, name: string) =>
  db.admin`
    select state, payload from platform.outbox
     where business_id = ${s.businessId} and name = ${name} order by created_at`;

/** Everything an open page could have changed, as text. */
async function everything(s: Shop) {
  const id = s.businessId;
  const [row] = await db.admin`
    select (select jsonb_agg(to_jsonb(e) order by e.id) from jobs.estimates e where business_id = ${id}) as estimates,
           (select jsonb_agg(to_jsonb(j) order by j.id) from jobs.jobs j where business_id = ${id}) as jobs,
           (select count(*) from platform.outbox where business_id = ${id}) as events,
           (select count(*) from messaging.notifications where business_id = ${id}) as notices`;
  return JSON.stringify(row);
}

/** Changes a frozen estimate's times, as if they passed. */
async function shiftTimes(id: string, columns: string[], days: number) {
  await db.admin.begin(async (tx) => {
    await tx`set local session_replication_role = replica`;
    for (const column of columns) {
      await tx.unsafe(
        `update jobs.estimates set ${column} = ${column} - interval '${days} days' where id = '${id}'`,
      );
    }
  });
}
const expire = (id: string) => shiftTimes(id, ["sent_at", "valid_until"], 40);

const cancel = async (s: Shop, jobId: string) => {
  const body = { businessId: s.businessId, reason: "Changed mind" };
  await expectStatus(await callAs(s.world, s.olive, "POST", `/v1/jobs/${jobId}/cancel`, body), 200);
};
async function closeDone(s: Shop, jobId: string, more: object = {}, closer = s.ann) {
  for (const status of ["on_the_way", "arrived"]) {
    const body = { businessId: s.businessId, status };
    await expectStatus(await callAs(s.world, s.ann, "POST", `/v1/jobs/${jobId}/status`, body), 200);
  }
  const body = {
    businessId: s.businessId,
    result: "done",
    amountCents: 46_981,
    parts: [],
    paymentMethod: "cash",
    ...more,
  };
  await expectStatus(await callAs(s.world, closer, "POST", `/v1/jobs/${jobId}/close`, body), 200);
}
async function erase(s: Shop, jobId: string) {
  const [job] = await db.admin`select customer_id from jobs.jobs where id = ${jobId}`;
  const path = `/v1/customers/${job?.customer_id}/erase`;
  await expectStatus(
    await callAs(s.world, s.olive, "POST", path, { businessId: s.businessId }),
    200,
  );
}

const LINK_BAD = "This link does not work";

describe("estimate email: sending", () => {
  it("Given a draft with lines and a customer email, when it is sent, then one email goes to the customer in the business's name with a link that opens this version", async () => {
    const world = makeWorld();
    const s = await shop(world);

    const { path } = await sent(s);

    expect(world.mails()).toHaveLength(1);
    expect(world.mails()[0]).toMatchObject({
      to: SARAH,
      senderName: "Bright Home Services",
      subject: "Your estimate from Bright Home Services: $469.81",
    });
    const page = await read(await world.app.request(path));
    expect(page.status).toBe(200);
    for (const words of ["E-1001", "Sarah Miller", "$469.81", "Rekey cylinder", "Austin, TX"]) {
      expect(page.html).toContain(words);
    }
  });

  it("Given a business with no postal address, when an estimate is sent, then it answers 422 no_business_address, stays a draft and the version before it stays sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const first = await sentFor(s, await newJob(s));
    const next = await revise(s, first.id);
    await db.admin`
      update identity.businesses
         set address_street = null, address_city = null, address_region = null,
             address_postal_code = null, address_country = null
       where id = ${s.businessId}`;

    const response = await expectStatus(await send(s, next.id), 422);

    expect(((await response.json()) as ApiError).error.code).toBe("no_business_address");
    expect((await rowOf(next.id))?.status).toBe("draft");
    expect((await rowOf(first.id))?.status).toBe("sent");
    expect(await events(s, "EstimateSent")).toHaveLength(1);
  });

  it("Given an estimate approved by hand from a draft, when it is saved, then no email goes out", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await newJob(s);
    const draft = await draftFor(s, jobId);

    await expectStatus(await byHand(s, draft.id, "approved"), 200);
    await world.app.outbox.deliverDue();
    const afterHand = world.email.sent.length;

    // A real send in the same business does email, so the silence above is the draft's.
    await sent(s);
    expect([afterHand, world.mails().length]).toEqual([0, 1]);
  });

  it.each(["decided", "replaced", "expired", "job closed", "erased", "no email"])(
    "Given an estimate that was decided, replaced or expired, whose job closed, or whose customer was erased or has no email now (%s), when its event runs, then nothing is sent and the event is done",
    async (change) => {
      const world = makeWorld();
      const s = await shop(world);
      const jobId = await newJob(s);
      const draft = await draftFor(s, jobId);
      world.provider.down = true;
      await expectStatus(await send(s, draft.id), 200);
      const tried = (await events(s, "EstimateSent"))[0]?.state;
      if (change === "decided") await expectStatus(await byHand(s, draft.id, "approved"), 200);
      if (change === "replaced") {
        await db.admin`update jobs.estimates set status = 'replaced' where id = ${draft.id}`;
      }
      if (change === "expired") await expire(draft.id);
      if (change === "job closed" || change === "erased") await cancel(s, jobId);
      if (change === "erased") await erase(s, jobId);
      if (change === "no email") {
        await db.admin`
          update customers.customers set email = null
           where id = (select customer_id from jobs.jobs where id = ${jobId})`;
      }
      world.provider.down = false;

      await db.admin`
        update platform.outbox set next_try_at = now() - interval '1 second' where state = 'waiting'`;
      await world.app.outbox.deliverDue();

      // It waited for its second try, and that try sent nothing.
      expect(tried).toBe("waiting");
      expect(world.mails()).toEqual([]);
      expect((await events(s, "EstimateSent"))[0]?.state).toBe("delivered");
    },
  );
});

describe("estimate page on real rows", () => {
  it("Given an open estimate, when its link is opened many times, then the estimate, the job, the outbox and the notifications do not change", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { path } = await sent(s);
    const before = await everything(s);

    for (let n = 0; n < 5; n++) expect((await world.app.request(path)).status).toBe(200);

    expect(await everything(s)).toBe(before);
  });

  it('Given an open estimate, when Approve is pressed, then it answers 200 "Estimate approved", the estimate is approved by `email_link` and the job\'s quoted price is its subtotal', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate, path } = await sent(s);

    const page = await read(await press(world, path, "approved"));

    expect(page.status).toBe(200);
    expect(page.html).toContain("Estimate approved");
    expect(await rowOf(estimate.id)).toEqual({
      status: "approved",
      decided_how: "email_link",
      decided_by: null,
    });
    expect(await quotedPrice(jobId)).toBe(43_400);
  });

  it('Given an open estimate, when Decline is pressed, then it answers 200 "Estimate declined" and the job\'s quoted price does not change', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate, path } = await sent(s);

    const page = await read(await press(world, path, "declined"));

    expect(page.status).toBe(200);
    expect(page.html).toContain("Estimate declined");
    expect((await rowOf(estimate.id))?.status).toBe("declined");
    expect(await quotedPrice(jobId)).toBe(13_000);
  });

  it("Given Approve pressed twice at once, when both run, then both answer 200, with one decision, one event and one set of notices", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, path } = await sent(s);

    const answers = await Promise.all([
      press(world, path, "approved"),
      press(world, path, "approved"),
    ]);

    expect(answers.map((response) => response.status)).toEqual([200, 200]);
    expect(await events(s, "EstimateDecided")).toHaveLength(1);
    const notices = await db.admin`
      select user_id from messaging.notifications
       where job_id = ${jobId} and category = 'estimate_approved'`;
    expect(notices.map((row) => row.user_id)).toEqual([s.olive.userId]);
  });

  it('Given a declined estimate, when Approve is posted, then it answers 409 with "Estimate declined" and nothing changes; and the other way round', async () => {
    const world = makeWorld();
    const s = await shop(world);
    for (const [first, second] of [
      ["declined", "approved"],
      ["approved", "declined"],
    ] as const) {
      const { path } = await sent(s);
      expect((await press(world, path, first)).status).toBe(200);
      const before = await everything(s);

      const page = await read(await press(world, path, second));

      expect(page.status).toBe(409);
      expect(page.html).toContain(`Estimate ${first}`);
      expect(await everything(s)).toBe(before);
    }
  });

  it.each([
    ["a new version is sent", 410],
    ["the estimate expires", 410],
    ["the owner declines it by hand", 409],
    ["the owner approves it by hand", 200],
    ["the job is canceled", 410],
  ])(
    "Given a page left open, when %s before the press, then the page shows how it stands now and nothing changes",
    async (change, status) => {
      const world = makeWorld();
      const s = await shop(world);
      const { jobId, estimate, path } = await sent(s);
      expect((await world.app.request(path)).status).toBe(200);
      if (change.includes("new version")) {
        await expectStatus(await send(s, (await revise(s, estimate.id)).id), 200);
      }
      if (change.includes("expires")) await expire(estimate.id);
      if (change.includes("declines"))
        await expectStatus(await byHand(s, estimate.id, "declined"), 200);
      if (change.includes("approves"))
        await expectStatus(await byHand(s, estimate.id, "approved"), 200);
      if (change.includes("canceled")) await cancel(s, jobId);
      const before = await everything(s);

      const page = await read(await press(world, path, "approved"));

      expect(page.status).toBe(status);
      expect(page.html).not.toMatch(/<button\b/i);
      expect(await everything(s)).toBe(before);
    },
  );

  it("Given a version 1 link after version 2 was sent, when version 1 is approved, then it answers 410 and version 2 stays sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate, path } = await sent(s);
    const second = await revise(s, estimate.id);
    await expectStatus(await send(s, second.id), 200);

    const page = await read(await press(world, path, "approved"));

    expect(page.status).toBe(410);
    expect(linkIn(world)).not.toBe(path);
    expect((await rowOf(second.id))?.status).toBe("sent");
    expect(await quotedPrice(jobId)).toBe(13_000);
  });

  it("Given an approved estimate whose job is done, when its link is opened within 30 days of the decision, then it still shows; over 30 days it answers 410", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate, path } = await sent(s, { tech: s.ann });
    expect((await press(world, path, "approved")).status).toBe(200);
    await closeDone(s, jobId);
    await shiftTimes(estimate.id, ["decided_at"], 29);

    const within = await read(await world.app.request(path));
    await shiftTimes(estimate.id, ["decided_at"], 2);
    const over = await read(await world.app.request(path));

    expect(within.status).toBe(200);
    expect(within.html).toContain("$469.81");
    expect(over.status).toBe(410);
    expect(over.html).not.toMatch(/\$|Sarah|Rekey/);
  });

  it("Given an erased customer, when their link is posted, then it answers 404 and nothing changes", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, path } = await sent(s);
    await cancel(s, jobId);
    await erase(s, jobId);
    const before = await everything(s);

    const pages = [
      await read(await world.app.request(path)),
      await read(await press(world, path, "approved")),
    ];

    for (const { status, html } of pages) {
      expect(status).toBe(404);
      expect(html).toContain(LINK_BAD);
      expect(html).not.toContain("Bright Home Services");
    }
    expect(await everything(s)).toBe(before);
  });

  it("Given a link of a draft, or of another business's estimate, when it is opened, then it answers 404", async () => {
    const world = makeWorld();
    const [s, other] = [await shop(world), await shop(world)];
    const draft = await draftFor(s, await newJob(s));
    const { estimate } = await sent(s);

    const pages = [
      await read(await world.app.request(pathTo(s, draft.id))),
      await read(await world.app.request(pathTo(other, estimate.id))),
      await read(await press(world, pathTo(other, estimate.id), "approved")),
    ];

    for (const { status, html } of pages) {
      expect(status).toBe(404);
      expect(html).toContain(LINK_BAD);
    }
    expect((await rowOf(estimate.id))?.status).toBe("sent");
  });
});

describe("estimate answer notices", () => {
  const noticesOf = async (s: Shop, who: Person) => {
    const response = await expectStatus(
      await callAs(s.world, who, "GET", `/v1/notifications?businessId=${s.businessId}`),
      200,
    );
    const { items } = (await response.json()) as { items: ListedNotification[] };
    return items.filter((n) => n.category.startsWith("estimate_"));
  };
  const pushesTo = (s: Shop, who: Person) =>
    s.world.push.sent.filter((p) => p.userId === who.userId && p.category.startsWith("estimate_"));

  it.each([
    ["approved", "estimate_approved"],
    ["declined", "estimate_declined"],
  ])(
    "Given a job with a tech, when the customer answers (%s), then each person with `job.view_all` and the tech get one `%s` notice with the job, and a push",
    async (decision, category) => {
      const world = makeWorld();
      const s = await shop(world);
      const { jobId, path } = await sent(s, { tech: s.ann });

      expect((await press(world, path, decision)).status).toBe(200);
      await world.app.outbox.deliverDue();

      for (const who of [s.olive, s.ann]) {
        expect(await noticesOf(s, who)).toMatchObject([{ category, jobId, amountCents: null }]);
        expect(pushesTo(s, who)).toMatchObject([{ category, jobId }]);
      }
    },
  );

  it("Given the owner marks it by hand, when it is saved, then the tech is told, and that owner is not", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { estimate } = await sent(s, { tech: s.ann });

    await expectStatus(await byHand(s, estimate.id, "approved"), 200);

    expect(await noticesOf(s, s.ann)).toMatchObject([{ category: "estimate_approved" }]);
    expect(await noticesOf(s, s.olive)).toEqual([]);
  });

  it("Given the settings of an owner and of a tech, when they are read, then both kinds are there with audience `everyone`, and one can be turned off", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const path = "/v1/notification-settings";

    for (const who of [s.olive, s.ann]) {
      const response = await expectStatus(
        await callAs(world, who, "GET", `${path}?businessId=${s.businessId}`),
        200,
      );
      const { settings } = (await response.json()) as { settings: NotificationSetting[] };
      const both = settings.filter((one) => /^estimate_(approved|declined)$/.test(one.category));
      expect(both.map((one) => [one.category, one.audience, one.enabled])).toEqual([
        ["estimate_approved", "everyone", true],
        ["estimate_declined", "everyone", true],
      ]);
      const body = { businessId: s.businessId, enabled: false };
      await expectStatus(await callAs(world, who, "PUT", `${path}/estimate_approved`, body), 200);
    }
  });
});

describe("estimate email limits (B517)", () => {
  async function tooMany(response: Response) {
    await expectStatus(response, 429);
    const text = await response.text();
    expect((JSON.parse(text) as ApiError).error.code).toBe("rate_limited");
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    return text;
  }
  /** Emails one job's estimate `times` times: a new version each time after the first. */
  async function emailJob(s: Shop, jobId: string, times: number) {
    let last = await sentFor(s, jobId);
    for (let n = 1; n < times; n++) {
      last = await estimateOf(await send(s, (await revise(s, last.id)).id));
    }
    return last;
  }
  /** 10 emails to Sarah from three jobs: no job or person is full. */
  async function fillSarah(s: Shop, emails = 10) {
    const phone = nextPhone();
    const each = [emails - 6, 3, 3];
    for (const times of each) await emailJob(s, await newJob(s, { phone }), times);
    return phone;
  }
  const draftTo = async (s: Shop, options: Parameters<typeof newJob>[1] = {}) =>
    draftFor(s, await newJob(s, options));
  const statusOf = async (id: string) => (await rowOf(id))?.status;
  const counted = async () =>
    db.admin`select * from platform.rate_limit_counters where name like 'estimate_email%'`;
  const hits = async () => (await counted()).reduce((sum, row) => sum + Number(row.hits), 0);

  it("Given 10 estimate emails to one address in an hour from three jobs, when an estimate of a fourth job is sent, then it answers 429 rate_limited with Retry-After, stays a draft, and no `EstimateSent` is written", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const phone = await fillSarah(s);
    const fourth = await draftTo(s, { phone });

    await tooMany(await send(s, fourth.id));

    expect(await statusOf(fourth.id)).toBe("draft");
    expect(await events(s, "EstimateSent")).toHaveLength(10);
  });

  it("Given 5 estimate emails for one job in an hour, when another is sent, then it answers 429", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const last = await emailJob(s, await newJob(s), 5);
    const next = await revise(s, last.id);

    await tooMany(await send(s, next.id));

    expect(await statusOf(next.id)).toBe("draft");
    expect(await statusOf(last.id)).toBe("sent");
  });

  it("Given 30 estimate emails by one person in an hour, when they send another, then it answers 429; another person still can", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const waiting = await draftTo(s, { email: "waiting@example.com", tech: s.ann });
    for (let n = 0; n < 6; n++) {
      await emailJob(s, await newJob(s, { email: `customer${n}@example.com` }), 5);
    }

    await tooMany(await send(s, waiting.id));

    expect(await statusOf(waiting.id)).toBe("draft");
    await expectStatus(await send(s, waiting.id, s.ann), 200);
  });

  it("Given two customers of one business with the same address, when their estimates are sent, then they share one count; the same address in another business has its own", async () => {
    const world = makeWorld();
    const [s, other] = [await shop(world), await shop(world)];
    for (let n = 0; n < 2; n++) await emailJob(s, await newJob(s), 5);
    const third = await draftTo(s);
    const theirs = await draftTo(other);

    await tooMany(await send(s, third.id));

    expect((await estimateOf(await send(other, theirs.id))).status).toBe("sent");
  });

  it("Given an address full of invoice emails, when an estimate is sent to it, then it goes out, and the other way round", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const invoice = async () => {
      const { olive, businessId } = s;
      const path = `/v1/jobs/${await newJob(s)}/invoices`;
      const made = await callAs(world, olive, "POST", path, { businessId, lines: LINES });
      const { id } = ((await (await expectStatus(made, 201)).json()) as { invoice: { id: string } })
        .invoice;
      return (action: "send" | "resend") =>
        callAs(world, olive, "POST", `/v1/invoices/${id}/${action}`, { businessId });
    };
    for (let job = 0; job < 2; job++) {
      const ask = await invoice();
      await expectStatus(await ask("send"), 200);
      for (let n = 0; n < 4; n++) await expectStatus(await ask("resend"), 200);
    }
    await tooMany(await (await invoice())("send"));

    await fillSarah(s);

    // Both are full now, each with its own ten.
    await tooMany(await send(s, (await draftTo(s)).id));
    const names = await db.admin`
      select name, hits from platform.rate_limit_counters
       where name in ('invoice_email_per_address', 'estimate_email_per_address') order by name`;
    expect(names.map((row) => [row.name, Number(row.hits)])).toEqual([
      ["estimate_email_per_address", 10],
      ["invoice_email_per_address", 10],
    ]);
  });

  it("Given an address full of estimate emails, when an invoice is sent to it, then it goes out", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillSarah(s);
    await tooMany(await send(s, (await draftTo(s)).id));
    const { olive, businessId } = s;
    const made = await callAs(world, olive, "POST", `/v1/jobs/${await newJob(s)}/invoices`, {
      businessId,
      lines: LINES,
    });
    const { invoice } = (await (await expectStatus(made, 201)).json()) as {
      invoice: { id: string };
    };

    const response = await callAs(world, olive, "POST", `/v1/invoices/${invoice.id}/send`, {
      businessId,
    });

    await expectStatus(response, 200);
  });

  it("Given a send that filled the limit, when it comes again with the same Idempotency-Key, then it answers 200 and counts nothing; a refused send counts nothing", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillSarah(s, 9);
    const last = await draftTo(s);
    const key = randomUUID();
    await expectStatus(await send(s, last.id, s.olive, key), 200);
    const waiting = await draftTo(s);
    const before = await hits();

    await tooMany(await send(s, waiting.id));
    const repeat = await estimateOf(await send(s, last.id, s.olive, key));
    const frozen = await send(s, last.id);

    expect(repeat).toMatchObject({ id: last.id, status: "sent" });
    expect(frozen.status).toBe(409);
    // Ten emails, each on its job, its address and its person.
    expect([before, await hits()]).toEqual([30, 30]);
  });

  it("Given counted and refused sends, when the counters and the log are read, then neither holds the address or its plain hash", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fillSarah(s);
    await tooMany(await send(s, (await draftTo(s)).id));

    const counters = await counted();
    const log = world.lines.join("\n");

    expect(counters.map((row) => row.name)).toContain("estimate_email_per_address");
    expect(log).toContain("estimate_email_per_address");
    for (const secret of [SARAH, createHash("sha256").update(SARAH).digest("hex")]) {
      expect(JSON.stringify(counters)).not.toContain(secret);
      expect(log).not.toContain(secret);
    }
  });

  it("Given `jobs.estimate_inbox` answers null after a send, when the send runs, then it fails and the draft stays a draft", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const draft = await draftTo(s);
    const [real] = await db.admin<{ source: string | null }[]>`
      select pg_get_functiondef(to_regprocedure('jobs.estimate_inbox(uuid,uuid)')) as source`;
    if (!real?.source) throw new Error("jobs.estimate_inbox does not exist");
    await db.admin`
      create or replace function jobs.estimate_inbox(business uuid, estimate_id uuid)
      returns text language sql stable security definer set search_path = ''
      as 'select null::text'`;

    try {
      await expectStatus(await send(s, draft.id), 500);
    } finally {
      await db.admin.unsafe(real.source);
    }

    expect(await statusOf(draft.id)).toBe("draft");
    expect(await events(s, "EstimateSent")).toEqual([]);
  });

  it("Given a tech sends their own job's estimate, when it answers, also with 429, then no customer email, phone or name is in it", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const phone = await fillSarah(s, 9);
    const jobs = [await newJob(s, { phone, tech: s.ann }), await newJob(s, { phone, tech: s.ann })];
    const [first, second] = [
      await draftFor(s, jobs[0] as string),
      await draftFor(s, jobs[1] as string),
    ];

    const sentText = await (await expectStatus(await send(s, first.id, s.ann), 200)).text();
    const fullText = await tooMany(await send(s, second.id, s.ann));

    for (const text of [sentText, fullText]) {
      for (const secret of [SARAH, phone, phone.slice(2), "Sarah"]) {
        expect(text).not.toContain(secret);
      }
    }
  });
});

// A corrected email (B533, B532).
const NEW = "sarah.muller@example.com";
const customerOf = async (jobId: string) =>
  (await db.admin`select customer_id from jobs.jobs where id = ${jobId}`)[0]?.customer_id as string;
const edit = async (s: Shop, jobId: string, changes: object) =>
  callAs(s.world, s.olive, "PATCH", `/v1/customers/${await customerOf(jobId)}`, {
    businessId: s.businessId,
    ...changes,
  });
const correct = async (s: Shop, jobId: string, email: string | null = NEW) =>
  expectStatus(await edit(s, jobId, { email }), 200);
const open = async (s: Shop, path: string) => read(await s.world.app.request(path));
const answer = async (s: Shop, path: string, decision: string) =>
  read(await press(s.world, path, decision));
type Page = Awaited<ReturnType<typeof read>>;

/** Whose estimate it was, and nothing of the estimate, the customer or why it closed. */
function expectClosed({ status, html }: Page) {
  expect(status, html).toBe(410);
  for (const words of ["not open anymore", "Bright Home Services", "512-555-0100"]) {
    expect(html).toContain(words);
  }
  expect(html).not.toMatch(
    /\$|Sarah|Rekey|Smart lock|Old locks|E-1\d{3}|<button\b|example\.com|correct|changed|address/i,
  );
}
function expectOpen({ status, html }: Page) {
  expect(status, html).toBe(200);
  expect(html).toContain("Approve estimate");
  expect(html).toContain("Decline");
}
const runDue = async (world: World) => {
  await db.admin`
    update platform.outbox set next_try_at = now() - interval '1 second' where state = 'waiting'`;
  await world.app.outbox.deliverDue();
};

// B533: a link works only while the address it was mailed to is the customer's saved email.
describe("estimate link after the email is corrected (B533)", () => {
  it("Given a sent estimate, when the owner corrects the customer's email, then the old link is closed on GET and on Approve and Decline, and the estimate, the job's price, the outbox and the notices do not change", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate, path } = await sent(s);
    expectOpen(await open(s, path));
    const before = await everything(s);

    await correct(s, jobId);

    expectClosed(await open(s, path));
    expectClosed(await answer(s, path, "approved"));
    expectClosed(await answer(s, path, "declined"));
    expect((await rowOf(estimate.id))?.status).toBe("sent");
    expect(await quotedPrice(jobId)).toBe(13_000);
    expect(await everything(s)).toBe(before);
  });

  it.each(["saved on a new job", "saved at the close of another job", "cleared"])(
    "Given a sent estimate, when a new email is saved on the job instead, or the saved one is cleared (%s), then the old link is closed",
    async (change) => {
      const world = makeWorld();
      const s = await shop(world);
      const phone = nextPhone();
      const other = await newJob(s, { phone, tech: s.ann });
      const { jobId, path } = await sent(s, { phone });
      expectOpen(await open(s, path));

      if (change === "saved on a new job") await newJob(s, { phone, typedEmail: NEW });
      // By the owner: a tech never replaces the saved email (B496).
      if (change.includes("close")) await closeDone(s, other, { customerEmail: NEW }, s.olive);
      if (change === "cleared") await correct(s, jobId, null);

      const [saved] = await db.admin`
        select email from customers.customers where id = ${await customerOf(jobId)}`;
      expect(saved?.email).toBe(change === "cleared" ? null : NEW);
      expectClosed(await open(s, path));
      expectClosed(await answer(s, path, "approved"));
    },
  );

  it("Given an estimate sent to an email that only a tech's added job filled in, when that job is undone, then the old link is closed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const phone = nextPhone();
    const known = await newJob(s, { phone });
    await correct(s, known, null);
    const addedJob = randomUUID();
    await expectStatus(
      await callAs(world, s.ann, "POST", "/v1/own-jobs", {
        id: addedJob,
        businessId: s.businessId,
        phone,
        customerEmail: NEW,
        address: "12 Oak St, Austin",
        jobTypeId: await jobTypeOf(s),
        customFields: {},
      }),
      201,
    );
    const draft = await draftFor(s, known);
    await expectStatus(await send(s, draft.id), 200);
    expect(world.mails().map((mail) => mail.to)).toEqual([NEW]);
    const path = linkIn(world);
    expectOpen(await open(s, path));

    const undo = { businessId: s.businessId };
    await expectStatus(
      await callAs(world, s.ann, "POST", `/v1/own-jobs/${addedJob}/undo`, undo),
      200,
    );

    expectClosed(await open(s, path));
    expectClosed(await answer(s, path, "approved"));
  });

  it("Given a closed link, when it is compared with the link of an expired estimate of that business, then status and page are the same", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const corrected = await sent(s);
    const expired = await sent(s);
    await correct(s, corrected.jobId);
    await expire(expired.estimate.id);

    const opened = [await open(s, corrected.path), await open(s, expired.path)];
    const pressed = [
      await answer(s, corrected.path, "approved"),
      await answer(s, expired.path, "approved"),
    ];

    expect(opened[1]?.status).toBe(410);
    expect(opened[0]).toEqual(opened[1]);
    expect(pressed[0]).toEqual(pressed[1]);
  });

  it("Given a corrected email, when a new version is sent, then its link in the email to the new address opens and approves, and the old link stays closed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate, path } = await sent(s);
    await correct(s, jobId);
    expectClosed(await open(s, path));

    const second = await revise(s, estimate.id);
    await expectStatus(await send(s, second.id), 200);

    expect(world.mails().map((mail) => mail.to)).toEqual([SARAH, NEW]);
    const newPath = linkIn(world);
    expectOpen(await open(s, newPath));
    expect((await answer(s, newPath, "approved")).html).toContain("Estimate approved");
    expect((await rowOf(second.id))?.status).toBe("approved");
    expectClosed(await open(s, path));
  });

  it("Given an email corrected after the send but before the listener runs, when it runs, then the new address gets the email and its link opens", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await newJob(s);
    const draft = await draftFor(s, jobId);
    world.provider.down = true;
    await expectStatus(await send(s, draft.id), 200);
    await correct(s, jobId);
    world.provider.down = false;

    await runDue(world);

    expect(world.mails().map((mail) => mail.to)).toEqual([NEW]);
    const path = linkIn(world);
    expectOpen(await open(s, path));
    // The link is the new address's: it closes with that one.
    await correct(s, jobId, SARAH);
    expectClosed(await open(s, path));
  });

  it.each([
    ["approved", 43_400],
    ["declined", 13_000],
  ])(
    "Given an estimate approved or declined by link (%s), when the email is corrected, then the link is closed, also for the same press again, and the decision and the job's price stay",
    async (decision, price) => {
      const world = makeWorld();
      const s = await shop(world);
      const { jobId, estimate, path } = await sent(s);
      expect((await answer(s, path, decision)).status).toBe(200);
      const before = await everything(s);

      await correct(s, jobId);

      expectClosed(await open(s, path));
      expectClosed(await answer(s, path, decision));
      expect((await rowOf(estimate.id))?.status).toBe(decision);
      expect(await quotedPrice(jobId)).toBe(price);
      expect(await everything(s)).toBe(before);
    },
  );

  it("Given an email saved again in other case or with spaces, or an edit of only name, phone or address, when the link is opened, then it still shows Approve and Decline", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, path } = await sent(s);

    for (const changes of [
      { email: "  Sarah.MILLER@Example.com " },
      { name: "Sara Miller" },
      { phone: nextPhone() },
      { lastAddress: "14 Oak St, Austin" },
    ]) {
      await expectStatus(await edit(s, jobId, changes), 200);
      expectOpen(await open(s, path));
    }

    // Another address does close this link, so the checks above are not empty.
    await correct(s, jobId);
    expectClosed(await open(s, path));
  });

  it("Given an email corrected and then set back to the first address, when the first link is opened, then it works again", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate, path } = await sent(s);
    await correct(s, jobId);
    expectClosed(await open(s, path));

    await correct(s, jobId, SARAH);

    expectOpen(await open(s, path));
    expect((await answer(s, path, "approved")).status).toBe(200);
    expect((await rowOf(estimate.id))?.status).toBe("approved");
  });

  it("Given two jobs of one customer with a sent estimate each, when the email is corrected, then both old links are closed; another customer's link still works", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const phone = nextPhone();
    const first = await sent(s, { phone });
    const second = await sent(s, { phone });
    // The same address on another customer: only the one who was edited counts.
    const other = await sent(s);

    await correct(s, first.jobId);

    expectClosed(await open(s, first.path));
    expectClosed(await open(s, second.path));
    expectOpen(await open(s, other.path));
  });

  it("Given a job a tech added with an email that was not saved, when the link sent to the saved address is opened, then it works", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const phone = nextPhone();
    const known = await newJob(s, { phone });
    const jobId = randomUUID();
    await expectStatus(
      await callAs(world, s.ann, "POST", "/v1/own-jobs", {
        id: jobId,
        businessId: s.businessId,
        phone,
        customerEmail: "typed.by.ann@example.com",
        address: "12 Oak St, Austin",
        jobTypeId: await jobTypeOf(s),
        customFields: {},
      }),
      201,
    );
    expect(await customerOf(jobId)).toBe(await customerOf(known));
    const draft = await draftFor(s, jobId);

    await expectStatus(await send(s, draft.id, s.ann), 200);

    expect(world.mails().map((mail) => mail.to)).toEqual([SARAH]);
    const path = linkIn(world);
    expectOpen(await open(s, path));
    // It follows the saved address, not the typed one.
    await correct(s, jobId, "typed.by.ann@example.com");
    expectClosed(await open(s, path));
  });

  it("Given an erased customer, when their link is opened, then it answers 404 as before", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, path } = await sent(s);
    await correct(s, jobId);
    expectClosed(await open(s, path));
    await cancel(s, jobId);

    await erase(s, jobId);

    for (const page of [await open(s, path), await answer(s, path, "approved")]) {
      expect(page.status).toBe(404);
      expect(page.html).toContain(LINK_BAD);
      expect(page.html).not.toContain("Bright Home Services");
    }
  });

  it("Given a link with no address in it (mailed before this change), when the email is corrected, then it works as before", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate, path } = await sent(s);
    const oldLink = pathTo(s, estimate.id);
    expect(oldLink).not.toBe(path);

    await correct(s, jobId);

    expectClosed(await open(s, path));
    expectOpen(await open(s, oldLink));
    expect((await answer(s, oldLink, "approved")).html).toContain("Estimate approved");
    expect((await rowOf(estimate.id))?.status).toBe("approved");
  });

  it("Given a link of business A, when business B saves the same or another email on its own customer, then A's link does not change", async () => {
    const world = makeWorld();
    const [a, b] = [await shop(world), await shop(world)];
    const phone = nextPhone();
    const mine = await sent(a, { phone });
    const theirs = await newJob(b, { phone, email: "first@example.com" });

    for (const email of [SARAH, NEW, null]) {
      await correct(b, theirs, email);
      expectOpen(await open(a, mine.path));
    }

    // A's own correction does close it, also while B has the first address saved.
    await correct(b, theirs, SARAH);
    await correct(a, mine.jobId);
    expectClosed(await open(a, mine.path));
  });

  it("Given a closed link that was opened and answered, when the log is read, then neither address, nor its hash, nor the token is in it", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, path } = await sent(s);
    await correct(s, jobId);

    expectClosed(await open(s, path));
    expectClosed(await answer(s, path, "approved"));

    const log = world.lines.join("\n");
    expect(log).toContain("/e/:token");
    const hashes = [SARAH, NEW].map((email) => createHash("sha256").update(email).digest("hex"));
    for (const secret of [SARAH, NEW, ...hashes, path.slice("/e/".length)]) {
      expect(log).not.toContain(secret);
    }
  });

  describe("races", () => {
    const atCustomer = async (jobId: string, calls: (() => Promise<Response>)[]) => {
      const customer = await customerOf(jobId);
      const answers = await inOrderAtRow(
        db.admin,
        (tx) => tx`select 1 from customers.customers where id = ${customer} for update`,
        calls,
      );
      await expectNoCrash(answers);
      return answers as [Response, Response];
    };
    const pressing = (s: Shop, path: string) => async () => press(s.world, path, "approved");

    it("Given a page that was read as open, when the email is corrected before the decision is saved, then nothing changes and the page is closed", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { jobId, estimate, path } = await sent(s);
      const before = await everything(s);
      let pressed: Promise<Response> | undefined;

      // The press has read the open page once it waits for the job.
      await db.admin.begin(async (tx) => {
        const [me] = await tx`select pg_backend_pid() as pid`;
        await tx`select 1 from jobs.jobs where id = ${jobId} for update`;
        pressed = pressing(s, path)();
        await untilWaiting(db.admin, me?.pid as number, 1);
        await correct(s, jobId);
      });
      const page = await read((await pressed) as Response);

      expectClosed(page);
      expect((await rowOf(estimate.id))?.status).toBe("sent");
      expect(await everything(s)).toBe(before);
    });

    it("Given a correction that is not committed yet, when Approve is pressed, then it waits and is refused", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { jobId, estimate, path } = await sent(s);
      const before = await everything(s);

      const [corrected, pressed] = await atCustomer(jobId, [
        () => edit(s, jobId, { email: NEW }),
        pressing(s, path),
      ]);

      expect(corrected.status).toBe(200);
      expectClosed(await read(pressed));
      expect((await rowOf(estimate.id))?.status).toBe("sent");
      expect(await everything(s)).toBe(before);
    });

    it("Given an Approve that is not committed yet, when the email is corrected, then the correction waits and the approval stands", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { jobId, estimate, path } = await sent(s);

      const [pressed, corrected] = await atCustomer(jobId, [
        pressing(s, path),
        () => edit(s, jobId, { email: NEW }),
      ]);

      const page = await read(pressed);
      expect(page.status).toBe(200);
      expect(page.html).toContain("Estimate approved");
      expect(corrected.status).toBe(200);
      expect((await rowOf(estimate.id))?.status).toBe("approved");
      expect(await quotedPrice(jobId)).toBe(43_400);
      expectClosed(await open(s, path));
    });
  });
});

const resend = (s: Shop, id: string, who: Person = s.olive, key?: string) =>
  callAs(s.world, who, "POST", `/v1/estimates/${id}/resend`, { businessId: s.businessId }, key);
const readAs = async (s: Shop, id: string, who: Person = s.olive) =>
  estimateOf(await callAs(s.world, who, "GET", `/v1/estimates/${id}?businessId=${s.businessId}`));
const marksOf = ({ emailFailedAt, emailChanged }: Estimate) => ({ emailFailedAt, emailChanged });
const NO_MARK = { emailFailedAt: null, emailChanged: false };
const mailedTo = (world: World) => world.mails().map((mail) => mail.to);
const toldOwner = async (s: Shop, jobId: string) => {
  const rows = await db.admin`
    select user_id from messaging.notifications
     where job_id = ${jobId} and category = 'estimate_email_failed'`;
  return rows.map((row) => (row.user_id === s.olive.userId ? "olive" : "someone else"));
};
/** Sent while the provider refuses: its answer already has the mark. */
async function failedFor(s: Shop) {
  const jobId = await newJob(s);
  s.world.provider.refuses = true;
  const estimate = await sentFor(s, jobId);
  s.world.provider.refuses = false;
  expect(estimate.emailFailedAt).not.toBeNull();
  expect(Date.now() - Date.parse(estimate.emailFailedAt ?? "")).toBeLessThan(10_000);
  return { jobId, estimate };
}
/** A job Ann added herself, with Sarah's email. */
async function addedByAnn(s: Shop) {
  const jobId = randomUUID();
  await expectStatus(
    await callAs(s.world, s.ann, "POST", "/v1/own-jobs", {
      id: jobId,
      businessId: s.businessId,
      phone: nextPhone(),
      customerEmail: SARAH,
      address: "12 Oak St, Austin",
      jobTypeId: await jobTypeOf(s),
      customFields: {},
    }),
    201,
  );
  return jobId;
}

// B532: an estimate email that failed for good, or went to an address that is not saved any more.
// Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
describe("resend of a failed or outdated estimate email (B532)", () => {
  async function refusedWith(response: Response, status: number, code: string) {
    await expectStatus(response, status);
    expect(((await response.json()) as ApiError).error.code).toBe(code);
  }
  it("Given a failed email, when it is resent, then one email goes out, the mark is null, and status, `updatedAt` and `validUntil` stay; when that fails too, there is one more notice", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate } = await failedFor(s);
    const toldFirst = await toldOwner(s, jobId);
    world.provider.refuses = true;
    const failedAgain = await estimateOf(await resend(s, estimate.id));
    const toldAgain = await toldOwner(s, jobId);
    world.provider.refuses = false;

    const resent = await estimateOf(await resend(s, estimate.id));

    expect([toldFirst, toldAgain]).toEqual([["olive"], ["olive", "olive"]]);
    expect(failedAgain.emailFailedAt).not.toBeNull();
    expect(mailedTo(world)).toEqual([SARAH]);
    expect(resent).toEqual({ ...estimate, ...NO_MARK });
    expect(resent.status).toBe("sent");
    expect(await readAs(s, estimate.id)).toEqual(resent);
    expect(await toldOwner(s, jobId)).toEqual(["olive", "olive"]);
  });

  it("Given a sent estimate, when its `EstimateSent` fails the 10th time and the queue runs, then `emailFailedAt` is set and the owner is told; before that it is null", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await newJob(s);
    world.provider.down = true;
    const estimate = await sentFor(s, jobId);
    await db.admin`
      update platform.outbox set attempts = 9
       where business_id = ${s.businessId} and name = 'EstimateSent'`;

    await runDue(world);
    await world.app.queue.runDue();

    expect((await events(s, "EstimateSent"))[0]?.state).toBe("failed");
    expect(estimate.emailFailedAt).toBeNull();
    expect((await readAs(s, estimate.id)).emailFailedAt).not.toBeNull();
    expect(await toldOwner(s, jobId)).toEqual(["olive"]);
  });

  it("Given a corrected email, when it is resent, then the new address gets the email, its link opens and approves, the old link stays closed and `emailChanged` is false", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate, path } = await sent(s);
    await correct(s, jobId);
    const before = await readAs(s, estimate.id);

    const resent = await estimateOf(await resend(s, estimate.id));

    expect(marksOf(before)).toEqual({ emailFailedAt: null, emailChanged: true });
    expect(resent).toEqual({ ...estimate, ...NO_MARK });
    expect(mailedTo(world)).toEqual([SARAH, NEW]);
    const newPath = linkIn(world);
    expectClosed(await open(s, path));
    expectOpen(await open(s, newPath));
    expect((await answer(s, newPath, "approved")).html).toContain("Estimate approved");
    expect((await rowOf(estimate.id))?.status).toBe("approved");
    expectClosed(await open(s, path));
  });

  it("Given a sent estimate, when the customer's email is corrected or removed, then `emailChanged` is true; set back, or saved in other case, it is false", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate } = await sent(s);
    const seen: boolean[] = [];

    for (const email of [NEW, null, SARAH, "  Sarah.MILLER@Example.com "]) {
      await correct(s, jobId, email);
      seen.push((await readAs(s, estimate.id)).emailChanged);
    }

    expect(seen).toEqual([true, true, false, false]);
  });

  describe.each(["failed", "corrected"])("a mark that is there (%s)", (mark) => {
    async function marked(s: Shop) {
      const made = mark === "failed" ? await failedFor(s) : await sent(s);
      if (mark === "corrected") await correct(s, made.jobId);
      const address = mark === "failed" ? SARAH : NEW;
      return { ...made, mailsToIt: () => mailedTo(s.world).filter((to) => to === address) };
    }

    it("Given two presses with different keys, when both answer 200, then that address gets one email; the same key again sends nothing", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { estimate, mailsToIt } = await marked(s);
      const key = randomUUID();

      const first = await estimateOf(await resend(s, estimate.id, s.olive, key));
      const second = await estimateOf(await resend(s, estimate.id));
      const again = await estimateOf(await resend(s, estimate.id, s.olive, key));
      await runDue(world);

      expect(mailsToIt()).toHaveLength(1);
      expect([first, second, again].map(marksOf)).toEqual([NO_MARK, NO_MARK, NO_MARK]);
      expect(await events(s, "EstimateSent")).toHaveLength(2);
    });

    it("Given two presses with different keys at the same time, when both answer 200, then that address gets one email", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { jobId, estimate, mailsToIt } = await marked(s);

      const answers = await inOrderAtJobRow(db.admin, jobId, [
        () => resend(s, estimate.id),
        () => resend(s, estimate.id),
      ]);
      await runDue(world);

      await expectNoCrash(answers);
      expect(answers.map((response) => response.status)).toEqual([200, 200]);
      expect(mailsToIt()).toHaveLength(1);
      expect(await events(s, "EstimateSent")).toHaveLength(2);
    });
  });

  it("Given an email corrected after the send but before the listener ran, when it ran, then `emailChanged` is false and a resend sends nothing", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await newJob(s);
    world.provider.down = true;
    const estimate = await sentFor(s, jobId);
    await correct(s, jobId);
    const before = await readAs(s, estimate.id);
    world.provider.down = false;
    await runDue(world);
    const ran = await readAs(s, estimate.id);

    const resent = await estimateOf(await resend(s, estimate.id));

    expect([before, ran, resent].map((one) => one.emailChanged)).toEqual([true, false, false]);
    expect(mailedTo(world)).toEqual([NEW]);
    expect(await events(s, "EstimateSent")).toHaveLength(1);
  });

  it("Given no customer email or no business address, when it is resent, then 422 with its own code, no email, and the mark stays", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const removed = await sent(s);
    const corrected = await sent(s);
    await correct(s, removed.jobId, null);
    await correct(s, corrected.jobId);

    const noEmail = await resend(s, removed.estimate.id);
    await db.admin`
      update identity.businesses
         set address_street = null, address_city = null, address_region = null,
             address_postal_code = null, address_country = null
       where id = ${s.businessId}`;
    const noAddress = await resend(s, corrected.estimate.id);

    await refusedWith(noEmail, 422, "no_customer_email");
    await refusedWith(noAddress, 422, "no_business_address");
    expect(mailedTo(world)).toEqual([SARAH, SARAH]);
    for (const { estimate } of [removed, corrected]) {
      expect((await readAs(s, estimate.id)).emailChanged).toBe(true);
    }
  });

  it("Given the 6th send or resend of a job in an hour, when it is resent, then 429 with `Retry-After` and the mark stays; a resend that emailed nothing counted too", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate } = await sent(s);
    for (let n = 0; n < 4; n++) await expectStatus(await resend(s, estimate.id), 200);
    await correct(s, jobId);

    const response = await resend(s, estimate.id);

    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    await refusedWith(response, 429, "rate_limited");
    expect(mailedTo(world)).toEqual([SARAH]);
    expect((await readAs(s, estimate.id)).emailChanged).toBe(true);
  });

  it("Given a tech who added the job, when the email failed or was corrected, then they read null and false, also when they resend it, and the owner the marks", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await addedByAnn(s);
    const draft = await draftFor(s, jobId);
    world.provider.refuses = true;
    const sentByAnn = await estimateOf(await send(s, draft.id, s.ann));
    await correct(s, jobId);
    const owner = await readAs(s, draft.id);
    const ann = await readAs(s, draft.id, s.ann);
    world.provider.refuses = false;

    const resentByAnn = await estimateOf(await resend(s, draft.id, s.ann));

    expect([sentByAnn, ann, resentByAnn].map(marksOf)).toEqual([NO_MARK, NO_MARK, NO_MARK]);
    expect(marksOf(owner)).toEqual({ emailFailedAt: expect.any(String), emailChanged: true });
    expect(mailedTo(world)).toEqual([NEW]);
  });

  it("Given an email that is being claimed, when the customer is erased, then the erase waits for it and no hash is left", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await newJob(s);
    // No note and no hash yet: nothing on the row shows that there is something to erase.
    const { id } = await estimateOf(
      await callAs(world, s.olive, "POST", `/v1/jobs/${jobId}/estimates`, {
        businessId: s.businessId,
        lines: LINES,
        taxBasisPoints: 825,
      }),
      201,
    );
    await expectStatus(await send(s, id), 200);
    await db.admin`update jobs.estimates set emailed_inbox = null where id = ${id}`;
    await cancel(s, jobId);
    let erased: Promise<void> | undefined;

    await db.admin.begin(async (tx) => {
      const [me] = await tx`select pg_backend_pid() as pid`;
      await tx`update jobs.estimates set emailed_inbox = 'the hash' where id = ${id}`;
      erased = erase(s, jobId);
      await untilWaiting(db.admin, me?.pid as number, 1);
    });
    await erased;

    const [row] = await db.admin`select emailed_inbox from jobs.estimates where id = ${id}`;
    expect(row).toEqual({ emailed_inbox: null });
  });

  it("Given a failed and a resent email, when the log is read, then it holds no address and no hash of one", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate } = await failedFor(s);
    await correct(s, jobId);

    await expectStatus(await resend(s, estimate.id), 200);

    const log = world.lines.join("\n");
    expect(log).toContain(estimate.id);
    for (const email of [SARAH, NEW]) {
      expect(log).not.toContain(email);
      expect(log).not.toContain(createHash("sha256").update(email).digest("hex"));
    }
  });
});

// B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
describe("an estimate email that waits for the next day (B525)", () => {
  /** One minute past the next UTC midnight. */
  const nextDay = () => {
    const now = new Date();
    return new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 1),
    ).toISOString();
  };
  const waitOf = ({ emailFailedAt, emailWaitsUntil }: Estimate) => ({
    emailFailedAt,
    emailWaitsUntil,
  });
  const NOTHING = { emailFailedAt: null, emailWaitsUntil: null };
  const waits = () => ({ emailFailedAt: null, emailWaitsUntil: nextDay() });
  /** Another customer's estimate opens the day's count, which is then set to the cap. */
  async function fullDay(s: Shop) {
    await sent(s, { email: "first@example.com" });
    await db.admin`update platform.rate_limit_counters set hits = 40 where name = 'email_total'`;
  }
  /** Sent while Resend's quota is used up; the quota has room again after. */
  async function waitingFor(s: Shop) {
    const jobId = await newJob(s);
    s.world.provider.quota = true;
    const estimate = await sentFor(s, jobId);
    s.world.provider.quota = false;
    expect(mailedTo(s.world)).toEqual([]);
    return { jobId, estimate };
  }

  it("Given a full day, when an estimate is sent, then the answer has `emailWaitsUntil` one minute past the next UTC midnight and `emailFailedAt` null", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fullDay(s);

    const estimate = await sentFor(s, await newJob(s));

    expect(waitOf(estimate)).toEqual(waits());
    expect(await readAs(s, estimate.id)).toEqual(estimate);
    expect(mailedTo(world)).toEqual(["first@example.com"]);
  });

  it("Given Resend's quota is used up, when an estimate email is tried, then it has `emailWaitsUntil` too", async () => {
    const s = await shop(makeWorld());

    const { estimate } = await waitingFor(s);

    expect(waitOf(estimate)).toEqual(waits());
  });

  it("Given a waiting email, when it goes out the next day, then `emailWaitsUntil` and `emailFailedAt` are null", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { estimate } = await waitingFor(s);

    await runDue(world);

    expect(estimate.emailWaitsUntil).not.toBeNull();
    expect(mailedTo(world)).toEqual([SARAH]);
    expect(waitOf(await readAs(s, estimate.id))).toEqual(NOTHING);
  });

  it("Given a waiting email, when it fails for good the next day, then `emailFailedAt` is set, `emailWaitsUntil` is null and the owner is told once", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate } = await waitingFor(s);
    world.provider.refuses = true;

    await runDue(world);
    await runDue(world);

    expect(estimate.emailWaitsUntil).not.toBeNull();
    expect(waitOf(await readAs(s, estimate.id))).toEqual({
      emailFailedAt: expect.any(String),
      emailWaitsUntil: null,
    });
    expect(await toldOwner(s, jobId)).toEqual(["olive"]);
  });

  it("Given a waiting estimate, when Resend is asked, then it answers 200 with the mark, no event is added, and one email goes out the next day", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { estimate } = await waitingFor(s);

    const resent = await estimateOf(await resend(s, estimate.id));
    const queued = (await events(s, "EstimateSent")).length;
    await runDue(world);

    expect(resent).toEqual(estimate);
    expect(waitOf(resent)).toEqual(waits());
    expect(queued).toBe(1);
    expect(mailedTo(world)).toEqual([SARAH]);
  });

  it("Given a waiting estimate whose customer's email changed, when it is read, then `emailChanged` is false; a Resend adds nothing, and the one email goes to the new address", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, estimate } = await waitingFor(s);
    await correct(s, jobId);

    const seen = await readAs(s, estimate.id);
    const resent = await estimateOf(await resend(s, estimate.id));
    const queued = (await events(s, "EstimateSent")).length;
    await runDue(world);

    for (const one of [seen, resent]) {
      expect({ ...waitOf(one), changed: one.emailChanged }).toEqual({ ...waits(), changed: false });
    }
    expect(queued).toBe(1);
    expect(mailedTo(world)).toEqual([NEW]);
  });

  it("Given a failed estimate on a full day, when it is resent, then `emailFailedAt` is null and `emailWaitsUntil` is set once the email is tried", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { estimate } = await failedFor(s);
    await fullDay(s);

    // A resend tries the email before it answers.
    const resent = await estimateOf(await resend(s, estimate.id));

    expect(waitOf(resent)).toEqual(waits());
  });

  it("Given the tech who added the job, when they read, send or resend its estimate, then `emailWaitsUntil` is null, and the owner reads it", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const draft = await draftFor(s, await addedByAnn(s));
    world.provider.quota = true;

    const sentByAnn = await estimateOf(await send(s, draft.id, s.ann));
    const readByAnn = await readAs(s, draft.id, s.ann);
    const resentByAnn = await estimateOf(await resend(s, draft.id, s.ann));

    expect([sentByAnn, readByAnn, resentByAnn].map(waitOf)).toEqual([NOTHING, NOTHING, NOTHING]);
    expect(waitOf(await readAs(s, draft.id))).toEqual(waits());
  });
});

// Spec: agent-os/specs/2026-12-24-0040-clean-after-deploy
describe("what the API tells the database (B538)", () => {
  it("Given the API, when it sends an estimate, or saves a decision by hand or by the link, then no query it runs sets `jobs.emails_estimates`", async () => {
    const queries: string[] = [];
    const world = makeWorld(recordQueries(pool, queries));
    const s = await shop(world);

    const linked = await sent(s);
    const pressed = await press(world, linked.path, "approved");
    const { estimate } = await sent(s);
    await expectStatus(await byHand(s, estimate.id, "declined"), 200);

    expect(pressed.status).toBeLessThan(400);
    for (const call of ["send_estimate(", "decide_estimate(", "decide_estimate_by_hand("]) {
      expect(queries.some((query) => query.includes(`jobs.${call}`))).toBe(true);
    }
    expect(queries.filter((query) => query.includes("emails_estimates"))).toEqual([]);
  });
});
