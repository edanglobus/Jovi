// B661 part a: put a job accepted by link in your own business, through the real routes on a real
// Postgres. No route makes the code yet (B725), so it is made by SQL. What needs no route is in
// supabase/tests (passed_jobs.sql, passed_customers.sql), two at once in passed-jobs.repo.db.test.ts.
// Spec: agent-os/specs/2026-12-26-1000-pass-to-business (b661.md)
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { ApiError, JobDetail, MadeJobLink, PermissionKey } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import type { Db } from "../../../../platform/db";
import { createLogger } from "../../../../platform/logger";
import { createPostgresRateLimits } from "../../../../platform/rate-limit";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;
let pool: Db;
let app: ReturnType<TestDb["app"]>;
const lines: string[] = [];
const spreadsheet = createFakeSpreadsheetWriter();

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
  app = db.app({
    db: pool,
    spreadsheet,
    rateLimits: createPostgresRateLimits({ db: pool, hmacSecret: "passed-jobs-test-secret" }),
    logger: createLogger("debug", {}, (line) => lines.push(line)),
  });
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512553${String(1000 + phoneCount++).padStart(4, "0")}`;
const secret = () => randomBytes(32).toString("base64url");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

const call = (bearer: string, method: string, path: string, body?: unknown, key = randomUUID()) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(method === "POST" ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
async function ok<T = unknown>(pending: Response | Promise<Response>, status = 200): Promise<T> {
  const response = await pending;
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json()) as T;
}
/** The status and the error's code, like "409 passed_job"; only the status when it worked. */
async function codeOf(pending: Response | Promise<Response>) {
  const response = await pending;
  if (response.ok) return `${response.status}`;
  return `${response.status} ${((await response.json()) as ApiError).error.code}`;
}

async function person() {
  const phone = nextPhone();
  const userId = await db.signUp(phone);
  return { userId, phone, bearer: (await db.tokenFor(userId)).bearer };
}
type Person = Awaited<ReturnType<typeof person>>;

/** A new business of this person; gives it with their new token. */
async function businessOf(who: Person, name: string) {
  const businessId = randomUUID();
  const body = { id: businessId, name, timeZone: "America/Chicago", tradePack: "locksmith" };
  await ok(call(who.bearer, "POST", "/v1/businesses", body), 201);
  return { ...who, businessId, name, bearer: (await db.tokenFor(who.userId)).bearer };
}
const shop = async (name = "North Key & Lock") => businessOf(await person(), name);
type Shop = Awaited<ReturnType<typeof shop>>;

/** A job for now with a customer, notes, a price and a picked place. */
async function newJob(s: Shop, more: Record<string, unknown> = {}) {
  const [type] = await db.admin`
    select id, name, fields from jobs.job_types
     where business_id = ${s.businessId} and deleted_at is null order by sort limit 1`;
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
      customerEmail: "grace@example.com",
      notes: "Gate code nine",
      quotedPriceCents: 18_500,
      address: "7 Cedar Ct, Austin",
      jobTypeId: type?.id,
      urgent: true,
      customFields,
      ...more,
    }),
    201,
  );
  await db.admin`
    insert into jobs.job_places (business_id, job_id, city, postal_code, lat, lng)
    values (${s.businessId}, ${jobId}, 'Austin', '78702', 30.26, -97.71)
    on conflict do nothing`;
  return { jobId, typeName: type?.name as string };
}

/** A job of `sender` accepted by link on a phone, and the code made in that browser. */
async function passing(sender: Shop, outside = nextPhone(), more: Record<string, unknown> = {}) {
  const job = await newJob(sender, more);
  const made = await ok<MadeJobLink>(
    call(sender.bearer, "POST", `/v1/jobs/${job.jobId}/links`, {
      businessId: sender.businessId,
      name: "Rosa Diaz",
      phone: outside,
      techPercent: 45,
    }),
    201,
  );
  const token = made.url.slice(made.url.lastIndexOf("/") + 1);
  const jar = await app.request(`/j/${token}`);
  const accept = await app.request(`/j/${token}/accept`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      cookie: cookiesOf(jar),
    },
    body: `digits=${outside.slice(-4)}`,
  });
  expect(accept.status).toBe(303);
  const cookie = cookiesOf(accept) || cookiesOf(jar);
  const code = secret();
  await makeCode(token, cookie, code);
  return { ...job, token, cookie, code, outside, linkId: made.link.id };
}
const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .join("; ");
const makeCode = (token: string, cookie: string, code: string) =>
  db.admin`select dispatch.make_pass_code(decode(${sha(token)}, 'hex'),
    decode(${sha(cookie.slice(cookie.indexOf("=") + 1))}, 'hex'), decode(${sha(code)}, 'hex'))`;

const look = (who: Person, code: string) =>
  call(who.bearer, "POST", "/v1/passed-jobs/look", { code });
const take = (who: Person, code: string, businessId: string, key = randomUUID()) =>
  call(who.bearer, "POST", "/v1/passed-jobs/take", { code, businessId }, key);
type Taken = { job: { id: string; number: number; businessId: string } };
const taken = (who: Shop, code: string) => ok<Taken>(take(who, code, who.businessId), 201);
const jobOf = async (who: Shop, jobId: string) =>
  (
    await ok<{ job: JobDetail }>(
      call(who.bearer, "GET", `/v1/jobs/${jobId}?businessId=${who.businessId}`),
    )
  ).job;
const page = async (token: string, cookie = "") => {
  const response = await app.request(`/j/${token}`, cookie ? { headers: { cookie } } : {});
  return (await response.text())
    .replace(/<(style|title|svg)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<button/gi, " BUTTON <button")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ");
};
const counts = async () => {
  const [row] = await db.admin`
    select (select count(*)::int from dispatch.passes) as passes,
           (select count(*)::int from jobs.jobs) as jobs,
           (select count(*)::int from customers.customers) as customers,
           (select count(*)::int from identity.outside_techs where partner_business_id is not null) as links`;
  return row;
};

/** Takes rights from the owner's role. Without a new token: the old one still holds them. */
const takeRights = ({ businessId }: Shop, ...keys: PermissionKey[]) => db.admin`
  update identity.role_permissions set deleted_at = now()
   where business_id = ${businessId} and permission_key = any (${keys})
     and role_id in (select id from identity.roles where business_id = ${businessId} and key = 'owner')`;
/** `who` joins the business as a member with exactly these rights. */
async function memberWith({ businessId }: Shop, keys: PermissionKey[], who?: Person) {
  const member = who ?? (await person());
  const roleId = randomUUID();
  await db.admin`
    insert into identity.roles (id, business_id, key, name)
    values (${roleId}, ${businessId}, ${`r_${roleId.slice(0, 8).replace(/\d/g, (d) => "ghijklmnop".charAt(Number(d)))}`}, 'Test')`;
  for (const key of keys) {
    await db.admin`
      insert into identity.role_permissions (business_id, role_id, permission_key)
      values (${businessId}, ${roleId}, ${key})`;
  }
  await db.admin`
    insert into identity.memberships (business_id, user_id, role_id)
    values (${businessId}, ${member.userId}, ${roleId})`;
  return { ...member, bearer: (await db.tokenFor(member.userId)).bearer };
}

describe("look and take a passed job", () => {
  it("Given the code, when it is looked at, then the answer has the sender's name, type, city, time, share and the caller's businesses, no customer, street, notes or price, and the code still works", async () => {
    const sender = await shop("Lone Star Locks");
    const receiver = await shop();
    const passed = await passing(sender);

    const first = await ok(look(receiver, passed.code));
    const again = await ok(look(receiver, passed.code));

    expect(first).toEqual({
      from: { name: "Lone Star Locks" },
      jobType: passed.typeName,
      city: "Austin",
      startsAt: null,
      timeZone: "America/Chicago",
      sharePercent: 45,
      businesses: [{ id: receiver.businessId, name: "North Key & Lock" }],
    });
    expect(again).toEqual(first);
    await taken(receiver, passed.code);
  });

  it("Given a caller in several businesses, when it is looked at, then only those where they hold `job.assign` and `team.manage` are listed, never the sender's own or a closed one", async () => {
    const sender = await shop("Sender");
    const own = await shop("Own shop");
    const passed = await passing(sender);
    const both = await shop("Both rights");
    const assignsOnly = await shop("Assigns only");
    const managesOnly = await shop("Manages only");
    const closed = await shop("Closed");
    await memberWith(both, ["job.assign", "team.manage"], own);
    await memberWith(assignsOnly, ["job.assign", "job.view_all"], own);
    await memberWith(managesOnly, ["team.manage"], own);
    await memberWith(closed, ["job.assign", "team.manage"], own);
    await memberWith(sender, ["job.assign", "team.manage"], own);
    await db.admin`update identity.businesses set deleted_at = now() where id = ${closed.businessId}`;
    const caller = { ...own, bearer: (await db.tokenFor(own.userId)).bearer };

    const answer = await ok<{ businesses: { name: string }[] }>(look(caller, passed.code));

    expect(answer.businesses.map((b) => b.name).sort()).toEqual(["Both rights", "Own shop"]);
  });

  it("Given someone with no business, when they look, make a business and put the job in it with the same code, then it works", async () => {
    const passed = await passing(await shop("Sender"));
    const newcomer = await person();

    const before = await ok<{ businesses: unknown[] }>(look(newcomer, passed.code));
    const mine = await businessOf(newcomer, "Rosa's Locks");
    const answer = await taken(mine, passed.code);

    expect(before.businesses).toEqual([]);
    expect(answer.job.businessId).toBe(mine.businessId);
  });

  it("Given the job is put in a business, when both apps are read, then the receiver has its own job with no tech and the sender still has it accepted", async () => {
    const sender = await shop("Sender");
    const receiver = await shop();
    const passed = await passing(sender);

    const { job } = await taken(receiver, passed.code);
    const copy = await jobOf(receiver, job.id);
    const original = await jobOf(sender, passed.jobId);

    expect([job.id === passed.jobId, copy.status, copy.techId, copy.number]).toEqual([
      false,
      "new",
      null,
      job.number,
    ]);
    expect([original.status, original.techName]).toEqual(["accepted", "Rosa Diaz"]);
    expect(
      await codeOf(
        call(receiver.bearer, "GET", `/v1/jobs/${passed.jobId}?businessId=${receiver.businessId}`),
      ),
    ).toBe("404 not_found");
    expect(
      await codeOf(
        call(sender.bearer, "GET", `/v1/jobs/${job.id}?businessId=${sender.businessId}`),
      ),
    ).toBe("404 not_found");
  });

  it("Given that, when the link page opens again, then it says where the job is and shows no customer detail", async () => {
    const receiver = await shop();
    const passed = await passing(await shop("Sender"));
    await taken(receiver, passed.code);

    const shown = await page(passed.token, passed.cookie);

    expect(shown).toContain("This job is in North Key & Lock now");
    expect(shown).not.toMatch(/Grace Kim|Cedar|Gate code nine|185|BUTTON/);
  });

  it("Given that, when the link page opens in another browser, then it is told no name", async () => {
    const receiver = await shop();
    const passed = await passing(await shop("Sender"));
    await taken(receiver, passed.code);

    const own = await page(passed.token, passed.cookie);
    const other = await page(passed.token);

    expect(own).toContain("North Key & Lock");
    expect(other).not.toMatch(/North Key|Grace Kim|Cedar/);
  });

  it("Given the same `Idempotency-Key` twice, one after the other or at once, when it is sent, then there is one copy and the same answer", async () => {
    const receiver = await shop();
    const passed = await passing(await shop("Sender"));
    const second = await passing(await shop("Sender two"));
    const [before] =
      await db.admin`select count(*)::int as n from jobs.jobs where business_id = ${receiver.businessId}`;
    const key = randomUUID();
    const keyAtOnce = randomUUID();

    const first = await ok(take(receiver, passed.code, receiver.businessId, key), 201);
    const repeat = await ok(take(receiver, passed.code, receiver.businessId, key), 201);
    const atOnce = await Promise.all(
      [1, 2].map(async () => take(receiver, second.code, receiver.businessId, keyAtOnce)),
    );

    expect(repeat).toEqual(first);
    const good = atOnce.filter((answer) => answer.status === 201);
    expect(good.length).toBeGreaterThan(0);
    const later = await ok(take(receiver, second.code, receiver.businessId, keyAtOnce), 201);
    for (const answer of good) expect(await answer.json()).toEqual(later);
    const [after] =
      await db.admin`select count(*)::int as n from jobs.jobs where business_id = ${receiver.businessId}`;
    expect((after?.n ?? 0) - (before?.n ?? 0)).toBe(2);
  });

  it("Given the sender's own business, when the job is put in it, then 409 `own_business` and the code still works", async () => {
    const sender = await shop("Sender");
    const passed = await passing(sender);
    const before = await counts();

    const answer = await codeOf(take(sender, passed.code, sender.businessId));

    expect(answer).toBe("409 own_business");
    expect(await counts()).toEqual(before);
    await taken(await shop(), passed.code);
  });

  it("Given a person already linked to another business, or a business already linked under another phone, when the job is put in, then 409 `linked_elsewhere` or `already_linked` and nothing is saved", async () => {
    const sender = await shop("Sender");
    const first = await shop("First");
    const other = await shop("Other");
    const rosa = nextPhone();
    await taken(first, (await passing(sender, rosa)).code);
    const sameRosa = await passing(sender, rosa);
    const anotherPhone = await passing(sender);
    const before = await counts();

    const elsewhere = await codeOf(take(other, sameRosa.code, other.businessId));
    const already = await codeOf(take(first, anotherPhone.code, first.businessId));

    expect([elsewhere, already]).toEqual(["409 linked_elsewhere", "409 already_linked"]);
    expect(await counts()).toEqual(before);
    expect((await jobOf(sender, sameRosa.jobId)).status).toBe("accepted");
    await taken(first, sameRosa.code);
  });

  it("Given a person linked to this business before, when a second job is put in it, then it works and there is one link", async () => {
    const sender = await shop("Sender");
    const receiver = await shop();
    const rosa = nextPhone();
    await taken(receiver, (await passing(sender, rosa)).code);

    await taken(receiver, (await passing(sender, rosa)).code);

    const [row] = await db.admin`
      select count(*)::int as n from identity.outside_techs
       where business_id = ${sender.businessId} and partner_business_id = ${receiver.businessId}`;
    expect(row?.n).toBe(1);
  });

  it("Given a code, when anything is logged, then the code is not in it", async () => {
    const receiver = await shop();
    const passed = await passing(await shop("Sender"));
    lines.length = 0;

    await ok(look(receiver, passed.code));
    await taken(receiver, passed.code);
    const used = await (await take(receiver, passed.code, receiver.businessId)).text();

    expect(used).toContain("code_ended");
    expect(used).not.toContain(passed.code);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).not.toContain(passed.code);
    const stored = await db.admin`select i::text as row from platform.idempotency_keys i`;
    expect(stored.map((s) => s.row).join()).not.toContain(passed.code);
  });
});

/** A sender's job passed to a receiver: the copy and its number. */
async function copied() {
  const sender = await shop("Sender");
  const receiver = await shop();
  const passed = await passing(sender);
  const { job } = await taken(receiver, passed.code);
  return { sender, receiver, passed, copy: job };
}

/** Accepted by `techId`, as part b will leave it: only an accepted job can be done now. */
const give = (jobId: string, techId: string) =>
  db.admin.begin(async (tx) => {
    await tx`select jobs.start_copying(${jobId})`;
    await tx`update jobs.jobs set status = 'accepted', tech_id = ${techId}, accepted_at = now() where id = ${jobId}`;
    await tx`select jobs.stop_copying()`;
  });

/** Done, as B723 will leave it: only a done job has a receipt or an amount to correct. */
const finish = (jobId: string, techId: string) =>
  db.admin.begin(async (tx) => {
    await tx`select jobs.start_copying(${jobId})`;
    await tx`update jobs.jobs set status = 'accepted', tech_id = ${techId}, accepted_at = now() where id = ${jobId}`;
    await tx`update jobs.jobs set status = 'on_the_way' where id = ${jobId}`;
    await tx`update jobs.jobs set status = 'arrived' where id = ${jobId}`;
    await tx`
      update jobs.jobs set status = 'done', closed_at = now(), closed_by = ${techId}, amount_cents = 1000,
             payment_method = 'cash', paid_to = 'business', tech_percent = 0, tech_share_cents = 0,
             business_share_cents = 1000, tax_cents = case when tax_basis_points is not null then 0 end
       where id = ${jobId}`;
    await tx`select jobs.stop_copying()`;
  });

/** Every door of the six, as the receiver's owner. */
function doors(s: Shop, jobId: string) {
  const post = (path: string, body: Record<string, unknown>, method = "POST") =>
    codeOf(call(s.bearer, method, path, { businessId: s.businessId, ...body }));
  return {
    edit: () => post(`/v1/jobs/${jobId}`, { notes: "Changed" }, "PATCH"),
    now: () => post(`/v1/jobs/${jobId}/now`, { techId: s.userId }),
    estimate: () =>
      post(`/v1/jobs/${jobId}/estimates`, {
        lines: [{ text: "Rekey", quantity: 1, unitCents: 100 }],
      }),
    invoice: () =>
      post(`/v1/jobs/${jobId}/invoices`, {
        lines: [{ text: "Rekey", quantity: 1, unitCents: 100 }],
      }),
    receipt: () => post(`/v1/jobs/${jobId}/send-receipt`, {}),
    correct: () =>
      post(`/v1/jobs/${jobId}/correct-amount`, { amountCents: 2000, reason: "Typed wrong" }),
  };
}

describe("the wall around a copy", () => {
  it.each(["edit", "now", "estimate", "invoice"] as const)(
    "Given a copy, when edit, do it now, estimate, invoice, receipt or correct amount is tried, then 409 `passed_job` (%s)",
    async (door) => {
      const sender = await shop("Sender");
      const receiver = await shop();
      const passed = await passing(sender, nextPhone(), {
        urgent: false,
        scheduledAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      });
      const { job } = await taken(receiver, passed.code);
      if (door === "now") await give(job.id, receiver.userId);
      const before = await db.admin`select j::text as row from jobs.jobs j where id = ${job.id}`;

      const answer = await doors(receiver, job.id)[door]();

      expect(answer).toBe("409 passed_job");
      expect(await db.admin`select j::text as row from jobs.jobs j where id = ${job.id}`).toEqual(
        before,
      );
    },
  );

  it.each(["receipt", "correct"] as const)(
    "Given a copy, when edit, do it now, estimate, invoice, receipt or correct amount is tried, then 409 `passed_job` (%s, on a done copy)",
    async (door) => {
      const { receiver, copy } = await copied();
      await finish(copy.id, receiver.userId);
      // A receipt needs the business's address before anything else.
      await db.admin`
        update identity.businesses
           set address_street = '412 7th St', address_city = 'Austin', address_region = 'TX',
               address_postal_code = '78701', address_country = 'US'
         where id = ${receiver.businessId}`;

      const answer = await doors(receiver, copy.id)[door]();

      expect(answer).toBe("409 passed_job");
    },
  );

  it("Given a normal job, when the same doors are used, then nothing changed", async () => {
    const { receiver } = await copied();
    const { jobId } = await newJob(receiver, {
      urgent: false,
      scheduledAt: new Date(Date.now() + 2 * 86_400_000).toISOString(),
    });
    const door = doors(receiver, jobId);

    const answers = [await door.edit(), await door.estimate(), await door.invoice()];
    await ok(
      call(receiver.bearer, "POST", `/v1/jobs/${jobId}/assign`, {
        businessId: receiver.businessId,
        techId: receiver.userId,
      }),
    );
    answers.push(await door.now());

    expect(answers).toEqual(["200", "201", "201", "200"]);
  });

  it("Given an open copy, when the receiver exports jobs, then the file has no name or address of its customer", async () => {
    const { receiver } = await copied();
    spreadsheet.built.length = 0;

    const answer = await ok<{ jobs: number }>(
      call(receiver.bearer, "POST", "/v1/exports/jobs", { businessId: receiver.businessId }),
    );

    expect(answer.jobs).toBe(1);
    expect(JSON.stringify(spreadsheet.built)).not.toMatch(/Grace|Cedar/);
  });

  it("Given the id of the hidden customer, when it is opened, edited or erased, then 404", async () => {
    const { receiver, copy } = await copied();
    const [row] = await db.admin`select customer_id from jobs.jobs where id = ${copy.id}`;
    const path = `/v1/customers/${row?.customer_id}`;

    const answers = [
      await codeOf(call(receiver.bearer, "GET", `${path}?businessId=${receiver.businessId}`)),
      await codeOf(
        call(receiver.bearer, "PATCH", path, { businessId: receiver.businessId, name: "New" }),
      ),
      await codeOf(
        call(receiver.bearer, "POST", `${path}/erase`, { businessId: receiver.businessId }),
      ),
    ];

    expect(answers).toEqual(["404 not_found", "404 not_found", "404 not_found"]);
  });
});

describe("who may take a passed job", () => {
  it("Given a caller without `job.assign` or without `team.manage` in the business, when they put the job in it, then 403; a member of neither, 404", async () => {
    const receiver = await shop();
    const passed = await passing(await shop("Sender"));
    const assignsOnly = await memberWith(receiver, ["job.assign", "job.view_all"]);
    const managesOnly = await memberWith(receiver, ["team.manage"]);
    const stranger = await shop("Third");
    const before = await counts();

    const answers = [
      await codeOf(take(assignsOnly, passed.code, receiver.businessId)),
      await codeOf(take(managesOnly, passed.code, receiver.businessId)),
      await codeOf(take(stranger, passed.code, receiver.businessId)),
    ];

    expect(answers).toEqual(["403 permission_denied", "403 permission_denied", "404 not_found"]);
    expect(await counts()).toEqual(before);
  });

  it.each(["job.assign", "team.manage"] as const)(
    "Given a right taken away after the token was made, when they take or repeat a take, then 403 (%s)",
    async (right) => {
      const receiver = await shop();
      const done = await passing(await shop("Sender"));
      const fresh = await passing(await shop("Sender two"));
      const key = randomUUID();
      await ok(take(receiver, done.code, receiver.businessId, key), 201);
      await takeRights(receiver, right);
      const before = await counts();

      const answers = [
        await codeOf(take(receiver, done.code, receiver.businessId, key)),
        await codeOf(take(receiver, fresh.code, receiver.businessId)),
      ];

      expect(answers).toEqual(["403 permission_denied", "403 permission_denied"]);
      expect(await counts()).toEqual(before);
    },
  );

  it("Given a third business, when it uses the id of the copy, the sender's job or the link, then 404", async () => {
    const { sender, receiver, passed, copy } = await copied();
    const third = await shop("Third");
    const mine = `businessId=${third.businessId}`;
    const stop = (jobId: string) =>
      call(third.bearer, "POST", `/v1/jobs/${jobId}/links/${passed.linkId}/stop`, {
        businessId: third.businessId,
      });

    const answers = [
      await codeOf(call(third.bearer, "GET", `/v1/jobs/${copy.id}?${mine}`)),
      await codeOf(call(third.bearer, "GET", `/v1/jobs/${passed.jobId}?${mine}`)),
      await codeOf(stop(passed.jobId)),
      await codeOf(stop(copy.id)),
      await codeOf(
        call(third.bearer, "GET", `/v1/jobs/${copy.id}?businessId=${receiver.businessId}`),
      ),
      await codeOf(
        call(third.bearer, "GET", `/v1/jobs/${passed.jobId}?businessId=${sender.businessId}`),
      ),
    ];

    expect(answers).toEqual(Array(6).fill("404 not_found"));
  });
});
