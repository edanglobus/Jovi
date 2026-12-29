// Invoice PDF, email, resend and download on a real database: the send queues the work, the queue
// item builds, saves and emails, and the routes answer. The vendors are fakes.
// Specs: agent-os/specs/2026-12-22-2107-invoice-pdf-email, 2026-12-23-0002-undo-invoice-paid,
// 2026-12-23-0033-invoice-email-address-cap, 2026-12-23-0321-invoice-email-failed,
// 2026-12-23-0850-invoice-pdf-paid-logo, 2026-12-23-1045-daily-email-cap,
// 2026-12-23-1721-invoice-went-out-paid, 2026-12-24-0040-clean-after-deploy,
// 2026-12-24-0040-invoice-pdf-name, 2026-12-25-1901-email-waits-for-tomorrow,
// 2026-12-26-0430-invoice-waits-paid, 2026-12-26-1400-cancel-invoice
import { createHash, randomUUID } from "node:crypto";
import type { ApiError, Invoice, ListedNotification } from "@jovi/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createFakeEmailSender,
  type EmailMessage,
  EmailSendFailed,
} from "../../../../integrations/email";
import { PdfTooBig } from "../../../../integrations/pdf";
import { createFakeFileStorage, createFakeLogoReader } from "../../../../integrations/storage";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createPostgresRateLimits } from "../../../../platform/rate-limit";
import {
  queueReceipt,
  recordQueries,
  startTestDb,
  type TestDb,
  untilWaiting,
} from "../../../../platform/testing";
import { createStorageCleanup, makeLogoToken } from "../../../files";
import { createDocumentsModule, documentsQueueHandlers } from "../../index";

let db: TestDb;
// One pool for everyone: a pool per person runs Postgres out of connections in a file this long.
let pool: ReturnType<TestDb["openDb"]>;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

// The worker claims any business's due item, so one test's leftovers must not run in the next.
beforeEach(async () => {
  await db.admin`update platform.queue set state = 'done', done_at = now() where state <> 'done'`;
  // The day's email count is one for all businesses (B467), so this file would fill it.
  await db.admin`
    delete from platform.rate_limit_counters
     where name in ('email_once', 'email_per_owner', 'email_total')`;
});

const LINK_SECRET = "test-email-link-secret-0123456789abcdef";

/** One app with its own fakes: every person of a test calls through it, and its queue runs. */
function makeWorld(database = pool) {
  const documents: unknown[] = [];
  /** The logo each document was built with, as the path it was read from. */
  const logos: (string | null)[] = [];
  const logoReads: string[] = [];
  const order: string[] = [];
  const lines: string[] = [];
  const email = createFakeEmailSender();
  const storage = createFakeFileStorage();
  const files = createFakeFileStorage();
  const errors = createFakeErrorReporter();
  /** Keeps each document; the bytes follow the document, as the real writer's do. */
  const pdf = {
    missing: 0,
    async write(document: unknown, logo?: Uint8Array | null) {
      documents.push(structuredClone(document));
      logos.push(logo ? new TextDecoder().decode(logo) : null);
      return {
        bytes: new TextEncoder().encode(`%PDF-fake ${JSON.stringify(document)}`),
        missing: pdf.missing,
      };
    },
  };
  /** Storage as it behaves: a saved file is a row in storage.objects. */
  const writer = {
    async put(input: Parameters<typeof files.put>[0]) {
      await files.put(input);
      order.push("put");
      await db.admin`
        insert into storage.objects (bucket_id, name) values (${input.bucket}, ${input.path})
        on conflict (bucket_id, name) do nothing`;
    },
  };
  const mail = {
    async send(message: EmailMessage) {
      order.push("email");
      return email.send(message);
    },
  };
  const logger = createLogger("debug", {}, (line) => lines.push(line));
  const deps = {
    db: database,
    pdf,
    email: mail,
    storage,
    storageWriter: writer,
    // On, so the emails show the business's logo.
    logoReader: {
      ...createFakeLogoReader(),
      // The "picture" is its own path, so a test sees which logo was read.
      async read({ path }: { path: string }) {
        logoReads.push(path);
        return new TextEncoder().encode(path);
      },
    },
    // The real store: the email limits count inside the send's own transaction.
    rateLimits: createPostgresRateLimits({ db: pool, hmacSecret: "invoice-files-test-secret" }),
    logger,
    errorReporter: errors,
    emailLinks: { secret: LINK_SECRET, publicApiUrl: "https://api.example.com" },
  };
  const app = db.app(deps);
  const invoiceMails = () => email.sent.filter((m) => m.subject.startsWith("Invoice"));
  const puts = () => files.calls.flatMap((c) => (c.op === "put" ? [c] : []));
  return {
    app,
    deps,
    documents,
    logos,
    logoReads,
    order,
    lines,
    email,
    storage,
    files,
    writer,
    pdf,
    errors,
    logger,
    invoiceMails,
    puts,
  };
}
type World = ReturnType<typeof makeWorld>;

interface Person {
  userId: string;
  bearer: string;
  app: ReturnType<TestDb["app"]>;
}

let phoneCount = 0;
const nextPhone = () => `+1512557${String(1000 + phoneCount++).padStart(4, "0")}`;

const call = (who: Person, method: string, path: string, body?: unknown, key?: string) =>
  who.app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${who.bearer}`,
      ...(key ? { "idempotency-key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function person(world: World): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  const { bearer } = await db.tokenFor(userId);
  return { userId, bearer, app: world.app };
}

async function expectStatus(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);
  return response;
}

/** An owner and one tech (Ann) who joined by invite. The business has a phone and an address. */
async function shop(world: World) {
  const signedUp = await person(world);
  const businessId = randomUUID();
  await expectStatus(
    await call(signedUp, "POST", "/v1/businesses", {
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
    201,
  );
  await db.admin`
    update identity.businesses
       set phone = '+15125550100', address_street = '100 Congress Ave', address_unit = 'Suite 5',
           address_city = 'Austin', address_region = 'TX', address_postal_code = '78701',
           address_country = 'US'
     where id = ${businessId}`;
  const owner = { ...signedUp, bearer: (await db.tokenFor(signedUp.userId)).bearer };

  const tech = await person(world);
  const [user] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
  const invite = await expectStatus(
    await call(owner, "POST", "/v1/invites", { businessId, phone: `+${user?.phone}`, name: "Ann" }),
    201,
  );
  const { token } = (await invite.json()) as { token: string };
  await expectStatus(await call(tech, "POST", "/v1/invites/join", { token }), 200);
  const ann = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
  return { businessId, owner, ann, world };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** A new customer each time, unless `phone` names one; many customers may share one `email`. */
async function newJob(s: Shop, { email = "carla@example.com", phone = nextPhone() } = {}) {
  const [type] = await db.admin`
    select id, fields from jobs.job_types where business_id = ${s.businessId} order by sort limit 1`;
  const customFields = Object.fromEntries(
    ((type?.fields ?? []) as { key: string; type: string; required: boolean }[])
      .filter((field) => field.required)
      .map((field) => [field.key, field.type === "number" ? 1 : "x"]),
  );
  const jobId = randomUUID();
  await expectStatus(
    await call(s.owner, "POST", "/v1/jobs", {
      id: jobId,
      businessId: s.businessId,
      phone,
      customerName: "Carla Customer",
      address: "1 Main St, Austin",
      jobTypeId: type?.id,
      urgent: true,
      allowOpenJob: true,
      customFields,
    }),
    201,
  );
  await db.admin`
    update customers.customers set email = ${email}
     where id = (select customer_id from jobs.jobs where id = ${jobId})`;
  return jobId;
}

async function assign(s: Shop, jobId: string) {
  await expectStatus(
    await call(s.owner, "POST", `/v1/jobs/${jobId}/assign`, {
      businessId: s.businessId,
      techId: s.ann.userId,
      allowOverlap: true,
    }),
    200,
  );
}

async function cancelJob(s: Shop, jobId: string) {
  const body = { businessId: s.businessId, reason: "Changed mind" };
  await expectStatus(await call(s.owner, "POST", `/v1/jobs/${jobId}/cancel`, body), 200);
}

/** Ann works the job and closes it done in cash. */
async function closeDone(s: Shop, jobId: string) {
  const [job] = await db.admin`select tech_id from jobs.jobs where id = ${jobId}`;
  if (!job?.tech_id) await assign(s, jobId);
  for (const status of ["on_the_way", "arrived"]) {
    await expectStatus(
      await call(s.ann, "POST", `/v1/jobs/${jobId}/status`, { businessId: s.businessId, status }),
      200,
    );
  }
  const body = {
    businessId: s.businessId,
    result: "done",
    amountCents: 9743,
    parts: [],
    paymentMethod: "cash",
  };
  await expectStatus(await call(s.ann, "POST", `/v1/jobs/${jobId}/close`, body, randomUUID()), 200);
  await s.world.app.outbox.deliverDue();
}

async function eraseCustomer(s: Shop, jobId: string) {
  const [job] = await db.admin`select customer_id from jobs.jobs where id = ${jobId}`;
  const body = { businessId: s.businessId };
  await expectStatus(
    await call(s.owner, "POST", `/v1/customers/${job?.customer_id}/erase`, body),
    200,
  );
}

async function answer(response: Response, status = 200): Promise<Invoice> {
  await expectStatus(response, status);
  return ((await response.json()) as { invoice: Invoice }).invoice;
}

async function refused(response: Response, status: number, code: string) {
  await expectStatus(response, status);
  expect(((await response.json()) as ApiError).error.code).toBe(code);
}

const rekey = [{ text: "Rekey cylinder", quantity: 2, unitCents: 4500 }];

async function draft(s: Shop, body: object = {}, jobId?: string) {
  const job = jobId ?? (await newJob(s));
  const invoice = await answer(
    await call(
      s.owner,
      "POST",
      `/v1/jobs/${job}/invoices`,
      { businessId: s.businessId, lines: rekey, taxBasisPoints: 825, ...body },
      randomUUID(),
    ),
    201,
  );
  return { jobId: job, invoice };
}
const send = (s: Shop, who: Person, id: string, body: object = {}, key: string = randomUUID()) =>
  call(who, "POST", `/v1/invoices/${id}/send`, { businessId: s.businessId, ...body }, key);
const edit = (s: Shop, who: Person, id: string, body: object) =>
  call(who, "PATCH", `/v1/invoices/${id}`, { businessId: s.businessId, ...body });
const resend = (s: Shop, who: Person, id: string, key: string = randomUUID()) =>
  call(who, "POST", `/v1/invoices/${id}/resend`, { businessId: s.businessId }, key);
const link = (s: Shop, who: Person, id: string) =>
  call(who, "GET", `/v1/invoices/${id}/pdf?businessId=${s.businessId}`);
const read = (s: Shop, who: Person, id: string) =>
  call(who, "GET", `/v1/invoices/${id}?businessId=${s.businessId}`);
const byId = async (s: Shop, id: string) => answer(await read(s, s.owner, id));
const ofJob = async (s: Shop, jobId: string) =>
  answer(await call(s.owner, "GET", `/v1/jobs/${jobId}/invoice?businessId=${s.businessId}`));
const revise = async (s: Shop, id: string) =>
  answer(
    await call(
      s.owner,
      "POST",
      `/v1/invoices/${id}/revise`,
      { businessId: s.businessId },
      randomUUID(),
    ),
    201,
  );
const markPaid = async (s: Shop, id: string, paymentMethod = "cash") =>
  answer(
    await call(
      s.owner,
      "POST",
      `/v1/invoices/${id}/pay`,
      { businessId: s.businessId, paymentMethod },
      randomUUID(),
    ),
  );
const undoPaid = async (s: Shop, id: string) =>
  answer(
    await call(
      s.owner,
      "POST",
      `/v1/invoices/${id}/undo-paid`,
      { businessId: s.businessId },
      randomUUID(),
    ),
  );

async function sent(s: Shop, body: object = {}, sendBody: object = {}) {
  const made = await draft(s, body);
  const invoice = await answer(await send(s, s.owner, made.invoice.id, sendBody));
  return { jobId: made.jobId, invoice };
}

/** The owner sends this job's first invoice. */
async function sentFor(s: Shop, jobId: string) {
  const { invoice } = await draft(s, {}, jobId);
  return answer(await send(s, s.owner, invoice.id));
}

interface Item {
  id: string;
  payload: {
    invoiceId: string;
    emailId: string;
    paid: boolean;
    logoId: string | null;
    paidMark?: { on: string; with: string };
  };
  requested_by: string | null;
  state: string;
  tries: number;
}

const items = async (s: Shop) => [
  ...(await db.admin<Item[]>`
    select id, payload, requested_by, state, tries from platform.queue
     where business_id = ${s.businessId} and kind = 'documents.email_invoice'
     order by created_at, id`),
];

/** Runs every waiting invoice item now, a retry's wait skipped. */
async function runQueue(world: World) {
  await db.admin`
    update platform.queue set run_at = now() - interval '1 second'
     where state = 'waiting' and kind = 'documents.email_invoice'`;
  await world.app.queue.runDue();
}

/** A sent invoice whose PDF is saved and whose email went out. */
async function mailed(s: Shop, body: object = {}) {
  const made = await sent(s, body);
  await runQueue(s.world);
  return made;
}

const pathOf = (s: Shop, invoiceId: string) => `${s.businessId}/${invoiceId}.pdf`;

/** Every string and number in the document, whatever shape the builder gives it. */
function words(value: unknown): string[] {
  if (typeof value === "string" || typeof value === "number") return [String(value)];
  if (value && typeof value === "object") return Object.values(value).flatMap(words);
  return [];
}
const textOf = (document: unknown) => words(document).join("\n");

/** The document a file of the fake writer was built from. */
const documentIn = (bytes: Uint8Array | undefined): unknown =>
  JSON.parse(new TextDecoder().decode(bytes).replace("%PDF-fake ", ""));
const emailedDocument = (email: EmailMessage | undefined) =>
  documentIn(email?.attachments?.[0]?.bytes);

const today = () =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

/** What Storage RLS shows this person of the file. */
async function policyShows(userId: string, path: string) {
  return db.admin.begin(async (tx) => {
    const claims = JSON.stringify({ sub: userId, role: "authenticated" });
    await tx`select set_config('request.jwt.claims', ${claims}, true)`;
    await tx`set local role authenticated`;
    const [row] = await tx`
      select count(*)::int as n from storage.objects
       where bucket_id = 'invoices' and name = ${path}`;
    return row?.n as number;
  });
}

async function mayRead(userId: string, path: string) {
  return db.admin.begin(async (tx) => {
    const claims = JSON.stringify({ sub: userId, role: "authenticated" });
    await tx`select set_config('request.jwt.claims', ${claims}, true)`;
    await tx`set local role authenticated`;
    const [row] = await tx`select documents.may_read_invoice('invoices', ${path}) as may`;
    return row?.may as boolean;
  });
}

describe("invoice PDF: the document", () => {
  it('Given a sent invoice 1042 with "Rekey cylinder" 2 x 4500 and tax 825, when its document is made, then it shows the business\'s name, address and phone, "No. 1042", the issue date, the customer\'s name and job address, the line with 2, $45.00 and $90.00, the subtotal, "Tax 8.25%" and the total', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await draft(s);
    await db.admin`update documents.invoices set number = 1042 where id = ${invoice.id}`;
    await answer(await send(s, s.owner, invoice.id));

    await runQueue(world);

    expect(world.documents).toHaveLength(1);
    const parts = words(world.documents[0]);
    const text = textOf(world.documents[0]);
    for (const part of [
      "Lone Star Locks",
      "100 Congress Ave",
      "Suite 5",
      "Austin",
      "TX",
      "78701",
      "No. 1042",
      today(),
      "Carla Customer",
      "1 Main St, Austin",
      "Rekey cylinder",
      "$45.00",
      "$90.00",
      "Subtotal",
      "Tax 8.25%",
      "$97.43",
    ]) {
      expect(text).toContain(part);
    }
    expect(parts).toContain("2");
    expect(text.replace(/\D/g, "")).toContain("5125550100");
  });

  it("Given an invoice with tax 0, no phone or no note, when its document is made, then that part is left out", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await sent(s, { note: "Gate code 9911" });
    await runQueue(world);
    await db.admin`update identity.businesses set phone = null where id = ${s.businessId}`;
    await sent(s, { taxBasisPoints: 0 });

    await runQueue(world);

    expect(world.documents).toHaveLength(2);
    const [full, bare] = world.documents.map(textOf);
    expect(full).toContain("Gate code 9911");
    expect(full).toContain("Tax 8.25%");
    expect(full).toContain("Questions?");
    expect(bare).toContain("Rekey cylinder");
    for (const part of ["Gate code", "Tax", "Questions?", "5550100", "null", "undefined"]) {
      expect(bare).not.toContain(part);
    }
  });

  it('Given an invoice sent unpaid, when its document is made, then it says "Total due" and "Due on receipt"; one sent with cash says "Paid", the date and "Cash"', async () => {
    const world = makeWorld();
    const s = await shop(world);
    await sent(s);
    await runQueue(world);
    await sent(s, {}, { paymentMethod: "cash" });

    await runQueue(world);

    expect(world.documents).toHaveLength(2);
    const [unpaid, paid] = world.documents.map(textOf);
    expect(unpaid).toContain("Total due");
    expect(unpaid).toContain("Due on receipt");
    expect(paid).toContain(`Paid ${today()}`);
    expect(paid).toContain("Cash");
    expect(paid).not.toContain("Total due");
    expect(paid).not.toContain("Due on receipt");
  });

  it("Given an invoice marked paid after it was sent, when its document is made again, then it equals the first one", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    await markPaid(s, invoice.id);
    await db.admin`
      update platform.queue set state = 'waiting', done_at = null
       where id = ${(await items(s))[0]?.id ?? null}`;

    await runQueue(world);

    expect(world.documents).toHaveLength(2);
    expect(world.documents[1]).toEqual(world.documents[0]);
  });

  it("Given a sent invoice, when its document is made, then it holds no customer email or phone", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId } = await mailed(s);

    const [customer] = await db.admin<{ phone: string }[]>`
      select c.phone from customers.customers c join jobs.jobs j on j.customer_id = c.id
       where j.id = ${jobId}`;

    expect(world.documents).toHaveLength(1);
    const text = textOf(world.documents[0]);
    expect(text).toContain("Carla Customer");
    expect(text).not.toContain("carla@example.com");
    expect(text.replace(/\D/g, "")).not.toContain((customer?.phone ?? "").replace("+1", ""));
  });

  it("Given a name with characters the PDF has no letters for, when the item runs, then the log holds the count and never the text", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await sent(s, { note: "שלום" });
    world.pdf.missing = 4;

    await runQueue(world);

    expect(world.lines.map((line) => JSON.parse(line).missing)).toContain(4);
    expect(world.lines.join("\n")).not.toContain("שלום");
  });

  it("Given a document that gives a file over 1 MB, when it is built, then the writer throws and nothing is saved", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await sent(s);
    world.pdf.write = async () => {
      throw new Error("the PDF is over 1 MB");
    };

    await runQueue(world);

    expect(await items(s)).toMatchObject([{ state: "waiting", tries: 1 }]);
    expect(world.puts()).toEqual([]);
    expect(world.invoiceMails()).toEqual([]);
  });
});

describe("invoice send, save and email", () => {
  it("Given a send, when it comes again with the same Idempotency-Key, then no second item is queued", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await draft(s);
    const key = randomUUID();

    await answer(await send(s, s.owner, invoice.id, {}, key));
    await answer(await send(s, s.owner, invoice.id, {}, key));

    expect(await items(s)).toHaveLength(1);
  });

  it("Given the queued item, when it runs, then the PDF is saved at `<business_id>/<invoice_id>.pdf` in `invoices` and then one email goes to the frozen sent_to with that same file attached as invoice-1042.pdf", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await draft(s);
    await db.admin`update documents.invoices set number = 1042 where id = ${invoice.id}`;
    await answer(await send(s, s.owner, invoice.id));
    await db.admin`
      update customers.customers set email = 'new@example.com'
       where id = (select customer_id from jobs.jobs where id = ${jobId})`;

    await runQueue(world);

    expect(world.order).toEqual(["put", "email"]);
    const [put] = world.puts();
    expect(put).toMatchObject({
      bucket: "invoices",
      path: pathOf(s, invoice.id),
      mimeType: "application/pdf",
    });
    const [email] = world.invoiceMails();
    expect(email?.to).toBe("carla@example.com");
    expect(email?.attachments).toEqual([
      { fileName: "invoice-1042.pdf", bytes: put?.bytes, mimeType: "application/pdf" },
    ]);
    expect(await items(s)).toMatchObject([{ state: "done" }]);
  });

  it("Given an invoice email, when it is made, then it has the frozen business name as sender, the total, the frozen postal address, an unsubscribe link and the key invoice-<emailId>", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await sent(s);
    await db.admin`
      update identity.businesses set name = 'New Name Locks', address_street = '9 Oak St'
       where id = ${s.businessId}`;

    await runQueue(world);

    expect(world.invoiceMails()).toHaveLength(1);
    const [email] = world.invoiceMails();
    const [item] = await items(s);
    expect(email?.senderName).toBe("Lone Star Locks");
    expect(email?.subject).toBe("Invoice 1001 from Lone Star Locks");
    for (const part of ["$97.43", "due on receipt", "PDF is attached", "100 Congress Ave"]) {
      expect(email?.text).toContain(part);
    }
    expect(email?.text).not.toContain("9 Oak St");
    expect(email?.unsubscribeUrl).toContain("/email/unsubscribe/");
    expect(email?.idempotencyKey).toBe(`invoice-${item?.payload.emailId}`);
  });

  it("Given an unsubscribed address, when an invoice is sent, then it still gets the invoice", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await db.admin`select messaging.unsubscribe_email(${s.businessId}, 'carla@example.com')`;

    await mailed(s);

    expect(world.invoiceMails().map((m) => m.to)).toEqual(["carla@example.com"]);
  });

  it("Given Storage fails, when the item runs, then nothing is emailed and it throws, so the queue tries again", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await sent(s);
    world.files.fail = "unavailable";

    await runQueue(world);

    expect(world.invoiceMails()).toEqual([]);
    expect(await items(s)).toMatchObject([{ state: "waiting", tries: 1 }]);
    world.files.fail = undefined;
    await runQueue(world);
    expect(world.invoiceMails()).toHaveLength(1);
  });

  it("Given the email provider is unavailable, when the item runs twice, then both tries carry the same key, body and attachment", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await sent(s);
    const tries: EmailMessage[] = [];
    world.email.send = async (message) => {
      tries.push(structuredClone(message));
      throw new EmailSendFailed("unavailable", 503);
    };

    await runQueue(world);
    await runQueue(world);

    expect(tries).toHaveLength(2);
    expect(tries[1]).toEqual(tries[0]);
    expect(tries[0]?.attachments).toHaveLength(1);
    expect(await items(s)).toMatchObject([{ state: "waiting", tries: 2 }]);
  });

  it("Given the invoice is marked paid between two tries, when the item runs again, then the email body is the same", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    const tries: EmailMessage[] = [];
    world.email.send = async (message) => {
      tries.push(structuredClone(message));
      throw new EmailSendFailed("unavailable", 503);
    };

    await runQueue(world);
    await markPaid(s, invoice.id);
    await runQueue(world);

    expect(tries).toHaveLength(2);
    expect(tries[1]).toEqual(tries[0]);
  });

  it.each(["rejected", "not_allowed"] as const)(
    "Given the provider rejects the email or refuses our key (%s), when the item runs, then it is logged and reported with ids only and not tried again",
    async (reason) => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await sent(s);
      world.email.send = async () => {
        throw new EmailSendFailed(reason, 422);
      };

      await runQueue(world);

      expect(await items(s)).toMatchObject([{ state: "done" }]);
      expect(world.errors.captured).toHaveLength(1);
      const reported = JSON.stringify(world.errors.captured[0]?.context);
      expect(reported).toContain(invoice.id);
      const logged = world.lines.filter((line) => line.includes(invoice.id)).join("\n");
      expect(logged).toContain(reason);
      for (const personal of ["carla@example.com", "Carla", "1 Main St"]) {
        expect(`${reported}\n${logged}`).not.toContain(personal);
      }
    },
  );

  it("Given the item's signal is aborted after the save, when it runs, then nothing is emailed and it throws", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    const [item] = await items(s);
    const controller = new AbortController();
    let emails = 0;
    const [handler] = documentsQueueHandlers(
      createDocumentsModule({
        db: pool,
        outbox: { deliverDue: async () => undefined },
        rateLimits: world.deps.rateLimits,
      }),
      {
        pdf: world.pdf,
        writer: {
          put: async (input) => {
            await world.writer.put(input);
            controller.abort();
          },
        },
        sendInvoiceEmail: async () => {
          emails += 1;
        },
        readInvoiceLogo: async () => ({ ok: false, error: "logo_missing" }),
        logger: world.logger,
        errorReporter: world.errors,
      } as Parameters<typeof documentsQueueHandlers>[1],
    );

    const run = handler?.run(
      {
        id: item?.id ?? "",
        businessId: s.businessId,
        kind: "documents.email_invoice",
        payload: item?.payload,
        tries: 1,
      },
      { signal: controller.signal },
    );

    await expect(run).rejects.toThrow();
    expect(world.puts().map((p) => p.path)).toEqual([pathOf(s, invoice.id)]);
    expect(emails).toBe(0);
  });

  it("Given version 1 was replaced before its item ran, when it runs, then its PDF is saved and it is not emailed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice: first } = await sent(s);
    const second = await revise(s, first.id);
    await answer(await send(s, s.owner, second.id));

    await runQueue(world);

    expect(
      world
        .puts()
        .map((p) => p.path)
        .sort(),
    ).toEqual([pathOf(s, first.id), pathOf(s, second.id)].sort());
    const newest = (await items(s)).find((i) => i.payload.invoiceId === second.id);
    expect(world.invoiceMails().map((m) => m.idempotencyKey)).toEqual([
      `invoice-${newest?.payload.emailId}`,
    ]);
  });

  it("Given the sender was removed from the business after the send, when the item runs, then the customer still gets the invoice", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await newJob(s);
    await assign(s, jobId);
    const { invoice } = await draft(s, {}, jobId);
    await answer(await send(s, s.ann, invoice.id));
    await db.admin`
      update identity.memberships set active = false
       where business_id = ${s.businessId} and user_id = ${s.ann.userId}`;

    await runQueue(world);

    expect(world.invoiceMails().map((m) => m.to)).toEqual(["carla@example.com"]);
  });

  it("Given the business changes or removes its logo between two tries, when the item runs again, then the email is the same; a later resend shows the logo of then", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const setLogo = async () => {
      const id = randomUUID();
      await db.admin`
        update files.business_logos set status = 'replaced', ended_at = now()
         where business_id = ${s.businessId} and status = 'ready'`;
      await db.admin`
        insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes, status,
                                          uploaded_by, ready_at)
        values (${id}, ${s.businessId}, 'logo.png', 'image/png', 100, 'ready', ${s.owner.userId}, now())`;
      return id;
    };
    const first = await setLogo();
    const { invoice } = await sent(s);
    const tries: EmailMessage[] = [];
    world.email.send = async (message) => {
      tries.push(structuredClone(message));
      throw new EmailSendFailed("unavailable", 503);
    };

    await runQueue(world);
    const second = await setLogo();
    await runQueue(world);
    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(tries.length).toBeGreaterThanOrEqual(3);
    expect(tries[0]?.html).toContain("/logo/");
    expect(tries[1]).toEqual(tries[0]);
    expect((await items(s)).map((item) => item.payload.logoId)).toEqual([first, second]);
    expect(tries.at(-1)?.html).toContain("/logo/");
    expect(tries.at(-1)?.html).not.toBe(tries[0]?.html);
  });

  it("Given the business was closed before the item ran, when it runs, then no PDF is saved and nothing is emailed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await sent(s);
    await db.admin`update identity.businesses set deleted_at = now() where id = ${s.businessId}`;

    await runQueue(world);

    expect(world.puts()).toEqual([]);
    expect(world.invoiceMails()).toEqual([]);
    expect(await items(s)).toMatchObject([{ state: "done" }]);
  });

  it("Given an InvoiceSent event from before this shipped, when the outbox delivers it, then nothing is built or emailed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await sent(s);
    // Before this shipped the send left the event and no queue item.
    await db.admin`delete from platform.queue where business_id = ${s.businessId}`;

    await world.app.outbox.deliverDue();
    await runQueue(world);

    expect(world.documents).toEqual([]);
    expect(world.invoiceMails()).toEqual([]);
  });

  it("Given an item runs, when it logs, then the log holds ids and reasons and never an address, name, path or text", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s, { note: "Gate code 9911" });
    world.files.fail = "unavailable";
    await runQueue(world);
    world.files.fail = undefined;

    await runQueue(world);

    expect(world.invoiceMails()).toHaveLength(1);
    const logged = world.lines.filter((line) => line.includes(invoice.id)).join("\n");
    expect(logged).not.toBe("");
    for (const personal of [
      "carla@example.com",
      "Carla",
      "1 Main St",
      "Congress",
      "Lone Star",
      "Rekey",
      "Gate code",
      ".pdf",
    ]) {
      expect(world.lines.join("\n")).not.toContain(personal);
    }
  });
});

describe("receipt or invoice", () => {
  /** Closes the job and answers whether a receipt email went out. */
  async function receiptsAfterClose(s: Shop, jobId: string) {
    const before = s.world.email.sent.filter((m) => m.subject.startsWith("Your receipt")).length;
    await closeDone(s, jobId);
    await queueReceipt(db.admin, jobId);
    await s.world.app.outbox.deliverDue();
    return s.world.email.sent.filter((m) => m.subject.startsWith("Your receipt")).length - before;
  }
  const skippedAsInvoiced = (world: World) =>
    world.lines
      .map((line) => JSON.parse(line))
      .filter((e) => e.message === "receipt email skipped" && e.reason === "invoiced").length;

  it("Given a job with an emailed sent or paid invoice, when its receipt is asked for, then no receipt email goes out, reason invoiced", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const unpaid = await mailed(s);
    const paid = await sent(s, {}, { paymentMethod: "cash" });

    const receipts = [
      await receiptsAfterClose(s, unpaid.jobId),
      await receiptsAfterClose(s, paid.jobId),
    ];

    expect(receipts).toEqual([0, 0]);
    expect(skippedAsInvoiced(world)).toBe(2);
  });

  // Spec: agent-os/specs/2026-12-23-0002-undo-invoice-paid
  it("Given a job with an undone emailed invoice, when the job is closed, then no receipt email goes out, reason invoiced", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await mailed(s);
    await markPaid(s, invoice.id);
    await undoPaid(s, invoice.id);

    const receipts = await receiptsAfterClose(s, jobId);

    expect(receipts).toBe(0);
    expect(skippedAsInvoiced(world)).toBe(1);
  });

  it("Given a job with no invoice, or only a draft, when its receipt is asked for, then it goes out", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const bare = await newJob(s);
    const drafted = await draft(s);

    const receipts = [
      await receiptsAfterClose(s, bare),
      await receiptsAfterClose(s, drafted.jobId),
    ];

    expect(receipts).toEqual([1, 1]);
  });

  it("Given a job whose invoice was sent before this shipped, when its receipt is asked for, then it goes out", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await sent(s);
    await beforeShipped(s, invoice.id);

    expect(await receiptsAfterClose(s, jobId)).toBe(1);
  });

  it("Given a closed job whose receipt went out, when an invoice is sent, then the invoice is emailed too", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await newJob(s);
    const receipts = await receiptsAfterClose(s, jobId);
    const { invoice } = await draft(s, {}, jobId);
    await answer(await send(s, s.owner, invoice.id));

    await runQueue(world);

    expect(receipts).toBe(1);
    expect(world.invoiceMails()).toHaveLength(1);
  });

  it("Given another business's job with an invoice, when this business's job closes, then its receipt is not affected", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const other = await shop(world);
    const theirs = await mailed(other);
    const jobId = await newJob(s);

    const receipts = [
      await receiptsAfterClose(s, jobId),
      await receiptsAfterClose(other, theirs.jobId),
    ];

    expect(receipts).toEqual([1, 0]);
  });
});

/** The invoice as the earlier version of the send left it: no item, no new columns. */
async function beforeShipped(s: Shop, invoiceId: string) {
  await db.admin`delete from platform.queue where business_id = ${s.businessId}`;
  const columns = await db.admin`
    select 1 from information_schema.columns
     where table_schema = 'documents' and table_name = 'invoices' and column_name = 'email_asked_at'`;
  if (columns.length === 0) return;
  await db.admin.begin(async (tx) => {
    await tx`set local session_replication_role = replica`;
    await tx`
      update documents.invoices set email_asked_at = null, issued_on = null where id = ${invoiceId}`;
  });
}

describe("invoice resend", () => {
  it("Given a sent or paid invoice, when it is resent, then it answers 200 with the invoice, and one more email goes to the same address with a new key and the same PDF", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const unpaid = (await mailed(s)).invoice;
    const paid = (await sent(s, {}, { paymentMethod: "cash" })).invoice;
    await runQueue(world);

    for (const invoice of [unpaid, paid]) {
      const before = world.invoiceMails().filter((m) => m.subject.includes(`${invoice.number}`));

      const resent = await answer(await resend(s, s.owner, invoice.id));
      await runQueue(world);

      const after = world.invoiceMails().filter((m) => m.subject.includes(`${invoice.number}`));
      expect(resent).toMatchObject({ id: invoice.id, status: invoice.status });
      expect(after).toHaveLength(before.length + 1);
      const [first, again] = [after[0], after.at(-1)];
      expect(again?.to).toBe("carla@example.com");
      expect(again?.idempotencyKey).not.toBe(first?.idempotencyKey);
      expect(again?.attachments).toEqual(first?.attachments);
    }
  });

  it("Given a resend, when it comes again with the same Idempotency-Key, then it answers the invoice as it is now and queues nothing; with another body it answers 409 idempotency_key_reused", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    const other = (await mailed(s)).invoice;
    const key = randomUUID();
    await answer(await resend(s, s.owner, invoice.id, key));
    const queued = (await items(s)).length;
    await markPaid(s, invoice.id);

    const repeat = await resend(s, s.owner, invoice.id, key);
    const reused = await resend(s, s.owner, other.id, key);

    expect((await answer(repeat)).status).toBe("paid");
    await refused(reused, 409, "idempotency_key_reused");
    expect(await items(s)).toHaveLength(queued);
  });

  it("Given an invoice that went out paid, when it is emailed or resent, then the email says it is paid, as its PDF does", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
    // Between the two, as only the newest email of an invoice goes out (B525).
    await runQueue(world);
    await answer(await resend(s, s.owner, invoice.id));

    await runQueue(world);

    expect(world.invoiceMails()).toHaveLength(2);
    for (const mail of world.invoiceMails()) {
      expect(mail.text).toContain("$97.43 paid. Thank you.");
      expect(mail.text).not.toContain("marked paid");
    }
  });

  it("Given a draft, when it is resent, then it answers 409 invoice_draft; a replaced version answers 409 invoice_replaced", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const drafted = (await draft(s)).invoice;
    const { invoice: first } = await sent(s);
    const second = await revise(s, first.id);
    await answer(await send(s, s.owner, second.id));

    await refused(await resend(s, s.owner, drafted.id), 409, "invoice_draft");
    await refused(await resend(s, s.owner, first.id), 409, "invoice_replaced");
  });

  it("Given a sent version 1 with a version 2 draft, or a canceled job, when the sent version is resent, then it works", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice: first } = await mailed(s);
    await revise(s, first.id);
    const canceled = await mailed(s);
    await cancelJob(s, canceled.jobId);

    await answer(await resend(s, s.owner, first.id));
    await answer(await resend(s, s.owner, canceled.invoice.id));
    await runQueue(world);

    expect(world.invoiceMails()).toHaveLength(4);
  });

  it("Given an invoice sent before this shipped, when it is resent, then its PDF is made and it is emailed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    await beforeShipped(s, invoice.id);

    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(world.puts().map((p) => p.path)).toEqual([pathOf(s, invoice.id)]);
    expect(world.invoiceMails()).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-23-0002-undo-invoice-paid
describe("invoice PDF and email after an undo of paid", () => {
  /** What the PDF and the email are made from. */
  const factsOf = async (s: Shop, invoiceId: string) => {
    const [row] = await db.admin`
      select documents.invoice_to_email(${s.businessId}, ${invoiceId}) as facts`;
    return row?.facts as { outcome: string; invoice: { paid_with: string | null } };
  };

  it("Given an invoice marked paid after it was sent, when it is undone and resent, then the email says it is due and the PDF equals the first one", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    await markPaid(s, invoice.id);

    await undoPaid(s, invoice.id);
    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(world.invoiceMails()).toHaveLength(2);
    const [first, again] = world.invoiceMails();
    expect(again?.text).toContain("Total $97.43, due on receipt.");
    expect(again?.text).not.toContain("paid");
    expect(again?.attachments).toEqual(first?.attachments);
  });

  it("Given an invoice that went out paid with cash, when it is undone, then invoice_to_email still answers paid_with cash and its other facts as before, also after it is marked paid again with check", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
    const before = await factsOf(s, invoice.id);

    await undoPaid(s, invoice.id);
    const undone = await factsOf(s, invoice.id);
    await markPaid(s, invoice.id, "check");
    const paidAgain = await factsOf(s, invoice.id);

    expect(before).toMatchObject({ outcome: "ready", invoice: { paid_with: "cash" } });
    expect(undone).toEqual(before);
    expect(paidAgain).toEqual(before);
  });

  it("Given an invoice that went out paid and is undone between two tries of its email, when the item runs again, then the email body and the PDF are the same", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
    const tries: EmailMessage[] = [];
    world.email.send = async (message) => {
      tries.push(structuredClone(message));
      throw new EmailSendFailed("unavailable", 503);
    };

    await runQueue(world);
    await undoPaid(s, invoice.id);
    await runQueue(world);

    expect(tries).toHaveLength(2);
    expect(tries[0]?.text).toContain("$97.43 paid. Thank you.");
    // The message holds the PDF as its attachment.
    expect(tries[1]).toEqual(tries[0]);
    expect(world.documents[1]).toEqual(world.documents[0]);
  });

  it("Given an invoice that went out paid and was undone, when it is resent, then it answers 409 sent_as_paid, queues nothing and counts no email; marked paid again it can be resent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
    await undoPaid(s, invoice.id);

    // More than the 5 emails an hour a job may have: a counted refusal would end in 429.
    for (let n = 0; n < 6; n++) {
      await refused(await resend(s, s.owner, invoice.id), 409, "sent_as_paid");
    }

    expect(await items(s)).toHaveLength(1);
    await markPaid(s, invoice.id, "check");
    for (let n = 0; n < 4; n++) await answer(await resend(s, s.owner, invoice.id));
    expect(await items(s)).toHaveLength(5);
  });

  it('Given an invoice that went out paid and was undone, when it is revised and version 2 is sent unpaid, then version 2\'s PDF says "Total due"', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
    await runQueue(world);
    await undoPaid(s, invoice.id);
    const second = await revise(s, invoice.id);
    await answer(await send(s, s.owner, second.id));

    await runQueue(world);

    expect(world.documents).toHaveLength(2);
    const [first, fixed] = world.documents.map(textOf);
    expect(first).not.toContain("Total due");
    expect(fixed).toContain("Total due");
    expect(fixed).toContain("Due on receipt");
    expect(fixed).not.toContain("Paid");
  });
});

describe("an invoice that went out paid and was undone", () => {
  /** Sent as paid with cash, then the owner undid the mark. */
  async function undoneAfterPaidSend(s: Shop) {
    const made = await draft(s);
    await answer(await send(s, s.owner, made.invoice.id, { paymentMethod: "cash" }));
    return { jobId: made.jobId, undone: await undoPaid(s, made.invoice.id) };
  }

  it("Given an invoice that went out paid, when the paid mark is undone, then the undo, getInvoice and getJobInvoice answer wentOutPaid true, and a resend answers 409 sent_as_paid", async () => {
    const s = await shop(makeWorld());

    const { jobId, undone } = await undoneAfterPaidSend(s);

    expect(undone).toMatchObject({ status: "sent", wentOutPaid: true });
    expect((await byId(s, undone.id)).wentOutPaid).toBe(true);
    expect((await ofJob(s, jobId)).wentOutPaid).toBe(true);
    await refused(await resend(s, s.owner, undone.id), 409, "sent_as_paid");
  });

  it("Given a draft, a sent invoice, one that went out paid and one marked paid after the send and then undone, when they are read, then wentOutPaid is false, and all but the draft can be resent", async () => {
    const s = await shop(makeWorld());
    const unsent = (await draft(s)).invoice;
    const unpaid = (await sent(s)).invoice;
    const outPaid = (await sent(s, {}, { paymentMethod: "cash" })).invoice;
    const paidLater = (await sent(s)).invoice;
    await markPaid(s, paidLater.id);
    await undoPaid(s, paidLater.id);

    const all = [unsent, unpaid, outPaid, paidLater];
    const flags = await Promise.all(all.map(async ({ id }) => (await byId(s, id)).wentOutPaid));

    expect(flags).toEqual([false, false, false, false]);
    for (const { id } of [unpaid, outPaid, paidLater]) await answer(await resend(s, s.owner, id));
  });

  it("Given an undone invoice that went out paid, when it is marked paid again, then wentOutPaid is false and it can be resent; undone again it is true", async () => {
    const s = await shop(makeWorld());
    const { undone } = await undoneAfterPaidSend(s);

    const paidAgain = await markPaid(s, undone.id, "check");
    const resent = await answer(await resend(s, s.owner, undone.id));
    const undoneAgain = await undoPaid(s, undone.id);

    expect(paidAgain.wentOutPaid).toBe(false);
    expect(resent.wentOutPaid).toBe(false);
    expect(undoneAgain.wentOutPaid).toBe(true);
  });

  it("Given an undone invoice that went out paid, when it is revised and version 2 is sent unpaid, then wentOutPaid is false on version 2, as a draft and sent, and on the replaced version 1", async () => {
    const s = await shop(makeWorld());
    const { undone } = await undoneAfterPaidSend(s);

    const second = await revise(s, undone.id);
    const secondSent = await answer(await send(s, s.owner, second.id));
    const first = await byId(s, undone.id);

    expect(second).toMatchObject({ version: 2, status: "draft", wentOutPaid: false });
    expect(secondSent).toMatchObject({ status: "sent", wentOutPaid: false });
    expect(first).toMatchObject({ status: "replaced", wentOutPaid: false });
  });

  it("Given a tech assigned to the job, when they read that undone invoice before and after the close, then wentOutPaid is true and sentTo is null", async () => {
    const s = await shop(makeWorld());
    const { jobId, undone } = await undoneAfterPaidSend(s);
    await assign(s, jobId);

    const before = await answer(await read(s, s.ann, undone.id));
    await closeDone(s, jobId);
    const after = await answer(await read(s, s.ann, undone.id));

    expect(before).toMatchObject({ wentOutPaid: true, sentTo: null });
    expect(after).toMatchObject({ wentOutPaid: true, sentTo: null });
  });

  it("Given a tech of another job or an owner of another business, when they read that undone invoice, then they get 404 not_found", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const other = await shop(world);
    const { undone } = await undoneAfterPaidSend(s);
    await assign(s, await newJob(s));

    await refused(await read(s, s.ann, undone.id), 404, "not_found");
    await refused(await read(s, other.owner, undone.id), 404, "not_found");
    await refused(await read(other, other.owner, undone.id), 404, "not_found");
  });
});

async function tooMany(response: Response) {
  await refused(response.clone(), 429, "rate_limited");
  expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
}

/** Ends every running hour of the invoice email limits. */
async function endTheHour() {
  await db.admin`
    update platform.rate_limit_counters set started_at = now() - interval '2 hours',
           ends_at = now() - interval '1 hour'
     where name like 'invoice_email%'`;
}

describe("invoice email limits", () => {
  it("Given 5 emails of one job's invoice in an hour, when it is resent again, then it answers 429 rate_limited with Retry-After and queues nothing", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    for (let n = 0; n < 4; n++) await answer(await resend(s, s.owner, invoice.id));

    await tooMany(await resend(s, s.owner, invoice.id));

    expect(await items(s)).toHaveLength(5);
  });

  it("Given 5 emails of one job made by revise and send, when the next version is sent or the last one resent, by the owner or the tech, then it answers 429, the version stays a draft and nothing is queued", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await newJob(s);
    await assign(s, jobId);
    let { invoice } = await draft(s, {}, jobId);
    await answer(await send(s, s.owner, invoice.id));
    for (let n = 0; n < 4; n++) {
      invoice = await revise(s, invoice.id);
      await answer(await send(s, s.owner, invoice.id));
    }
    const next = await revise(s, invoice.id);

    await tooMany(await send(s, s.owner, next.id));
    await tooMany(await send(s, s.ann, next.id));
    await tooMany(await resend(s, s.owner, invoice.id));

    expect(await items(s)).toHaveLength(5);
    const rows = await db.admin`
      select status from documents.invoices where id in (${invoice.id}, ${next.id}) order by version`;
    expect(rows.map((row) => row.status)).toEqual(["sent", "draft"]);
  });

  it("Given 30 invoice emails asked for by one person in an hour, when they send or resend one more, then it answers 429 and queues nothing; another person still can", async () => {
    const world = makeWorld();
    const s = await shop(world);
    // An address per job, so only the person's own limit can fill up.
    let addresses = 0;
    const ownInbox = () => newJob(s, { email: `customer${addresses++}@example.com` });
    const jobId = await ownInbox();
    await assign(s, jobId);
    const waiting = (await draft(s, {}, jobId)).invoice;
    const early = await sentFor(s, await ownInbox());
    for (let job = 0; job < 5; job++) {
      const invoice = await sentFor(s, await ownInbox());
      for (let n = 0; n < 4; n++) await answer(await resend(s, s.owner, invoice.id));
    }
    for (let n = 0; n < 4; n++) await sentFor(s, await ownInbox());
    expect(await items(s)).toHaveLength(30);

    await tooMany(await send(s, s.owner, waiting.id));
    await tooMany(await resend(s, s.owner, early.id));

    expect(await items(s)).toHaveLength(30);
    await answer(await send(s, s.ann, waiting.id));
  });

  it("Given a send and a resend, when each comes again with the same Idempotency-Key, also at once, then the repeats count nothing, and they still answer 200 when the limit is full", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await draft(s);
    const [sendKey, resendKey] = [randomUUID(), randomUUID()];
    const atOnce = (ask: () => ReturnType<typeof call>) =>
      Promise.all(Array.from({ length: 8 }, () => ask()));

    for (const got of await atOnce(() => send(s, s.owner, invoice.id, {}, sendKey)))
      await answer(got);
    for (const got of await atOnce(() => resend(s, s.owner, invoice.id, resendKey)))
      await answer(got);
    for (let n = 0; n < 3; n++) await answer(await resend(s, s.owner, invoice.id));

    await tooMany(await resend(s, s.owner, invoice.id));
    await answer(await send(s, s.owner, invoice.id, {}, sendKey));
    await answer(await resend(s, s.owner, invoice.id, resendKey));
    expect(await items(s)).toHaveLength(5);
  });

  // B570
  it("Given a send refused with invoice_changed, when it comes with the new updatedAt and the same Idempotency-Key, then it answers 200 sent, and only that one counts for the email limits", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const seen = (await draft(s)).invoice;
    const now = await answer(await edit(s, s.owner, seen.id, { note: "Theirs" }));
    const key = randomUUID();
    const first = await send(s, s.owner, seen.id, { updatedAt: seen.updatedAt }, key);

    const response = await send(s, s.owner, seen.id, { updatedAt: now.updatedAt }, key);

    await refused(first, 409, "invoice_changed");
    expect(await answer(response)).toMatchObject({ status: "sent", note: "Theirs" });
    // Five emails of one job fill its hour: the send and these four.
    for (let n = 0; n < 4; n++) await answer(await resend(s, s.owner, seen.id));
    await tooMany(await resend(s, s.owner, seen.id));
    expect(await items(s)).toHaveLength(5);
  });

  it("Given a send or resend that is refused, when it is asked for many times, then it counts nothing", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    for (let n = 0; n < 6; n++)
      await refused(await send(s, s.owner, invoice.id), 409, "invoice_frozen");
    const next = await revise(s, invoice.id);
    for (let n = 0; n < 6; n++)
      await refused(await resend(s, s.owner, next.id), 409, "invoice_draft");

    for (let n = 0; n < 4; n++) await answer(await resend(s, s.owner, invoice.id));

    expect(await items(s)).toHaveLength(5);
  });

  it("Given a key whose send was refused by the limit, when it comes again after the hour, then it sends", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    for (let n = 0; n < 4; n++) await answer(await resend(s, s.owner, invoice.id));
    const next = await revise(s, invoice.id);
    const key = randomUUID();
    await tooMany(await send(s, s.owner, next.id, {}, key));
    await endTheHour();

    await answer(await send(s, s.owner, next.id, {}, key));

    expect(await items(s)).toHaveLength(6);
  });
});

describe("invoice email limit per address", () => {
  const CARLA = "carla@example.com";

  /** The owner emails CARLA `emails` times from three jobs of one customer: no job or person is full. */
  async function emailCarla(s: Shop, emails = 10) {
    const phone = nextPhone();
    const invoices: Invoice[] = [];
    for (let n = 0; n < 3; n++) invoices.push(await sentFor(s, await newJob(s, { phone })));
    for (let n = 3; n < emails; n++) {
      await answer(await resend(s, s.owner, (invoices[n % 3] as Invoice).id));
    }
    return { phone, invoices };
  }
  const newDraft = async (s: Shop, customer: { email?: string; phone?: string } = {}) =>
    (await draft(s, {}, await newJob(s, customer))).invoice;
  const statusOf = async (id: string) =>
    (await db.admin`select status from documents.invoices where id = ${id}`)[0]?.status;

  it("Given 10 invoice emails to one address in an hour from three jobs, when an invoice of a fourth job is sent or one of the three is resent, then it answers 429 rate_limited with Retry-After, the draft stays a draft and nothing is queued", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { phone, invoices } = await emailCarla(s);
    const fourth = await newDraft(s, { phone });

    await tooMany(await send(s, s.owner, fourth.id));
    // The third job has 3 of its 5 emails, so only the address can be full.
    await tooMany(await resend(s, s.owner, (invoices[2] as Invoice).id));

    expect(await statusOf(fourth.id)).toBe("draft");
    expect(await items(s)).toHaveLength(10);
  });

  it("Given 10 emails to one address asked for by the owner, when a tech sends their own job's invoice to it, then it answers 429, and the answer has no address", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await emailCarla(s);
    const jobId = await newJob(s);
    await assign(s, jobId);
    const { invoice } = await draft(s, {}, jobId);

    const response = await send(s, s.ann, invoice.id);

    await tooMany(response.clone());
    expect(await response.text()).not.toContain(CARLA);
    expect(await statusOf(invoice.id)).toBe("draft");
  });

  it("Given two customers of one business with the same address, when their invoices are emailed, then they share one count", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const phones = [nextPhone(), nextPhone()];
    for (const phone of phones) {
      const invoice = await sentFor(s, await newJob(s, { phone }));
      for (let n = 0; n < 4; n++) await answer(await resend(s, s.owner, invoice.id));
    }

    for (const phone of phones) {
      await tooMany(await send(s, s.owner, (await newDraft(s, { phone })).id));
    }

    expect(await items(s)).toHaveLength(10);
  });

  it("Given a full address, when an invoice goes to another address, then it is sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await emailCarla(s);
    await tooMany(await send(s, s.owner, (await newDraft(s)).id));
    const other = await newDraft(s, { email: "dot@example.com" });

    const invoice = await answer(await send(s, s.owner, other.id));

    expect(invoice).toMatchObject({ status: "sent", sentTo: "dot@example.com" });
  });

  it("Given an address full in business A, when business B sends an invoice to it, then it is sent", async () => {
    const world = makeWorld();
    const [a, b] = [await shop(world), await shop(world)];
    await emailCarla(a);
    await tooMany(await send(a, a.owner, (await newDraft(a)).id));
    const theirs = await newDraft(b);

    const invoice = await answer(await send(b, b.owner, theirs.id));

    expect(invoice).toMatchObject({ status: "sent", sentTo: CARLA });
  });

  it("Given a full address, when a send is refused by it many times, then the job and person limits count nothing", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await emailCarla(s);
    const jobId = await newJob(s);
    const { invoice } = await draft(s, {}, jobId);

    // With the owner's 10, more than the 30 a person has; also more than the 5 of the job.
    for (let n = 0; n < 21; n++) await tooMany(await send(s, s.owner, invoice.id));

    await db.admin`
      update customers.customers set email = 'dot@example.com'
       where id = (select customer_id from jobs.jobs where id = ${jobId})`;
    await answer(await send(s, s.owner, invoice.id));
    for (let n = 0; n < 4; n++) await answer(await resend(s, s.owner, invoice.id));
    expect(await items(s)).toHaveLength(15);
  });

  it("Given a send that filled the address, when it comes again with the same Idempotency-Key, then it answers 200 and counts nothing", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await emailCarla(s, 9);
    const last = await newDraft(s);
    const key = randomUUID();
    const hits = async () =>
      (
        await db.admin`
          select sum(hits)::int as n from platform.rate_limit_counters
           where name like 'invoice_email%'`
      )[0]?.n;
    await answer(await send(s, s.owner, last.id, {}, key));
    await tooMany(await send(s, s.owner, (await newDraft(s)).id));
    const before = await hits();

    await answer(await send(s, s.owner, last.id, {}, key));

    expect(await hits()).toBe(before);
    expect(await items(s)).toHaveLength(10);
  });

  it("Given a full address, when the hour is over, then the next send works", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await emailCarla(s);
    const next = await newDraft(s);
    await tooMany(await send(s, s.owner, next.id));
    await endTheHour();

    await answer(await send(s, s.owner, next.id));

    expect(await items(s)).toHaveLength(11);
  });

  it("Given sends for several jobs to one address at once with one email left, when they run, then exactly one is sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await emailCarla(s, 9);
    const drafts = [await newDraft(s), await newDraft(s), await newDraft(s), await newDraft(s)];

    const answers = await Promise.all(drafts.map(({ id }) => send(s, s.owner, id)));

    expect(answers.map(({ status }) => status).sort()).toEqual([200, 429, 429, 429]);
    const statuses = await Promise.all(drafts.map(({ id }) => statusOf(id)));
    expect(statuses.sort()).toEqual(["draft", "draft", "draft", "sent"]);
    expect(await items(s)).toHaveLength(10);
  });

  it("Given invoice emails that were counted and one that was refused, when the counters and the log are read, then neither holds the address or its plain sha256", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await emailCarla(s);
    await tooMany(await send(s, s.owner, (await newDraft(s)).id));

    const counters = await db.admin`
      select * from platform.rate_limit_counters where name like 'invoice_email%'`;
    const log = world.lines.join("\n");

    expect(counters.map(({ name }) => name)).toContain("invoice_email_per_address");
    expect(log).toContain("invoice_email_per_address");
    for (const secret of [CARLA, createHash("sha256").update(CARLA).digest("hex")]) {
      expect(JSON.stringify(counters)).not.toContain(secret);
      expect(log).not.toContain(secret);
    }
  });

  it("Given `documents.invoice_inbox` answers null after a send, when the send runs, then it fails, the draft stays a draft and nothing is queued", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const invoice = await newDraft(s);
    const [real] = await db.admin<{ source: string | null }[]>`
      select pg_get_functiondef(to_regprocedure('documents.invoice_inbox(uuid,uuid)')) as source`;
    if (!real?.source) throw new Error("documents.invoice_inbox does not exist");
    await db.admin`
      create or replace function documents.invoice_inbox(business uuid, invoice_id uuid)
      returns text language sql stable security definer set search_path = ''
      as 'select null::text'`;

    try {
      await expectStatus(await send(s, s.owner, invoice.id), 500);
    } finally {
      await db.admin.unsafe(real.source);
    }

    expect(await statusOf(invoice.id)).toBe("draft");
    expect(await items(s)).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-0321-invoice-email-failed (B451)
describe("an invoice email that failed for good", () => {
  /** The provider is down for all 5 tries of what waits, then up again. */
  async function failForGood(world: World) {
    const { send: works } = world.email;
    world.email.send = async () => {
      throw new EmailSendFailed("unavailable", 503);
    };
    for (let n = 0; n < 5; n++) await runQueue(world);
    // The item planned when the email was parked.
    await world.app.queue.runDue();
    world.email.send = works;
  }
  const failedNotices = async (s: Shop) => {
    const path = `/v1/notifications?businessId=${s.businessId}`;
    const response = await expectStatus(await call(s.owner, "GET", path), 200);
    const { items: listed } = (await response.json()) as { items: ListedNotification[] };
    return listed.filter((n) => n.category === "invoice_email_failed");
  };
  async function failedInvoice(s: Shop) {
    const made = await sent(s);
    await failForGood(s.world);
    const { emailFailedAt } = await byId(s, made.invoice.id);
    expect(emailFailedAt, "the invoice is marked").toEqual(expect.any(String));
    return { ...made, emailFailedAt };
  }

  it("Given a provider that is down for 5 tries, when the queue has run, then `getInvoice` and `getJobInvoice` answer `emailFailedAt` and the owner's list has one notice with the job type", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await sent(s);
    const [type] = await db.admin`
      select t.name from jobs.job_types t join jobs.jobs j on j.job_type_id = t.id
       where j.id = ${jobId}`;

    await failForGood(world);

    expect(await items(s)).toMatchObject([{ state: "parked", tries: 5 }]);
    const { emailFailedAt } = await byId(s, invoice.id);
    expect(emailFailedAt).toEqual(expect.any(String));
    expect((await ofJob(s, jobId)).emailFailedAt).toBe(emailFailedAt);
    expect(await failedNotices(s)).toMatchObject([{ jobId, jobTitle: type?.name, readAt: null }]);
  });

  it("Given an invoice whose PDF is over 1 MB (B704), when the item runs once, then the invoice is marked failed, the owner has one notice and the item is not tried again", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await sent(s);
    world.pdf.write = async () => {
      throw new PdfTooBig();
    };

    await runQueue(world);

    expect(await items(s)).toMatchObject([{ state: "done", tries: 1 }]);
    expect((await byId(s, invoice.id)).emailFailedAt).toEqual(expect.any(String));
    expect(await failedNotices(s)).toMatchObject([{ jobId }]);
    expect(world.puts()).toEqual([]);
    expect(world.invoiceMails()).toEqual([]);
  });

  it("Given that failed invoice, when a resend works, then it answers `emailFailedAt` null and it stays null", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await failedInvoice(s);

    const resent = await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(resent.emailFailedAt).toBeNull();
    expect(world.invoiceMails()).toHaveLength(1);
    expect((await byId(s, invoice.id)).emailFailedAt).toBeNull();
  });

  it("Given that failed invoice, when a resend is refused with 429, then `emailFailedAt` stays", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    // The send and 4 resends fill the job's hour.
    for (let n = 0; n < 4; n++) await answer(await resend(s, s.owner, invoice.id));
    await failForGood(world);
    const { emailFailedAt } = await byId(s, invoice.id);
    const queued = (await items(s)).length;

    await tooMany(await resend(s, s.owner, invoice.id));

    expect(emailFailedAt).toEqual(expect.any(String));
    expect((await byId(s, invoice.id)).emailFailedAt).toBe(emailFailedAt);
    expect(await items(s)).toHaveLength(queued);
  });

  it("Given a repeat of a resend with its Idempotency-Key after the new email failed, then nothing is queued and it answers the mark as it is now", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await failedInvoice(s);
    const key = randomUUID();
    const first = await answer(await resend(s, s.owner, invoice.id, key));
    await failForGood(world);
    const queued = (await items(s)).length;

    const repeat = await answer(await resend(s, s.owner, invoice.id, key));

    expect(first.emailFailedAt).toBeNull();
    expect(repeat.emailFailedAt).toEqual(expect.any(String));
    expect(repeat.emailFailedAt).toBe((await byId(s, invoice.id)).emailFailedAt);
    expect(await items(s)).toHaveLength(queued);
  });

  // B570
  it("Given a draft version 2 over a sent version 1, when version 1's email fails, is resent, or version 1 is marked paid and undone, then version 2's updatedAt stays and its edit and send with it answer 200", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice: first } = await sent(s);
    const second = await revise(s, first.id);
    const updatedAt = async () => (await byId(s, second.id)).updatedAt;

    await failForGood(world);
    const failed = await byId(s, first.id);
    const afterFail = await updatedAt();
    await answer(await resend(s, s.owner, first.id));
    await runQueue(world);
    const afterResend = await updatedAt();
    await markPaid(s, first.id);
    const afterPaid = await updatedAt();
    await undoPaid(s, first.id);
    const afterUndo = await updatedAt();

    expect(failed.emailFailedAt, "version 1 is marked").toEqual(expect.any(String));
    expect([afterFail, afterResend, afterPaid, afterUndo]).toEqual(Array(4).fill(second.updatedAt));
    const edited = await answer(
      await edit(s, s.owner, second.id, { note: "Fixed", updatedAt: second.updatedAt }),
    );
    const mailedSecond = await send(s, s.owner, second.id, { updatedAt: edited.updatedAt });
    expect((await answer(mailedSecond)).status).toBe("sent");
  });

  it("Given a resend that holds the job, when the email it follows is settled as failed at the same time, then neither ends in a deadlock", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await sent(s);
    const [item] = await items(s);
    const emailId = item?.payload.emailId ?? "";
    const documents = createDocumentsModule({
      db: pool,
      outbox: { deliverDue: async () => undefined },
      rateLimits: world.deps.rateLimits,
    });

    // As jobs.invoice_job and resend_invoice lock: the job, then the invoice.
    let settling: Promise<unknown> = Promise.resolve();
    await db.admin.begin(async (tx) => {
      const [me] = await tx`select pg_backend_pid() as pid`;
      await tx`select 1 from jobs.jobs where id = ${jobId} for update`;
      settling = documents
        .settleEmail({ businessId: s.businessId, invoiceId: invoice.id, emailId, failed: true })
        .catch((error: unknown) => error);
      await untilWaiting(db.admin, me?.pid as number, 1);
      // Fails at once if the settle took the invoice before it waited for the job.
      await tx`select 1 from documents.invoices where id = ${invoice.id} for update nowait`;
    });

    expect(await settling).toEqual({ outcome: "failed", notifications: 1 });
    expect((await byId(s, invoice.id)).emailFailedAt).toEqual(expect.any(String));
  });
});

// B467. Spec: agent-os/specs/2026-12-23-1045-daily-email-cap
describe("an invoice email over the daily cap", () => {
  it("Given a full day, when an invoice is sent, then the send answers as today, the email goes out after midnight with the same key, and `emailFailedAt` stays null", async () => {
    const world = makeWorld();
    const s = await shop(world);
    // One counted invoice, then the day's total is set to the cap.
    await mailed(s);
    await db.admin`update platform.rate_limit_counters set hits = 40 where name = 'email_total'`;

    const { invoice } = await sent(s);
    await db.admin`
      update platform.queue set run_at = now() - interval '1 second'
       where state = 'waiting' and kind = 'documents.email_invoice'`;
    await world.app.queue.runDue(1);
    const held = world.invoiceMails().length;
    const item = (await items(s)).at(-1);
    // The next day's count starts empty.
    await db.admin`delete from platform.rate_limit_counters where name like 'email%'`;
    await runQueue(world);

    expect(invoice.status).toBe("sent");
    expect(held).toBe(1);
    expect(item).toMatchObject({ state: "waiting", tries: 0 });
    const mails = world.invoiceMails();
    expect(mails).toHaveLength(2);
    expect(mails[1]?.idempotencyKey).toBe(`invoice-${item?.payload.emailId}`);
    const path = `/v1/invoices/${invoice.id}?businessId=${s.businessId}`;
    const now = await answer(await call(s.owner, "GET", path));
    expect(now.emailFailedAt).toBeNull();
  });
});

// B526. Spec: agent-os/specs/2026-12-24-0430-email-cap-fair
describe("an invoice email when Resend's quota is used up", () => {
  it("Given Resend's quota is used up, when a receipt, invoice, estimate, review request or feedback email is sent, then it waits until one minute past UTC midnight, no try is spent and nothing is marked failed (invoice)", async () => {
    const world = makeWorld();
    const s = await shop(world);
    world.email.send = async () => {
      throw new EmailSendFailed("quota", 429);
    };

    const { invoice } = await sent(s);
    const now = new Date();
    await runQueue(world);

    const [row] = await db.admin<{ state: string; tries: number; run_at: Date }[]>`
      select state, tries, run_at from platform.queue
       where business_id = ${s.businessId} and kind = 'documents.email_invoice'`;
    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 1);
    expect(row).toEqual({ state: "waiting", tries: 0, run_at: new Date(midnight) });
    const path = `/v1/invoices/${invoice.id}?businessId=${s.businessId}`;
    const read = await answer(await call(s.owner, "GET", path));
    expect(read.emailFailedAt).toBeNull();
  });
});

describe("invoice download", () => {
  const url = async (response: Response) => {
    await expectStatus(response, 200);
    return (await response.json()) as { url: string; expiresAt: string };
  };

  /** A sent invoice with this number, its PDF saved. */
  async function mailedAs(s: Shop, number: number) {
    const { invoice } = await draft(s);
    await db.admin`update documents.invoices set number = ${number} where id = ${invoice.id}`;
    await answer(await send(s, s.owner, invoice.id));
    await runQueue(s.world);
    return invoice;
  }

  it('Given sent invoice 1042 with its PDF saved, when its link is asked for, then the link is signed with the download name "Invoice 1042.pdf", the caller\'s own token and 60 seconds', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const invoice = await mailedAs(s, 1042);

    const got = await url(await link(s, s.owner, invoice.id));

    expect(world.storage.calls).toEqual([
      {
        op: "signRead",
        bucket: "invoices",
        path: pathOf(s, invoice.id),
        accessToken: s.owner.bearer,
        seconds: 60,
        downloadName: "Invoice 1042.pdf",
      },
    ]);
    expect(got.url).toContain(pathOf(s, invoice.id));
    expect(new URL(got.url).searchParams.getAll("download")).toEqual(["Invoice 1042.pdf"]);
    const seconds = (Date.parse(got.expiresAt) - Date.now()) / 1000;
    expect(seconds).toBeGreaterThan(50);
    expect(seconds).toBeLessThanOrEqual(61);
  });

  it("Given a replaced version with its PDF saved, when its link is asked for, then its name has the invoice's number too", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const first = await mailedAs(s, 1042);
    const second = await revise(s, first.id);
    await answer(await send(s, s.owner, second.id));

    const got = await url(await link(s, s.owner, first.id));

    expect(got.url).toContain(pathOf(s, first.id));
    expect(new URL(got.url).searchParams.getAll("download")).toEqual(["Invoice 1042.pdf"]);
  });

  it("Given a draft, when its link is asked for, then it answers 409 invoice_draft; a sent one with no file yet answers 409 pdf_not_ready, and nothing is signed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const drafted = (await draft(s)).invoice;
    const waiting = (await sent(s)).invoice;

    await refused(await link(s, s.owner, drafted.id), 409, "invoice_draft");
    await refused(await link(s, s.owner, waiting.id), 409, "pdf_not_ready");
    expect(world.storage.calls).toEqual([]);
  });

  it("Given Storage refuses the link, when it is asked for, then it answers 404; unreachable answers 503 storage_unavailable; neither logs the url, path or token", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    const from = world.lines.length;

    world.storage.fail = "refused";
    await refused(await link(s, s.owner, invoice.id), 404, "not_found");
    world.storage.fail = "unavailable";
    await refused(await link(s, s.owner, invoice.id), 503, "storage_unavailable");

    expect(world.storage.calls).toHaveLength(2);
    const logged = world.lines.slice(from).join("\n");
    for (const secret of [`${invoice.id}.pdf`, s.owner.bearer, "token=", "storage.fake.invalid"]) {
      expect(logged).not.toContain(secret);
    }
  });
});

describe("invoice PDF: erase and cleanup", () => {
  const silent = createLogger("fatal", {}, () => undefined);

  /** The nightly item of one business; a removed file leaves storage.objects, as in Storage. */
  async function cleanup(s: Shop) {
    const removed: string[] = [];
    const handler = createStorageCleanup({
      db: pool,
      remover: {
        remove: async ({ bucket, paths }) => {
          for (const path of paths) {
            removed.push(`${bucket}/${path}`);
            await db.admin`
              delete from storage.objects where bucket_id = ${bucket} and name = ${path}`;
          }
        },
      },
      logger: silent,
    });
    await handler.run(
      {
        id: randomUUID(),
        businessId: s.businessId,
        kind: "files.clean_storage",
        payload: {},
        tries: 1,
      },
      { signal: new AbortController().signal },
    );
    return removed.sort();
  }
  const filesOf = (s: Shop, ...ids: string[]) =>
    ids.map((id) => `invoices/${pathOf(s, id)}`).sort();

  /** A sent invoice of a canceled job (an erase needs no open job), its PDF saved. */
  async function erasable(s: Shop) {
    const made = await mailed(s);
    await cancelJob(s, made.jobId);
    return made;
  }

  it("Given a customer erased before the item runs, when it runs, then no PDF is saved and nothing is emailed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId } = await sent(s);
    await cancelJob(s, jobId);
    await eraseCustomer(s, jobId);
    expect(await items(s)).toHaveLength(1);

    await runQueue(world);

    expect(await items(s)).toMatchObject([{ state: "done" }]);
    expect(world.puts()).toEqual([]);
    expect(world.invoiceMails()).toEqual([]);
  });

  it("Given an erased customer, when their invoice is resent or its link is asked for, then it answers 404, and the Storage policy refuses the file", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await erasable(s);
    const path = pathOf(s, invoice.id);
    await expectStatus(await link(s, s.owner, invoice.id), 200);
    expect(await policyShows(s.owner.userId, path)).toBe(1);

    await eraseCustomer(s, jobId);

    await refused(await resend(s, s.owner, invoice.id), 404, "not_found");
    await refused(await link(s, s.owner, invoice.id), 404, "not_found");
    expect(await policyShows(s.owner.userId, path)).toBe(0);
  });

  it("Given an erased customer's PDFs, when the nightly cleanup runs, then exactly those files are removed; a kept customer's PDF stays, however old", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const first = await erasable(s);
    const kept = await mailed(s);
    await db.admin`update storage.objects set created_at = now() - interval '900 days'`;
    await eraseCustomer(s, first.jobId);

    const removed = await cleanup(s);

    expect(removed).toEqual(filesOf(s, first.invoice.id));
    expect(await policyShows(s.owner.userId, pathOf(s, kept.invoice.id))).toBe(1);
  });

  it("Given a PDF saved after the erase, when the next cleanup runs, then it is removed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await sent(s);
    await cancelJob(s, jobId);
    await eraseCustomer(s, jobId);
    expect(await cleanup(s)).toEqual([]);
    await world.writer.put({
      bucket: "invoices",
      path: pathOf(s, invoice.id),
      bytes: new Uint8Array([1]),
      mimeType: "application/pdf",
    });

    expect(await cleanup(s)).toEqual(filesOf(s, invoice.id));
  });

  it("Given the cleanup ran, when it runs again, then those files are not removed again", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await erasable(s);
    await eraseCustomer(s, jobId);

    const first = await cleanup(s);
    const second = await cleanup(s);

    expect(first).toEqual(filesOf(s, invoice.id));
    expect(second).toEqual([]);
  });

  it("Given platform.re_erase runs on a restored copy, when the next cleanup runs, then that customer's PDFs are removed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await erasable(s);
    const [before] = await db.admin`
      select c.id, c.phone from customers.customers c join jobs.jobs j on j.customer_id = c.id
       where j.id = ${jobId}`;
    await eraseCustomer(s, jobId);
    // The restored copy has the values from before the erase; a restore runs no triggers.
    await db.admin.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`
        update customers.customers
           set phone = ${before?.phone}, name = 'Carla Customer', email = 'carla@example.com',
               last_address = '1 Main St', deleted_at = null
         where id = ${before?.id}`;
      await tx`
        update documents.invoices
           set customer_name = 'Carla Customer', job_address = '1 Main St',
               sent_to = 'carla@example.com'
         where id = ${invoice.id}`;
    });
    expect(await cleanup(s)).toEqual([]);
    await db.admin`select platform.re_erase()`;

    expect(await cleanup(s)).toEqual(filesOf(s, invoice.id));
  });
});

// B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
describe("an invoice email that waits for the next day", () => {
  /** One minute past the next UTC midnight. */
  const nextDay = () => {
    const now = new Date();
    return new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 1),
    ).toISOString();
  };
  const waitOf = ({ emailFailedAt, emailWaitsUntil }: Invoice) => ({
    emailFailedAt,
    emailWaitsUntil,
  });
  const NOTHING = { emailFailedAt: null, emailWaitsUntil: null };
  const waits = () => ({ emailFailedAt: null, emailWaitsUntil: nextDay() });
  /** Every waiting email is tried once while the provider answers this. */
  async function triedWhile(world: World, reason: "quota" | "rejected") {
    const { send: works } = world.email;
    world.email.send = async () => {
      throw new EmailSendFailed(reason, 429);
    };
    await runQueue(world);
    world.email.send = works;
  }
  /** A sent invoice held back by Resend's quota, which has room again after. */
  async function waitingInvoice(s: Shop) {
    const made = await sent(s);
    await triedWhile(s.world, "quota");
    return made;
  }
  /** Counts one email, then the day's total is set to the cap. */
  async function fullDay(s: Shop) {
    await mailed(s);
    await db.admin`update platform.rate_limit_counters set hits = 40 where name = 'email_total'`;
  }
  /** What the emails of one invoice say about the money, in order. */
  const said = (world: World) =>
    world.invoiceMails().map((mail) => (/ paid\. Thank you/.test(mail.text) ? "paid" : "due"));

  it("Given a full day, when an invoice is sent and the queue runs, then `getInvoice` and `getJobInvoice` answer `emailWaitsUntil` one minute past the next UTC midnight", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await fullDay(s);

    const { jobId, invoice } = await sent(s);
    await runQueue(world);

    expect(waitOf(invoice)).toEqual(NOTHING);
    expect(waitOf(await byId(s, invoice.id))).toEqual(waits());
    expect(waitOf(await ofJob(s, jobId))).toEqual(waits());
  });

  it("Given Resend's quota is used up, when an invoice email is tried, then it has `emailWaitsUntil` too", async () => {
    const s = await shop(makeWorld());

    const { invoice } = await waitingInvoice(s);

    expect(waitOf(await byId(s, invoice.id))).toEqual(waits());
  });

  it("Given a waiting email, when it goes out the next day, then `emailWaitsUntil` and `emailFailedAt` are null", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await waitingInvoice(s);
    const before = await byId(s, invoice.id);

    await runQueue(world);

    expect(before.emailWaitsUntil).not.toBeNull();
    expect(world.invoiceMails()).toHaveLength(1);
    expect(waitOf(await byId(s, invoice.id))).toEqual(NOTHING);
  });

  it("Given a waiting email, when it fails for good the next day, then `emailFailedAt` is set, `emailWaitsUntil` is null and the owner is told once", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await waitingInvoice(s);
    const before = await byId(s, invoice.id);

    await triedWhile(world, "rejected");
    await runQueue(world);

    expect(before.emailWaitsUntil).not.toBeNull();
    expect(waitOf(await byId(s, invoice.id))).toEqual({
      emailFailedAt: expect.any(String),
      emailWaitsUntil: null,
    });
    const told = await db.admin`
      select user_id from messaging.notifications
       where job_id = ${jobId} and category = 'invoice_email_failed'`;
    expect(told.map((row) => row.user_id)).toEqual([s.owner.userId]);
  });

  it("Given a waiting invoice, when Resend is asked twice with two keys, then both answer 200 with the mark, nothing is queued, and one email goes out the next day", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await waitingInvoice(s);

    const answers = [
      await answer(await resend(s, s.owner, invoice.id)),
      await answer(await resend(s, s.owner, invoice.id)),
    ];
    const queued = (await items(s)).length;
    await runQueue(world);

    expect(answers.map(waitOf)).toEqual([waits(), waits()]);
    expect(queued).toBe(1);
    expect(world.invoiceMails()).toHaveLength(1);
  });

  it("Given a waiting unpaid invoice marked paid since, when Resend is asked, then a new email takes its place and the customer gets only the paid copy", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await waitingInvoice(s);
    await markPaid(s, invoice.id);

    const resent = await answer(await resend(s, s.owner, invoice.id));
    const queued = (await items(s)).length;
    await runQueue(world);

    expect(waitOf(resent)).toEqual(NOTHING);
    expect(queued).toBe(2);
    expect(said(world)).toEqual(["paid"]);
  });

  it("Given a waiting paid invoice whose payment was undone since, when Resend is asked, then the customer gets only the unpaid one", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    await markPaid(s, invoice.id);
    await answer(await resend(s, s.owner, invoice.id));
    await triedWhile(world, "quota");
    await undoPaid(s, invoice.id);

    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(said(world)).toEqual(["due"]);
  });

  it("Given two resends of an invoice before either is tried, when the queue runs, then one email goes out and the older is skipped with `newer_email`, its PDF saved", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    const before = { mails: world.invoiceMails().length, puts: world.puts().length };
    await answer(await resend(s, s.owner, invoice.id));
    await answer(await resend(s, s.owner, invoice.id));
    const [, older, newest] = await items(s);

    await runQueue(world);

    expect(before).toEqual({ mails: 1, puts: 1 });
    expect(world.puts()).toHaveLength(3);
    expect(
      world
        .invoiceMails()
        .slice(1)
        .map((mail) => mail.idempotencyKey),
    ).toEqual([`invoice-${newest?.payload.emailId}`]);
    const skipped = world.lines.filter((line) => line.includes("newer_email"));
    expect(skipped).toHaveLength(1);
    // By its queue item: the logger hides emailId.
    expect(skipped[0]).toContain(older?.id);
  });

  it("Given a failed invoice on a full day, when it is resent, then `emailFailedAt` is null and `emailWaitsUntil` is set once the email is tried", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    await triedWhile(world, "rejected");
    const failed = await byId(s, invoice.id);
    await fullDay(s);

    const resent = await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(failed.emailFailedAt).toEqual(expect.any(String));
    expect(waitOf(resent)).toEqual(NOTHING);
    expect(waitOf(await byId(s, invoice.id))).toEqual(waits());
  });

  // B693. Spec: agent-os/specs/2026-12-26-0430-invoice-waits-paid
  describe("marked paid or undone since", () => {
    it("Given a waiting unpaid invoice marked paid since, when its turn comes, then the customer gets one email, the paid copy, and `emailWaitsUntil` is null", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await waitingInvoice(s);
      await markPaid(s, invoice.id);
      const queuedByPaid = (await items(s)).length;

      await runQueue(world);
      await runQueue(world);

      expect(queuedByPaid).toBe(1);
      expect(said(world)).toEqual(["paid"]);
      expect(textOf(emailedDocument(world.invoiceMails()[0]))).toContain("Cash");
      expect(waitOf(await byId(s, invoice.id))).toEqual(NOTHING);
    });

    it("Given a waiting paid copy whose payment was undone since, when its turn comes, then the customer gets one email that says the total is due", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await sent(s);
      await markPaid(s, invoice.id);
      await answer(await resend(s, s.owner, invoice.id));
      await triedWhile(world, "quota");
      await undoPaid(s, invoice.id);

      await runQueue(world);

      expect(said(world)).toEqual(["due"]);
      expect(textOf(emailedDocument(world.invoiceMails()[0]))).toContain("Total due");
    });

    it("Given a waiting invoice that was sent as paid and undone since, when its turn comes, then the one email and its PDF say the total is due, and the saved PDF stays as sent", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
      await triedWhile(world, "quota");
      await undoPaid(s, invoice.id);

      await runQueue(world);

      expect(said(world)).toEqual(["due"]);
      const emailed = textOf(emailedDocument(world.invoiceMails()[0]));
      expect(emailed).toContain("Total due");
      expect(emailed).not.toContain("Cash");
      const saved = world.puts().map((put) => textOf(documentIn(put.bytes)));
      expect(saved.length).toBeGreaterThan(1);
      expect(saved.filter((text) => !text.includes("Cash"))).toEqual([]);
    });

    it("Given a waiting paid copy that was undone and marked paid with another method, when its turn comes, then the one email's PDF names the new method", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
      await triedWhile(world, "quota");
      await undoPaid(s, invoice.id);
      await markPaid(s, invoice.id, "check");

      await runQueue(world);

      expect(said(world)).toEqual(["paid"]);
      const emailed = textOf(emailedDocument(world.invoiceMails()[0]));
      expect(emailed).toContain("Check");
      expect(emailed).not.toContain("Cash");
    });

    it("Given a waiting invoice marked paid and undone again, when its turn comes, then the email that waited goes out and nothing new is queued", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await waitingInvoice(s);
      const [waited] = await items(s);
      await markPaid(s, invoice.id);
      await undoPaid(s, invoice.id);

      await runQueue(world);

      expect(await items(s)).toHaveLength(1);
      expect(said(world)).toEqual(["due"]);
      expect(world.invoiceMails()[0]?.idempotencyKey).toBe(`invoice-${waited?.payload.emailId}`);
    });

    it("Given a waiting invoice marked paid, when its turn comes and it is held back again, then it waits again, and Resend queues nothing", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await waitingInvoice(s);
      await markPaid(s, invoice.id);
      await triedWhile(world, "quota");
      const queued = (await items(s)).length;

      const resent = await answer(await resend(s, s.owner, invoice.id));

      expect(queued).toBe(2);
      expect(waitOf(resent)).toEqual(waits());
      expect(await items(s)).toHaveLength(2);
      await runQueue(world);
      expect(said(world)).toEqual(["paid"]);
    });

    it("Given a waiting invoice marked paid while a draft of a new version is edited, when its turn comes, then the paid copy of the sent version goes out and the draft does not change", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await waitingInvoice(s);
      const second = await revise(s, invoice.id);
      const lines = [{ text: "Rekey cylinder", quantity: 1, unitCents: 4500 }];
      const edited = await answer(await edit(s, s.owner, second.id, { lines }));
      await markPaid(s, invoice.id);

      await runQueue(world);

      expect(said(world)).toEqual(["paid"]);
      expect(world.invoiceMails()[0]?.text).toContain("$97.43 paid");
      expect(await byId(s, second.id)).toEqual(edited);
    });

    it("Given a waiting invoice, when it is marked paid while the provider has the email, then nothing more is queued or sent", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await waitingInvoice(s);
      const { send: works } = world.email;
      world.email.send = async (message) => {
        await markPaid(s, invoice.id);
        return works(message);
      };

      await runQueue(world);
      await runQueue(world);

      expect(said(world)).toEqual(["due"]);
      expect(await items(s)).toMatchObject([{ state: "done" }]);
    });

    it("Given a waiting invoice whose earlier try failed, when it is marked paid, then the same email goes out with the same key and words", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await sent(s);
      const { send: works } = world.email;
      const tries: EmailMessage[] = [];
      world.email.send = async (message) => {
        tries.push(structuredClone(message));
        // As an answer that never came: the customer may have it.
        throw new EmailSendFailed("unavailable");
      };
      await runQueue(world);
      world.email.send = works;
      await triedWhile(world, "quota");
      const held = await byId(s, invoice.id);
      await markPaid(s, invoice.id);

      await runQueue(world);

      expect(waitOf(held)).toEqual(waits());
      expect(await items(s)).toHaveLength(1);
      expect(world.invoiceMails()).toEqual(tries);
    });

    it("Given an invoice email that went out, when the invoice is marked paid or undone, then nothing is queued", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await waitingInvoice(s);
      await runQueue(world);

      await markPaid(s, invoice.id);
      await runQueue(world);
      await undoPaid(s, invoice.id);
      await runQueue(world);

      expect(await items(s)).toHaveLength(1);
      expect(said(world)).toEqual(["due"]);
    });

    it("Given a waiting invoice marked paid, when the business is closed before its turn comes, then nothing more is queued and nothing is emailed", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await waitingInvoice(s);
      await markPaid(s, invoice.id);
      await db.admin`update identity.businesses set deleted_at = now() where id = ${s.businessId}`;

      await runQueue(world);
      await runQueue(world);

      expect(await items(s)).toMatchObject([{ state: "done" }]);
      expect(world.invoiceMails()).toEqual([]);
    });

    it("Given a waiting invoice, when it is marked paid while its PDF is made, then only the paid copy goes out", async () => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await waitingInvoice(s);
      const { put } = world.writer;
      let marked = false;
      world.writer.put = async (input) => {
        if (!marked) await markPaid(s, invoice.id);
        marked = true;
        await put(input);
      };

      await runQueue(world);

      expect(said(world)).toEqual(["paid"]);
    });
  });
});

// Spec: agent-os/specs/2026-12-23-0850-invoice-pdf-paid-logo
describe("the paid copy of an invoice", () => {
  /** As if it was sent, and maybe marked paid, at these times. A frozen row, so without its trigger. */
  async function happened(invoiceId: string, times: { sent: string; day: string; paid: string }) {
    await db.admin.begin(async (tx) => {
      await tx`set local session_replication_role = replica`;
      await tx`
        update documents.invoices
           set sent_at = ${times.sent}, issued_on = ${times.day}, paid_at = ${times.paid}
         where id = ${invoiceId}`;
    });
  }
  const savedDocuments = (world: World) => world.puts().map((put) => documentIn(put.bytes));

  it('Given that resend, when the queue has run, then the saved PDF is still the one that says "Total due", with the same document as at the send', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    await markPaid(s, invoice.id);

    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    const saved = savedDocuments(world);
    expect(saved).toHaveLength(2);
    expect(textOf(saved[0])).toContain("Total due");
    expect(saved[1]).toEqual(saved[0]);
    expect(world.puts()[1]?.path).toBe(pathOf(s, invoice.id));
    const copy = textOf(emailedDocument(world.invoiceMails()[1]));
    expect(copy).toContain(`Paid ${today()} · Cash`);
    expect(copy).not.toContain("Total due");
  });

  it("Given an invoice sent before PDFs were made, when it is marked paid and resent, then the PDF as it was sent is saved and the paid copy is emailed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    await beforeShipped(s, invoice.id);
    await markPaid(s, invoice.id);

    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    const saved = savedDocuments(world);
    expect(saved).toHaveLength(1);
    expect(textOf(saved[0])).toContain("Total due");
    expect(world.invoiceMails()).toHaveLength(1);
    expect(textOf(emailedDocument(world.invoiceMails()[0]))).toContain(`Paid ${today()} · Cash`);
  });

  it("Given an invoice marked paid at 02:00 UTC by a business in Chicago, when it is resent, then the paid copy has the Chicago day", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    await markPaid(s, invoice.id);
    await happened(invoice.id, {
      sent: "2026-12-22T18:00:00Z",
      day: "2026-12-22",
      paid: "2026-12-25T02:00:00Z",
    });

    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(emailedDocument(world.invoiceMails()[1])).toMatchObject({
      date: "Dec 22, 2026",
      status: "Paid Dec 24, 2026 · Cash",
    });
  });

  it("Given an invoice that went out paid with cash, when it is resent, then the emailed file is the saved one, built once, also after the business changed its time zone", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
    await runQueue(world);
    // 20:00 on Dec 22 in Chicago is Dec 23 in Warsaw.
    const sentAt = "2026-12-23T02:00:00Z";
    await happened(invoice.id, { sent: sentAt, day: "2026-12-22", paid: sentAt });

    for (const zone of ["America/Chicago", "Europe/Warsaw"]) {
      await db.admin`update identity.businesses set time_zone = ${zone} where id = ${s.businessId}`;
      const built = world.documents.length;
      await answer(await resend(s, s.owner, invoice.id));
      await runQueue(world);

      expect((await items(s)).at(-1)?.payload.paidMark).toEqual({ on: "2026-12-22", with: "cash" });
      expect(world.documents).toHaveLength(built + 1);
      const file = world.puts().at(-1)?.bytes;
      expect(world.invoiceMails().at(-1)?.attachments?.[0]?.bytes).toEqual(file);
      expect(documentIn(file)).toMatchObject({ status: "Paid Dec 22, 2026 · Cash" });
    }
  });

  it('Given an invoice that went out paid with cash, was undone and marked paid again with check, when it is resent, then the emailed PDF says the new day and "Check", and the saved one still says "Cash"', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
    await runQueue(world);
    await undoPaid(s, invoice.id);
    await markPaid(s, invoice.id, "check");
    await happened(invoice.id, {
      sent: "2026-12-22T18:00:00Z",
      day: "2026-12-22",
      paid: "2026-12-24T18:00:00Z",
    });

    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(emailedDocument(world.invoiceMails()[1])).toMatchObject({
      status: "Paid Dec 24, 2026 · Check",
    });
    expect(savedDocuments(world)[1]).toMatchObject({ status: "Paid Dec 22, 2026 · Cash" });
  });

  it("Given a paid invoice that was replaced before its item ran, when it runs, then only the PDF as it was sent is saved and nothing is emailed", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    await markPaid(s, invoice.id);
    await answer(await resend(s, s.owner, invoice.id));
    // Only an unpaid invoice can be replaced, so the paid mark is undone first.
    await undoPaid(s, invoice.id);
    const second = await revise(s, invoice.id);
    await answer(await send(s, s.owner, second.id));
    const waiting = (await items(s))[1];

    await runQueue(world);

    expect(waiting?.payload).toMatchObject({ invoiceId: invoice.id, paidMark: { with: "cash" } });
    expect((await items(s)).map((item) => item.state)).toEqual(["done", "done", "done"]);
    const saved = world.puts().filter((put) => put.path === pathOf(s, invoice.id));
    expect(saved).toHaveLength(2);
    expect(textOf(documentIn(saved[1]?.bytes))).toContain("Total due");
    const keys = world.invoiceMails().map((mail) => mail.idempotencyKey);
    expect(keys).toHaveLength(2);
    expect(keys).not.toContain(`invoice-${waiting?.payload.emailId}`);
  });

  it('Given an invoice marked paid, resent and then undone, when its PDF is downloaded, then it says "Total due"; when it is resent, then the emailed PDF and the email say it is due', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    await markPaid(s, invoice.id);
    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);
    await undoPaid(s, invoice.id);

    await expectStatus(await link(s, s.owner, invoice.id), 200);
    const downloaded = savedDocuments(world).at(-1);
    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(textOf(downloaded)).toContain("Total due");
    const mails = world.invoiceMails();
    expect(mails).toHaveLength(3);
    expect(textOf(emailedDocument(mails[1]))).toContain("Paid");
    expect(emailedDocument(mails[2])).toEqual(downloaded);
    expect(mails[2]?.text).toContain("Total $97.43, due on receipt.");
  });

  it.each([
    ["undone", async (s: Shop, id: string) => void (await undoPaid(s, id))],
    [
      "undone and marked paid again with another method",
      async (s: Shop, id: string) => {
        await undoPaid(s, id);
        await markPaid(s, id, "check");
      },
    ],
  ])(
    "Given a resend of a paid invoice, when the paid mark is %s between two tries, then both tries have the same key, body and file",
    async (_, change) => {
      const world = makeWorld();
      const s = await shop(world);
      const { invoice } = await mailed(s);
      await markPaid(s, invoice.id);
      await answer(await resend(s, s.owner, invoice.id));
      const tries: EmailMessage[] = [];
      world.email.send = async (message) => {
        tries.push(structuredClone(message));
        throw new EmailSendFailed("unavailable", 503);
      };

      await runQueue(world);
      await change(s, invoice.id);
      await runQueue(world);

      expect(tries).toHaveLength(2);
      expect(textOf(emailedDocument(tries[0]))).toContain(`Paid ${today()} · Cash`);
      expect(tries[1]).toEqual(tries[0]);
    },
  );

  it('Given an item queued before B452 with paid true and no paidMark, when it runs, then one email goes out that says "$97.43 paid. Thank you." and the PDF is as it was sent', async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await mailed(s);
    await markPaid(s, invoice.id);
    await answer(await resend(s, s.owner, invoice.id));
    await db.admin`
      update platform.queue set payload = payload - 'paidMark'
       where business_id = ${s.businessId} and state = 'waiting'`;

    await runQueue(world);

    expect(world.invoiceMails()).toHaveLength(2);
    const [first, again] = world.invoiceMails();
    for (const body of [again?.text, again?.html]) {
      expect(body).toContain("$97.43");
      expect(body).toMatch(/paid\. Thank you\./i);
      expect(body).toContain("The PDF is attached.");
      expect(body).not.toMatch(/due on receipt/i);
    }
    expect(again?.attachments).toEqual(first?.attachments);
  });

  // Spec: agent-os/specs/2026-12-24-0040-clean-after-deploy
  it("Given the API, when it sends or resends an invoice, then no query it runs sets `documents.paid_mark`", async () => {
    const queries: string[] = [];
    const s = await shop(makeWorld(recordQueries(pool, queries)));

    const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
    await answer(await resend(s, s.owner, invoice.id));

    for (const call of ["documents.send_invoice(", "documents.resend_invoice("]) {
      expect(queries.some((query) => query.includes(call))).toBe(true);
    }
    expect(queries.filter((query) => query.includes("paid_mark"))).toEqual([]);
  });

  it("Given a tech who may resend their job's paid invoice, when they do, then the paid copy goes only to the address it was sent to, sentTo in the answer is null, and the PDF they can open is the one as it was sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const jobId = await newJob(s);
    await assign(s, jobId);
    const invoice = await sentFor(s, jobId);
    await runQueue(world);
    await markPaid(s, invoice.id);
    await db.admin`
      update customers.customers set email = 'new@example.com'
       where id = (select customer_id from jobs.jobs where id = ${jobId})`;

    const resent = await answer(await resend(s, s.ann, invoice.id));
    await runQueue(world);
    const opened = await expectStatus(await link(s, s.ann, invoice.id), 200);

    expect(resent.sentTo).toBeNull();
    expect(world.invoiceMails().map((mail) => mail.to)).toEqual(Array(2).fill("carla@example.com"));
    expect(textOf(emailedDocument(world.invoiceMails()[1]))).toContain(`Paid ${today()} · Cash`);
    expect(((await opened.json()) as { url: string }).url).toContain(pathOf(s, invoice.id));
    const saved = world.puts().at(-1);
    expect(saved?.path).toBe(pathOf(s, invoice.id));
    expect(textOf(documentIn(saved?.bytes))).toContain("Total due");
  });

  it("Given an owner of business A, when they resend business B's paid invoice, then they get 404 and nothing is queued", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const other = await shop(world);
    const { invoice } = await mailed(s);
    await markPaid(s, invoice.id);

    for (const businessId of [other.businessId, s.businessId]) {
      const as = { ...s, businessId };
      await refused(await resend(as, other.owner, invoice.id), 404, "not_found");
    }

    expect(await items(s)).toHaveLength(1);
    expect(await items(other)).toEqual([]);
  });
});

describe("invoice PDF: permissions", () => {
  async function assigned(s: Shop) {
    const jobId = await newJob(s);
    await assign(s, jobId);
    const { invoice } = await draft(s, { note: "Gate code 9911" }, jobId);
    await answer(await send(s, s.owner, invoice.id));
    await runQueue(s.world);
    return { jobId, invoice };
  }

  it("Given a tech assigned to the job, when they resend or open the PDF, then it works and sentTo is null", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await assigned(s);

    const resent = await answer(await resend(s, s.ann, invoice.id));
    await expectStatus(await link(s, s.ann, invoice.id), 200);

    expect(resent.sentTo).toBeNull();
    expect(await policyShows(s.ann.userId, pathOf(s, invoice.id))).toBe(1);
  });

  it("Given a tech's job just closed, when the tech asks for the PDF link, then it answers 404 and the Storage policy refuses the file; the owner still gets both", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await assigned(s);
    const path = pathOf(s, invoice.id);
    await expectStatus(await link(s, s.ann, invoice.id), 200);

    await closeDone(s, jobId);

    await refused(await link(s, s.ann, invoice.id), 404, "not_found");
    expect(await policyShows(s.ann.userId, path)).toBe(0);
    await expectStatus(await link(s, s.owner, invoice.id), 200);
    expect(await policyShows(s.owner.userId, path)).toBe(1);
  });

  it("Given a tech's job just closed, when the tech resends its invoice, then it works and the answer has billTo, note and sentTo null", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await assigned(s);
    await closeDone(s, jobId);

    const resent = await answer(await resend(s, s.ann, invoice.id));

    expect(resent).toMatchObject({ billTo: null, note: null, sentTo: null });
  });

  it("Given a tech not assigned to the job, or an owner of business A with business B's invoice, when they resend or ask for the link, then they get 404 and nothing is signed, and the Storage policy refuses the file", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const other = await shop(world);
    const { invoice } = await mailed(s);
    const path = pathOf(s, invoice.id);
    await expectStatus(await link(s, s.owner, invoice.id), 200);
    const queued = (await items(s)).length;
    world.storage.calls.length = 0;

    for (const [who, businessId] of [
      [s.ann, s.businessId],
      [other.owner, other.businessId],
      [other.owner, s.businessId],
    ] as const) {
      const as = { ...s, businessId };

      await refused(await resend(as, who, invoice.id), 404, "not_found");
      await refused(await link(as, who, invoice.id), 404, "not_found");
      expect(await policyShows(who.userId, path)).toBe(0);
    }
    expect(await items(s)).toHaveLength(queued);
    expect(world.storage.calls).toEqual([]);
  });

  it("Given a person whose role lacks job.close, when they call either route, then they get 403 permission_denied, and the Storage policy answers false without an error", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await assigned(s);
    const path = pathOf(s, invoice.id);
    expect(await mayRead(s.ann.userId, path)).toBe(true);
    await db.admin`
      delete from identity.role_permissions p using identity.memberships m
       where m.business_id = ${s.businessId} and m.user_id = ${s.ann.userId}
         and p.role_id = m.role_id and p.permission_key = 'job.close'`;
    const ann = { ...s.ann, bearer: (await db.tokenFor(s.ann.userId)).bearer };

    await refused(await resend(s, ann, invoice.id), 403, "permission_denied");
    await refused(await link(s, ann, invoice.id), 403, "permission_denied");
    expect(await mayRead(ann.userId, path)).toBe(false);
  });

  it("Given a tech removed from the business after their token was issued, when they call either route, then they get 404", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await assigned(s);
    await expectStatus(await link(s, s.ann, invoice.id), 200);
    await db.admin`
      update identity.memberships set active = false
       where business_id = ${s.businessId} and user_id = ${s.ann.userId}`;

    await refused(await resend(s, s.ann, invoice.id), 404, "not_found");
    await refused(await link(s, s.ann, invoice.id), 404, "not_found");
  });
});

// B591. Spec: agent-os/specs/2026-12-26-1400-cancel-invoice, "Email, receipt and PDF"
describe("the email, receipt and PDF of a canceled invoice", () => {
  const cancel = async (s: Shop, { id, updatedAt }: Invoice) =>
    answer(
      await call(
        s.owner,
        "POST",
        `/v1/invoices/${id}/cancel`,
        { businessId: s.businessId, updatedAt },
        randomUUID(),
      ),
    );
  /** Cancels it as it is now: an email may have moved its updatedAt. */
  const cancelNow = async (s: Shop, id: string) => cancel(s, await byId(s, id));
  const marksOf = ({ canceledAt, emailFailedAt, emailWaitsUntil }: Invoice) => ({
    isCanceled: typeof canceledAt === "string",
    emailFailedAt,
    emailWaitsUntil,
  });
  const NO_MARKS = { isCanceled: true, emailFailedAt: null, emailWaitsUntil: null };
  const skips = (world: World) =>
    world.lines
      .map((line) => JSON.parse(line))
      .filter((entry) => entry.message === "invoice email skipped")
      .map((entry) => entry.reason);
  const failedNotices = async (s: Shop) => {
    const path = `/v1/notifications?businessId=${s.businessId}`;
    const response = await expectStatus(await call(s.owner, "GET", path), 200);
    const { items: listed } = (await response.json()) as { items: ListedNotification[] };
    return listed.filter((n) => n.category === "invoice_email_failed");
  };
  /** Every waiting email is tried once while the provider answers this; `during` runs in the try. */
  async function triedWhile(
    world: World,
    reason: "quota" | "rejected",
    during: () => Promise<unknown> = async () => undefined,
  ) {
    const { send: works } = world.email;
    world.email.send = async () => {
      await during();
      throw new EmailSendFailed(reason, 429);
    };
    await runQueue(world);
    world.email.send = works;
    // The item planned when an email was parked.
    await world.app.queue.runDue();
  }

  it("Given an invoice email still in the queue, when the invoice is canceled before its turn, then the PDF is saved, no email goes out, and the log says canceled", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    await cancel(s, invoice);

    await runQueue(world);

    expect(world.puts().map((put) => put.path)).toEqual([pathOf(s, invoice.id)]);
    expect(world.invoiceMails()).toEqual([]);
    expect(skips(world)).toEqual(["canceled"]);
    expect(await items(s)).toMatchObject([{ state: "done" }]);
  });

  it("Given an invoice canceled while its PDF is made, when the email is about to go out, then it is not sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    const { write } = world.pdf;
    let canceled: Invoice | undefined;
    world.pdf.write = async (document) => {
      canceled ??= await cancel(s, invoice);
      return write(document);
    };

    await runQueue(world);

    expect(canceled?.canceledAt).toEqual(expect.any(String));
    expect(world.puts()).toHaveLength(1);
    expect(world.invoiceMails()).toEqual([]);
    expect(skips(world)).toEqual(["canceled"]);
  });

  it("Given an invoice email held back by the daily limit, when the invoice is canceled and its turn comes, then nothing is sent or queued", async () => {
    const world = makeWorld();
    const s = await shop(world);
    // Its paid mark is undone while it waits: without the cancel a new email takes its place (B693).
    const { invoice } = await sent(s, {}, { paymentMethod: "cash" });
    await triedWhile(world, "quota");
    await undoPaid(s, invoice.id);
    const held = await byId(s, invoice.id);
    await cancel(s, held);

    await runQueue(world);
    await runQueue(world);

    expect(held.emailWaitsUntil).toEqual(expect.any(String));
    expect(world.invoiceMails()).toEqual([]);
    expect(await items(s)).toMatchObject([{ state: "done" }]);
    expect(skips(world)).toEqual(["canceled"]);
  });

  it("Given an invoice canceled while its email is tried, when that email fails for good, then no notice is made and `emailFailedAt` is null", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invoice } = await sent(s);
    let canceled: Invoice | undefined;

    await triedWhile(world, "rejected", async () => {
      canceled = await cancel(s, invoice);
    });

    expect(canceled?.canceledAt).toEqual(expect.any(String));
    expect(await failedNotices(s)).toEqual([]);
    expect(marksOf(await byId(s, invoice.id))).toEqual(NO_MARKS);
    const [row] = await db.admin`
      select email_failed_at from documents.invoices where id = ${invoice.id}`;
    expect(row?.email_failed_at).toBeNull();
  });

  it("Given an invoice whose email failed or waits, when it is canceled, then `emailFailedAt` and `emailWaitsUntil` are null, and a notice given before stays", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const failed = await sent(s);
    await triedWhile(world, "rejected");
    const waiting = await sent(s);
    await triedWhile(world, "quota");
    const before = [await byId(s, failed.invoice.id), await byId(s, waiting.invoice.id)];

    const canceled = [
      await cancelNow(s, failed.invoice.id),
      await cancelNow(s, waiting.invoice.id),
    ];

    expect(before.map((one) => one.emailFailedAt !== null)).toEqual([true, false]);
    expect(before.map((one) => one.emailWaitsUntil !== null)).toEqual([false, true]);
    expect(canceled.map(marksOf)).toEqual([NO_MARKS, NO_MARKS]);
    expect(marksOf(await byId(s, failed.invoice.id))).toEqual(NO_MARKS);
    expect(marksOf(await byId(s, waiting.invoice.id))).toEqual(NO_MARKS);
    expect(await failedNotices(s)).toMatchObject([{ jobId: failed.jobId }]);
  });

  it("Given a canceled invoice, when its PDF is asked for, then it answers the PDF as it was sent; a tech off the job gets 404", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await mailed(s);
    const saved = world.puts();
    await cancel(s, invoice);

    const owners = await link(s, s.owner, invoice.id);
    const offTheJob = await link(s, s.ann, invoice.id);
    await assign(s, jobId);
    const onTheJob = await link(s, s.ann, invoice.id);

    await expectStatus(owners, 200);
    await refused(offTheJob, 404, "not_found");
    await expectStatus(onTheJob, 200);
    // No new file: the one link is to the file of the send.
    expect(saved.map((put) => put.path)).toEqual([pathOf(s, invoice.id)]);
    expect(world.puts()).toEqual(saved);
    expect(world.storage.calls.at(-1)).toMatchObject({ path: pathOf(s, invoice.id) });
  });

  it("Given an open job whose only sent invoice was canceled, when the job is closed with a receipt asked, then the receipt goes out", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { jobId, invoice } = await mailed(s);
    await cancel(s, invoice);
    const receipts = () => world.email.sent.filter((m) => m.subject.startsWith("Your receipt"));

    await closeDone(s, jobId);
    await queueReceipt(db.admin, jobId);
    await world.app.outbox.deliverDue();

    expect(receipts()).toHaveLength(1);
  });
});

// B454. Spec: agent-os/specs/2026-12-26-1700-invoice-logo
describe("which logo is on the invoice PDF", () => {
  /** A new ready logo; the one before is replaced. */
  async function setLogo(s: Shop) {
    const id = randomUUID();
    await db.admin`
      update files.business_logos set status = 'replaced', ended_at = now()
       where business_id = ${s.businessId} and status = 'ready'`;
    await db.admin`
      insert into files.business_logos (id, business_id, file_name, mime_type, size_bytes, status,
                                        uploaded_by, ready_at)
      values (${id}, ${s.businessId}, 'logo.png', 'image/png', 100, 'ready', ${s.owner.userId}, now())`;
    return { id, path: `${s.businessId}/${id}` };
  }

  const providerDown = (world: World) => {
    const send = world.email.send;
    world.email.send = async () => {
      throw new EmailSendFailed("unavailable", 503);
    };
    return () => {
      world.email.send = send;
    };
  };

  it("Given the logo is replaced between two tries, when the item runs again, then it reads the logo of the first try; a later resend has the new one", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const first = await setLogo(s);
    const { invoice } = await sent(s);
    const up = providerDown(world);
    await runQueue(world);
    const second = await setLogo(s);
    up();

    await runQueue(world);
    await answer(await resend(s, s.owner, invoice.id));
    await runQueue(world);

    expect(world.logos).toEqual([first.path, first.path, second.path]);
    expect(world.invoiceMails()).toHaveLength(2);
  });

  it("Given the logo is removed between two tries, when the item runs again, then the PDF has the business name only", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const first = await setLogo(s);
    await sent(s);
    const up = providerDown(world);
    await runQueue(world);
    await expectStatus(await call(s.owner, "DELETE", `/v1/businesses/${s.businessId}/logo`), 204);
    up();

    await runQueue(world);

    expect(world.logos).toEqual([first.path, null]);
    expect(world.logoReads).toEqual([first.path]);
    expect(world.invoiceMails()).toHaveLength(1);
  });

  it("Given a saved PDF, when the logo is replaced, then nothing is queued and the saved file stays as it is", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const first = await setLogo(s);
    await mailed(s);
    const queued = async () =>
      (await db.admin`select id from platform.queue where business_id = ${s.businessId}`).length;
    const before = { queued: await queued(), puts: world.puts().length };

    // Through the app: the owner uploads a new logo.
    const id = randomUUID();
    const logo = `/v1/businesses/${s.businessId}/logo`;
    await expectStatus(
      await call(s.owner, "POST", logo, {
        id,
        fileName: "new.png",
        mimeType: "image/png",
        sizeBytes: 100,
      }),
      201,
    );
    await db.admin`
      insert into storage.objects (bucket_id, name, metadata)
      values ('logos', ${`${s.businessId}/${id}`},
              ${db.admin.json({ size: 100, mimetype: "image/png" })})`;
    await expectStatus(await call(s.owner, "POST", `${logo}/${id}/finish`), 200);
    await world.app.outbox.deliverDue();
    await runQueue(world);

    expect(world.logos).toEqual([first.path]);
    expect({ queued: await queued(), puts: world.puts().length }).toEqual(before);
  });

  it("Given an invoice of business A with the logo id of business B, when its PDF is made, then files.logo_for_invoice answers null and the PDF has the business name only", async () => {
    const world = makeWorld();
    const a = await shop(world);
    const b = await shop(world);
    const other = await setLogo(b);
    await sent(a);
    await db.admin`
      update platform.queue
         set payload = jsonb_set(payload, '{logoId}', to_jsonb(${other.id}::text))
       where business_id = ${a.businessId} and kind = 'documents.email_invoice'`;

    await runQueue(world);

    expect(world.logos).toEqual([null]);
    expect(world.logoReads).toEqual([]);
    expect(world.invoiceMails()).toHaveLength(1);
    const [row] = await db.admin`
      select files.logo_for_invoice(${a.businessId}, ${other.id}) as path`;
    expect(row?.path).toBeNull();
  });

  it("Given a replaced logo, when its public logo link is opened, then it still answers 404", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const first = await setLogo(s);
    await sent(s);
    const link = `/logo/${makeLogoToken(LINK_SECRET, s.businessId, first.id)}`;
    const whileReady = await world.app.request(link);
    await setLogo(s);

    await runQueue(world);
    const replaced = await world.app.request(link);

    // The invoice still reads it.
    expect(world.logos).toEqual([first.path]);
    expect([whileReady.status, replaced.status]).toEqual([302, 404]);
  });
});
