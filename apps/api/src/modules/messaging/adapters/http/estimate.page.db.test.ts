// B333 and B517 on a real database, through the routes: a send emails the link, the page shows the
// frozen version, the answer decides it and tells the office and the tech, and the email limits.
// The vendors are fakes. The page's look and headers are in estimate.page.test.ts, the rights in
// supabase/tests/estimate_approve_page.sql, the daily cap in platform/email-cap.db.test.ts.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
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
import { startTestDb, type TestDb } from "../../../../platform/testing";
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

// The outbox claims any business's due row, and the day's email count is one for everyone.
beforeEach(async () => {
  await db.admin`update platform.outbox set state = 'delivered' where state = 'waiting'`;
  await db.admin`delete from platform.rate_limit_counters`;
});

function makeWorld() {
  const email = createFakeEmailSender();
  const push = createFakePushSender();
  const lines: string[] = [];
  const provider = { down: false };
  const app = db.app({
    db: pool,
    email: {
      send: async (message: EmailMessage) => {
        if (provider.down) throw new EmailSendFailed("unavailable", 503);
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

/** A new customer each time, unless `phone` names one; many customers may share one `email`. */
async function newJob(
  s: Shop,
  {
    email = SARAH,
    phone = nextPhone(),
    tech,
  }: { email?: string; phone?: string; tech?: Person } = {},
) {
  const [type] = await db.admin`
    select id from jobs.job_types where business_id = ${s.businessId} and fields = '[]'::jsonb
     order by sort limit 1`;
  const jobId = randomUUID();
  await expectStatus(
    await callAs(s.world, s.olive, "POST", "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone,
      customerName: "Sarah Miller",
      address: "12 Oak St, Austin",
      jobTypeId: type?.id,
      customFields: {},
      quotedPriceCents: 13_000,
      allowOpenJob: true,
    }),
    201,
  );
  await db.admin`
    update customers.customers set email = ${email}
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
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
async function closeDone(s: Shop, jobId: string) {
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
  };
  await expectStatus(await callAs(s.world, s.ann, "POST", `/v1/jobs/${jobId}/close`, body), 200);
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

  it('Given an open estimate, when Approve is pressed, then it answers 200 "Estimate approved", the estimate is approved by `email_link` and the job\'s quoted price is its total', async () => {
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
    expect(await quotedPrice(jobId)).toBe(46_981);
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
      const both = settings.filter((one) => one.category.startsWith("estimate_"));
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
