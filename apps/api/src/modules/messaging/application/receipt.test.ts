// B126 acceptance "Email" and "Permissions" (API side): the JobDone listener sends the customer
// one receipt email in the business's name with the receipt link. The database is a fake that
// answers messaging.receipt_email like the real one (supabase/tests/receipt_email.sql); the email
// port is a small fake shaped like integrations/email (the application layer may not import it),
// wrapped like app.ts wraps it (no send inside a transaction). receipt.db.test.ts runs the real
// close through createApp.
// Spec: agent-os/specs/2026-12-19-0135-receipt-email
import { type Cents, PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createInMemoryEventBus } from "../../../platform/events";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createOutboxDeliverer } from "../../../platform/outbox";
import { outsideTransaction } from "../../../platform/outside-transaction";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { TryLater } from "../../../platform/try-later";
import {
  createMessagingModule,
  readReceiptToken,
  readUnsubscribeToken,
  subscribeMessaging,
} from "../index";
import { paidLines } from "./receipt";

type EmailFailReason = "rejected" | "not_allowed" | "unavailable";

/** Same shape as the email port's message (integrations/email/port.ts EmailMessage). */
interface SentEmail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  senderName?: string;
  replyTo?: string;
  unsubscribeUrl?: string;
  idempotencyKey?: string;
}

/** What the email adapters throw (integrations/email/port.ts EmailSendFailed). */
const emailSendFailed = (reason: EmailFailReason) =>
  Object.assign(new Error("Email provider answered 503"), {
    name: "EmailSendFailed",
    reason,
    status: 503,
  });

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OTHER_BUSINESS_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const EVENT = "0193b6a0-7c00-7000-8000-0000000000e1";
const OWNER_EVENT = "0193b6a0-7c00-7000-8000-0000000000e2";
const OUTBOX_ROW = "0193b6a0-7c00-7000-8000-0000000000f1";
const AT = "2026-12-18T03:30:00.000Z";
const SECRET = "test-email-link-secret-0123456789abcdef";
const PUBLIC_API_URL = "https://api.example.com";
const MARIA = "maria@example.com";

const address = {
  street: "412 7th St",
  unit: "Suite 2",
  city: "Austin",
  region: "TX",
  postal_code: "78701",
  country: "US",
};

/**
 * What messaging.receipt_email answers for a done job. Closed 03:30 UTC on Dec 18, which is
 * 9:30 PM on Dec 17 in Chicago: the email must say Dec 17.
 */
/** messaging.email_hash of the address, in hex. */
const INBOX = "a1".repeat(32);
const sendFacts = (change: Record<string, unknown> = {}) => ({
  outcome: "send",
  to: MARIA,
  inbox: INBOX,
  customerName: "Maria Lopez",
  name: "Lock Pros",
  phone: null,
  address,
  suppressed: false,
  number: 1042,
  title: "Lockout",
  amountCents: 37000,
  lines: null,
  taxCents: 0,
  paymentMethod: "card",
  closedAt: "2026-12-18T03:30:00+00:00",
  timeZone: "America/Chicago",
  ...change,
});

const skipped = (reason: string) => ({ outcome: "skipped", reason });

const jobDone = (eventId = EVENT, jobId = JOB) => ({
  name: "JobDone",
  businessId: BUSINESS,
  occurredAt: AT,
  payload: { jobId, eventId },
});

interface LogLine {
  level: string;
  message: string;
  fields: LogFields;
}

/** Keeps every line with the fields of its child loggers, so a test reads what would be written. */
function recordingLogger(lines: LogLine[], bound: LogFields = {}): Logger {
  const line =
    (level: string) =>
    (message: string, fields: LogFields = {}) => {
      lines.push({ level, message, fields: { ...bound, ...fields } });
    };
  return {
    debug: line("debug"),
    info: line("info"),
    warn: line("warn"),
    error: line("error"),
    fatal: line("fatal"),
    child: (fields) => recordingLogger(lines, { ...bound, ...fields }),
  };
}

// B148: the logo link the files module makes (PUBLIC_API_URL/logo/<token>), stable per logo.
const LOGO = "0193b6a0-7c00-7000-8000-0000000000d1";
const fakeLogoUrl = (businessId: string, logoId: string): string | null =>
  `${PUBLIC_API_URL}/logo/v1.fake-${businessId}-${logoId}`;

/** B692: one minute past the next UTC midnight, when a held back email may go. */
const UNTIL = new Date("2026-12-19T00:01:00.000Z");
type HeldBy = "cap" | "quota";
/** A cap whose day is full. */
const fullDay = () => ({
  ...createTestEmailCap(),
  takeOrWait: async () => {
    throw new TryLater(UNTIL);
  },
});

/** Throws like a database that is down when this query calls one of the functions set to true. */
function failOn(text: string, failing: Record<string, boolean>) {
  for (const [name, fails] of Object.entries(failing))
    if (fails && text.includes(name)) throw new Error("db down");
}

function setup({
  facts = sendFacts() as Record<string, unknown>,
  emailFails,
  dbFails = false,
  markFails = false,
  heldBy,
  holdFails = false,
  failedMarkFails = false,
  logoUrl = fakeLogoUrl,
}: {
  facts?: Record<string, unknown>;
  emailFails?: EmailFailReason;
  dbFails?: boolean;
  /** B319: saving the receipt sent mark fails (messaging.mark_receipt_sent). */
  markFails?: boolean;
  /** B692: what holds the email back until UNTIL, our cap or the provider's quota. */
  heldBy?: HeldBy;
  /** B692: saving the wait fails (messaging.hold_receipt). */
  holdFails?: boolean;
  /** B692: saving the failure fails (messaging.mark_receipt_failed). */
  failedMarkFails?: boolean;
  /** B148: the files module's logoUrl door; null when the logo reader is `off`. */
  logoUrl?: (businessId: string, logoId: string) => string | null;
} = {}) {
  let claimed: unknown[] = [];
  /** B319: the order of sends and marks, to read that the mark comes after the send. */
  const steps: string[] = [];
  const db = createFakeDb((text) => {
    failOn(text, { hold_receipt: holdFails, mark_receipt_failed: failedMarkFails });
    if (text.includes("claim_events")) {
      const rows = claimed;
      claimed = [];
      return rows;
    }
    if (text.includes("event_delivered") || text.includes("event_failed")) return [];
    if (text.includes("receipt_email")) {
      if (dbFails) throw new Error("db down");
      return [{ answer: facts }];
    }
    if (text.includes("mark_receipt_sent")) {
      if (markFails) throw new Error("db down");
      steps.push("mark");
      return [{}];
    }
    return [];
  });
  const sent: SentEmail[] = [];
  const email = outsideTransaction("email", {
    async send(message: SentEmail) {
      if (heldBy === "quota") throw new TryLater(UNTIL);
      if (emailFails) throw emailSendFailed(emailFails);
      steps.push("send");
      sent.push(structuredClone(message));
      return { providerMessageId: `fake-${sent.length}` };
    },
  });
  const lines: LogLine[] = [];
  const logger = recordingLogger(lines);
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    emailCap: heldBy === "cap" ? fullDay() : createTestEmailCap(),
    uses: createTestUses(),
    db,
    push: { send: async () => undefined },
    logger,
    errorReporter: reporter,
    emailLinks: { secret: SECRET, publicApiUrl: PUBLIC_API_URL },
    pushReceipts: { read: async () => new Map() },
    email,
    logoUrl,
  } as Parameters<typeof createMessagingModule>[0]);
  const bus = createInMemoryEventBus();
  subscribeMessaging(bus, messaging);
  const deliverer = createOutboxDeliverer({ db, bus, logger, errorReporter: reporter });
  /** The outbox claims one row of this event and runs its listeners, as after a commit. */
  const deliver = async (event = jobDone()) => {
    claimed = [
      {
        id: OUTBOX_ROW,
        business_id: event.businessId,
        name: event.name,
        payload: event.payload,
        occurred_at: event.occurredAt,
        attempts: 1,
      },
    ];
    await deliverer.deliverDue();
  };
  const marked = (step: "event_delivered" | "event_failed") =>
    db.calls.filter((call) => call.text.includes(step)).length;
  const factCalls = () => db.calls.filter((call) => call.text.includes("receipt_email"));
  /** B319: the calls that save the receipt sent mark. */
  const markCalls = () => db.calls.filter((call) => call.text.includes("mark_receipt_sent"));
  /** B692: each saved wait as [caller, business, job, until]. */
  const holds = () =>
    db.calls
      .filter((call) => call.text.includes("hold_receipt"))
      .map((call) => [
        call.userId,
        ...call.params.slice(0, 2),
        new Date(call.params[2] as string | Date),
      ]);
  /** B692: each saved failure as [caller, business, job]. */
  const failures = () =>
    db.calls
      .filter((call) => call.text.includes("mark_receipt_failed"))
      .map((call) => [call.userId, ...call.params]);
  return {
    sent,
    lines,
    reporter,
    bus,
    deliver,
    marked,
    factCalls,
    markCalls,
    steps,
    holds,
    failures,
  };
}

/** B722: the key ends in a digest of the customer's address. */
const keyOfSend = (id: string) => new RegExp(`^receipt-${id}-[0-9a-f]{16}$`);

const RECEIPT_PREFIX = `${PUBLIC_API_URL}/r/`;

/** The receipt link in the text ("Your receipt: <link>"), or "" when there is none. */
const receiptLinkOf = (text: string) =>
  text.match(/https:\/\/api\.example\.com\/r\/[A-Za-z0-9._-]+/)?.[0] ?? "";

const footerOf = (name: string, url: string) =>
  [
    "--",
    name,
    "412 7th St, Suite 2",
    "Austin, TX 78701",
    "US",
    `You get this email because you gave your email to ${name}.`,
    // B325, spec 2026-12-23-0041-terms-privacy-pages (Emails)
    `Sent with ${PRODUCT_NAME} for ${name}.`,
    `Privacy: ${PUBLIC_API_URL}/privacy`,
    `Unsubscribe: ${url}`,
  ].join("\n");

// Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1009)
describe("paidLines", () => {
  const cents = (amount: number) => amount as Cents;
  const job = { title: "Lockout", amountCents: cents(25900) };

  it("Given no lines, then it is the job with the whole amount", () => {
    expect(paidLines({ ...job, lines: null })).toEqual([{ label: "Lockout", value: "$259.00" }]);
  });

  it("Given a fee and two of a part, then the job's own price, the fee and the part; with no fee there is no fee line", () => {
    const parts = [{ name: "Deadbolt", quantity: 2, amountCents: cents(7500) }];
    const lines = { jobCents: cents(13500), serviceFeeCents: cents(4900), parts };

    expect(paidLines({ ...job, lines })).toEqual([
      { label: "Lockout", value: "$135.00" },
      { label: "Service fee", value: "$49.00" },
      { label: "Deadbolt x2", value: "$75.00" },
    ]);
    const noFee = { ...lines, serviceFeeCents: cents(0) };
    expect(paidLines({ ...job, lines: noFee }).map(({ label }) => label)).toEqual([
      "Lockout",
      "Deadbolt x2",
    ]);
  });
});

describe("receipt email", () => {
  it('Given a customer with an email and a done job "Lockout" of $370.00 in business "Lock Pros", when JobDone is delivered, then one email goes to that address with subject "Your receipt from Lock Pros", senderName "Lock Pros", and text that greets her and thanks her for choosing Lock Pros', async () => {
    const { deliver, sent, marked } = setup();

    await deliver();

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: MARIA,
      subject: "Your receipt from Lock Pros",
      senderName: "Lock Pros",
    });
    expect(sent[0]?.text).toMatch(/^Hi Maria,\n\nThanks for choosing Lock Pros\./);
    expect(sent[0]?.replyTo).toBeUndefined();
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given that email, when its text is read, then it has the job type, the close date in the business's time zone, how it was paid, the lines and the receipt link, and ends with the B125 footer (business name, address, why line, unsubscribe link)", async () => {
    const { deliver, sent } = setup();

    await deliver();

    const text = String(sent[0]?.text);
    const link = receiptLinkOf(text);
    const url = String(sent[0]?.unsubscribeUrl);
    expect(text).toContain("Lockout");
    expect(text).toContain("Dec 17, 2026");
    expect(text).not.toContain("Dec 18");
    expect(text).toContain("$370.00\nPaid by card, Dec 17, 2026");
    expect(text).toContain("Lockout: $370.00\nTotal: $370.00");
    expect(text).toContain(`Your receipt: ${link}`);
    expect(link.startsWith(RECEIPT_PREFIX)).toBe(true);
    expect(readReceiptToken(SECRET, link.slice(RECEIPT_PREFIX.length))).toEqual({
      businessId: BUSINESS,
      jobId: JOB,
      inbox: INBOX,
    });
    expect(
      readUnsubscribeToken(SECRET, url.slice(`${PUBLIC_API_URL}/email/unsubscribe/`.length)),
    ).toEqual({ businessId: BUSINESS, email: MARIA });
    expect(text.endsWith(footerOf("Lock Pros", url))).toBe(true);
  });

  it("Given that email, when its html is read, then it has the amount and what it was for, the receipt link as a link, and the B125 footer", async () => {
    const { deliver, sent } = setup();

    await deliver();

    const html = String(sent[0]?.html);
    const link = receiptLinkOf(String(sent[0]?.text));
    const url = String(sent[0]?.unsubscribeUrl);
    expect(link).not.toBe("");
    let from = 0;
    for (const part of [
      "Thanks for choosing Lock Pros.",
      ">$370.00<",
      "Paid by card, Dec 17, 2026",
      "Lockout",
      ">Total<",
      `href="${link}"`,
      "Open the receipt",
      "412 7th St, Suite 2",
      "Austin, TX 78701",
      "You get this email because you gave your email to Lock Pros.",
      `href="${url}"`,
    ]) {
      const at = html.indexOf(part, from);
      expect(at, part).toBeGreaterThanOrEqual(from);
      from = at + part.length;
    }
    expect(html.lastIndexOf("<a ")).toBe(html.lastIndexOf(`<a href="${url}"`));
  });

  it('Given that email, when its html is read, then a business or job type name with < > & " is escaped', async () => {
    const business = 'Locks <b>&</b> "Keys"';
    const jobType = "Lock<i>out</i>";
    const { deliver, sent } = setup({ facts: sendFacts({ name: business, title: jobType }) });

    await deliver();

    const html = String(sent[0]?.html);
    expect(html).not.toContain(business);
    expect(html).not.toContain(jobType);
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("<i>");
    expect(html).toContain("Thanks for choosing Locks &lt;b&gt;&amp;&lt;/b&gt; &quot;Keys&quot;.");
    expect(html).toContain("Lock&lt;i&gt;out&lt;/i&gt;");
    expect(sent[0]?.subject).toBe(`Your receipt from ${business}`);
  });

  it("Given a customer with no email, when JobDone is delivered, then nothing is sent and the event is done", async () => {
    const { deliver, sent, marked, factCalls } = setup({ facts: skipped("no_email") });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(marked("event_delivered")).toBe(1);
    expect(marked("event_failed")).toBe(0);
  });

  it("Given an address on the business's unsubscribe list, when JobDone is delivered, then the receipt is still sent", async () => {
    const { deliver, sent, marked } = setup({ facts: sendFacts({ suppressed: true }) });

    await deliver();

    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toBe("Your receipt from Lock Pros");
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a business with no postal address, when JobDone is delivered, then nothing is sent (skipped, no_address)", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({
      facts: sendFacts({ address: null }),
    });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "no_address")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a deleted job or a removed business, when JobDone is delivered, then nothing is sent", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({ facts: skipped("not_found") });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "not_found")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it('Given the same JobDone delivered twice, when both sends go out, then both carry idempotencyKey "receipt-<eventId>-<address digest>" and the same text and html', async () => {
    const { deliver, sent } = setup();

    await deliver();
    await deliver();

    expect(sent).toHaveLength(2);
    expect(sent.map((message) => message.idempotencyKey)).toEqual([
      expect.stringMatching(keyOfSend(EVENT)),
      expect.stringMatching(keyOfSend(EVENT)),
    ]);
    expect(sent[1]?.text).toBe(sent[0]?.text);
    expect(sent[1]?.html).toBe(sent[0]?.html);
    expect(sent[1]?.unsubscribeUrl).toBe(sent[0]?.unsubscribeUrl);
  });

  it("Given the email provider answers unavailable, when the listener runs, then it throws so the outbox retries", async () => {
    const { bus, deliver, marked, factCalls } = setup({ emailFails: "unavailable" });

    const run = bus.publish(jobDone());
    await expect(run).rejects.toMatchObject({ name: "EmailSendFailed", reason: "unavailable" });
    await deliver();

    expect(factCalls()).toHaveLength(2);
    expect(marked("event_failed")).toBe(1);
    expect(marked("event_delivered")).toBe(0);
  });

  it("Given the database fails while reading the facts, when the listener runs, then it throws so the outbox retries", async () => {
    const { bus, sent, factCalls } = setup({ dbFails: true });

    const run = bus.publish(jobDone());

    await expect(run).rejects.toThrow();
    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
  });

  it.each(["rejected", "not_allowed"] as const)(
    "Given the email provider answers rejected or not_allowed (%s), when the listener runs, then it does not throw, and the error is logged and reported",
    async (reason) => {
      const { bus, lines, reporter, factCalls } = setup({ emailFails: reason });

      const run = bus.publish(jobDone());

      await expect(run).resolves.toBeUndefined();
      expect(factCalls()).toHaveLength(1);
      expect(lines.some((line) => line.level === "error" || line.level === "warn")).toBe(true);
      expect(reporter.captured).toHaveLength(1);
      const written = JSON.stringify([lines, reporter.captured.map((c) => c.context)]);
      expect(written).not.toContain(MARIA);
      expect(written).not.toContain("Your receipt");
    },
  );

  it.each([
    ["send", sendFacts(), "sent"],
    ["suppressed, still sent", sendFacts({ suppressed: true }), "sent"],
    ["no_email", skipped("no_email"), "no_email"],
    ["no_address", sendFacts({ address: null }), "no_address"],
    ["not_found", skipped("not_found"), "not_found"],
  ] as const)(
    "Given any send or skip (%s), when the log lines are read, then they have jobId, eventId and the reason, and never the address, a name, the subject, the text or the token",
    async (_case, facts, reason) => {
      const { deliver, lines, reporter, sent } = setup({ facts: facts as Record<string, unknown> });

      await deliver();

      const own = lines.filter(
        (line) => line.fields.jobId === JOB && line.fields.eventId === EVENT,
      );
      expect(own.length).toBeGreaterThan(0);
      expect(own.some((line) => line.fields.reason === reason)).toBe(true);
      const written = JSON.stringify([lines, reporter.captured]);
      const link = receiptLinkOf(String(sent[0]?.text ?? ""));
      const tokens = [
        link,
        link.slice(RECEIPT_PREFIX.length),
        String(sent[0]?.unsubscribeUrl ?? ""),
      ].filter((secret) => secret.length > 0);
      for (const secret of [
        MARIA,
        "Lock Pros",
        "Your receipt",
        "Thanks for choosing",
        "412 7th St",
        "$370.00",
        ...tokens,
      ]) {
        expect(written, secret).not.toContain(secret);
      }
    },
  );
});

describe("receipt email permissions", () => {
  it("Given a JobDone of business A naming a job of business B, when it is delivered, then nothing is sent (not_found)", async () => {
    const { deliver, sent, factCalls, lines } = setup({ facts: skipped("not_found") });

    await deliver(jobDone(EVENT, OTHER_BUSINESS_JOB));

    expect(factCalls()[0]?.params).toEqual([BUSINESS, OTHER_BUSINESS_JOB, EVENT]);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "not_found")).toBe(true);
  });

  it("Given the tech or the owner closed the job, when JobDone is delivered, then the same email goes (the business sends it, not the person)", async () => {
    const { deliver, sent, factCalls } = setup();

    await deliver(jobDone(EVENT));
    await deliver(jobDone(OWNER_EVENT));

    expect(factCalls().map((call) => call.userId)).toEqual(["system", "system"]);
    expect(sent).toHaveLength(2);
    const [byTech, byOwner] = sent.map(({ idempotencyKey: _key, ...message }) => message);
    expect(byOwner).toEqual(byTech);
  });
});

// B148: the business logo at the top of the email, next to the business name. The SQL answer
// carries `logoId` (files.current_logo); the link comes from the files module (logoUrl).
// Spec: agent-os/specs/2026-12-21-0730-business-logo
/** The `<img>` tags of an html part with their src and alt. */
const logoImagesOf = (html: string) =>
  [...html.matchAll(/<img\b[^>]*>/gi)].map(([tag]) => ({
    tag,
    src: /\bsrc="([^"]*)"/.exec(tag)?.[1]?.replace(/&amp;/g, "&"),
    alt: /\balt="([^"]*)"/.exec(tag)?.[1],
  }));

/** Sends the email once with these facts and logo door; gives the message. */
async function sentWith(facts: Record<string, unknown>, logoUrl = fakeLogoUrl) {
  const { deliver, sent } = setup({ facts, logoUrl });
  await deliver();
  return sent[0];
}

describe("The receipt email logo (B148)", () => {
  it("Given the business has a logo, when the email is sent, then its html starts with the logo image and the business name, in the place of the initials", async () => {
    const without = await sentWith(sendFacts());

    const withLogo = await sentWith(sendFacts({ logoId: LOGO }));

    const html = String(withLogo?.html);
    const plain = String(without?.html);
    expect(plain).not.toBe("undefined");
    const body = "Hi Maria,";
    const header = html.slice(0, html.indexOf(body));
    expect(html.slice(header.length)).toBe(plain.slice(plain.indexOf(body)));
    expect(logoImagesOf(header)).toEqual([
      expect.objectContaining({ src: fakeLogoUrl(BUSINESS, LOGO), alt: "" }),
    ]);
    expect(header).toMatch(/width="48"/);
    expect(header).toMatch(/height="48"/);
    expect(header.indexOf("<img")).toBeLessThan(header.indexOf("Lock Pros"));
    expect(
      header
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    ).toBe("Lock Pros");
  });

  it("Given the business has a logo, when the email is sent, then its text part is the same as with no logo", async () => {
    const without = await sentWith(sendFacts());

    const withLogo = await sentWith(sendFacts({ logoId: LOGO }));

    expect(logoImagesOf(String(withLogo?.html))).toHaveLength(1);
    expect(withLogo?.text).toBe(without?.text);
    expect(withLogo?.text).not.toContain("/logo/");
  });

  it("Given the business has no logo, when the email is sent, then its html is the same as today", async () => {
    const today = await sentWith(sendFacts());

    const noLogo = await sentWith(sendFacts({ logoId: null }));

    expect(noLogo?.html).toBe(today?.html);
    expect(logoImagesOf(String(noLogo?.html))).toEqual([]);
  });

  it("Given the business has a logo and the logo reader is `off`, when the email is sent, then it shows no logo link and its html is the same as with no logo", async () => {
    const today = await sentWith(sendFacts());

    const off = await sentWith(sendFacts({ logoId: LOGO }), () => null);

    expect(logoImagesOf(String(off?.html))).toEqual([]);
    expect(String(off?.html)).not.toContain("/logo/");
    expect(off?.html).toBe(today?.html);
  });

  it("Given the same logo, when the email is sent twice (a retry), then both carry the same html", async () => {
    const first = await sentWith(sendFacts({ logoId: LOGO }));

    const again = await sentWith(sendFacts({ logoId: LOGO }));

    expect(logoImagesOf(String(first?.html))).toHaveLength(1);
    expect(again?.html).toBe(first?.html);
  });

  it("Given the business has a logo, when the email is sent, then the logs hold no logo link", async () => {
    const { deliver, lines } = setup({ facts: sendFacts({ logoId: LOGO }) });

    await deliver();

    expect(JSON.stringify(lines)).not.toContain("/logo/");
  });
});

// B319: the JobDone listener saves a "receipt sent" mark after the email goes out, so Past job's
// Timeline can read "Closed · receipt sent". Assumed door (the builder writes it):
// ReceiptRepo.markSent runs `select messaging.mark_receipt_sent($1, $2)` with [businessId, jobId]
// and no caller. That one row per job keeps the first time is checked on the real database
// (receipt.repo.db.test.ts, supabase/tests/receipt_sent_mark.sql).
// Spec: agent-os/specs/2026-12-21-1122-receipt-sent-mark
describe("The receipt sent mark (B319)", () => {
  it("Given a done job whose customer gave an email, when the JobDone listener sends the receipt, then the job is marked receipt sent after the send", async () => {
    const { deliver, sent, markCalls, steps, marked } = setup();

    await deliver();

    expect(sent).toHaveLength(1);
    expect(markCalls()).toHaveLength(1);
    expect(markCalls()[0]).toMatchObject({ userId: "system", params: [BUSINESS, JOB] });
    expect(steps).toEqual(["send", "mark"]);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a done job whose customer gave no email, when the listener runs, then no receipt sent mark is saved", async () => {
    const { deliver, sent, markCalls, factCalls, marked } = setup({ facts: skipped("no_email") });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(markCalls()).toHaveLength(0);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a suppressed (unsubscribed) address, when the listener sends the receipt, then the job is marked receipt sent (a receipt still goes out)", async () => {
    const { deliver, sent, markCalls, steps } = setup({ facts: sendFacts({ suppressed: true }) });

    await deliver();

    expect(sent).toHaveLength(1);
    expect(markCalls()).toHaveLength(1);
    expect(markCalls()[0]?.params).toEqual([BUSINESS, JOB]);
    expect(steps).toEqual(["send", "mark"]);
  });

  it.each(["rejected", "not_allowed"] as const)(
    "Given the provider refuses the send for good (not retried, %s), when the listener runs, then no receipt sent mark is saved",
    async (reason) => {
      const { bus, markCalls, factCalls } = setup({ emailFails: reason });

      const run = bus.publish(jobDone());

      await expect(run).resolves.toBeUndefined();
      expect(factCalls()).toHaveLength(1);
      expect(markCalls()).toHaveLength(0);
    },
  );

  it("Given the provider is unavailable, when the listener runs, then no mark is saved and the listener throws so the outbox retries", async () => {
    const { bus, deliver, markCalls, marked, factCalls } = setup({ emailFails: "unavailable" });

    const run = bus.publish(jobDone());
    await expect(run).rejects.toMatchObject({ name: "EmailSendFailed", reason: "unavailable" });
    await deliver();

    expect(factCalls()).toHaveLength(2);
    expect(markCalls()).toHaveLength(0);
    expect(marked("event_failed")).toBe(1);
    expect(marked("event_delivered")).toBe(0);
  });

  it("Given saving the mark fails, when the listener runs, then it throws so the outbox retries", async () => {
    const { bus, deliver, sent, markCalls, marked } = setup({ markFails: true });

    const run = bus.publish(jobDone());
    await expect(run).rejects.toThrow("db down");
    await deliver();

    expect(sent).toHaveLength(2);
    expect(markCalls()).toHaveLength(2);
    expect(sent.map((message) => message.idempotencyKey)).toEqual([
      expect.stringMatching(keyOfSend(EVENT)),
      expect.stringMatching(keyOfSend(EVENT)),
    ]);
    expect(marked("event_failed")).toBe(1);
    expect(marked("event_delivered")).toBe(0);
  });

  it("Given the same JobDone twice, when the listener sends both times, then one mark is saved, with the first time", async () => {
    const { deliver, sent, markCalls, steps } = setup();

    await deliver();
    await deliver();

    expect(sent).toHaveLength(2);
    expect(steps).toEqual(["send", "mark", "send", "mark"]);
    // Both marks name the job, not the event: the database keeps one row, the first time.
    expect(markCalls().map((call) => call.params)).toEqual([
      [BUSINESS, JOB],
      [BUSINESS, JOB],
    ]);
  });

  it("Given a mark for a job of business A, when business B's job with the same id is read, then it has no mark", async () => {
    const { deliver, markCalls } = setup();

    await deliver(jobDone(EVENT, OTHER_BUSINESS_JOB));

    // The mark is saved under the event's business only; the read side is in the db tests.
    expect(markCalls().map((call) => call.params)).toEqual([[BUSINESS, OTHER_BUSINESS_JOB]]);
  });
});

// B692: the job says that its receipt waits or failed. Assumed door (the builder writes it), both with
// no caller: `messaging.hold_receipt($1, $2, $3)` with [businessId, jobId, until] and
// `messaging.mark_receipt_failed($1, $2)` with [businessId, jobId]. What they write is in
// supabase/tests/receipt_email_waits.sql.
// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits
describe("a receipt that waits or failed (B692)", () => {
  const warnings = (lines: LogLine[]) => lines.filter((line) => line.level === "warn");

  it.each(["cap", "quota"] as const)(
    "Given a full day or Resend's quota used up (%s), when the receipt is tried, then the wait is saved with the time of the `TryLater` and the same `TryLater` is thrown",
    async (heldBy) => {
      const { bus, sent, holds, failures, markCalls } = setup({ heldBy });

      const run = bus.publish(jobDone());

      await expect(run).rejects.toMatchObject({ name: "TryLater", at: UNTIL });
      expect(holds()).toEqual([["system", BUSINESS, JOB, UNTIL]]);
      expect([sent, failures(), markCalls()]).toEqual([[], [], []]);
    },
  );

  it("Given a wait that can't be saved, then the email still waits and one warning is logged with no address or name", async () => {
    const { bus, lines, reporter, holds } = setup({ heldBy: "cap", holdFails: true });

    const run = bus.publish(jobDone());

    // Any other error would spend one of the event's tries.
    await expect(run).rejects.toMatchObject({ name: "TryLater", at: UNTIL });
    expect(holds()).toHaveLength(1);
    // One message for every email, so a log search finds them all; the field says which.
    expect(warnings(lines)).toMatchObject([
      { message: "email wait not saved", fields: { jobId: JOB, what: "receipt email" } },
    ]);
    expect(JSON.stringify([lines, reporter.captured])).not.toMatch(/maria|example\.com|Lock Pros/i);
  });

  it.each([
    ["rejected", { emailFails: "rejected" }],
    ["not_allowed", { emailFails: "not_allowed" }],
    ["no postal address", { facts: sendFacts({ address: null }) }],
  ] as const)(
    "Given the provider refuses the receipt, or the business has no postal address, then the receipt is marked failed (%s)",
    async (_why, world) => {
      const { bus, sent, holds, failures, markCalls } = setup(world);

      await bus.publish(jobDone());

      expect(failures()).toEqual([["system", BUSINESS, JOB]]);
      expect([sent, holds(), markCalls()]).toEqual([[], [], []]);
    },
  );

  // shape.md, "API": a failed mark that can't be saved throws, so the outbox tries again.
  it("Given a refused receipt whose failure can't be saved, then the error is thrown, so it is tried again", async () => {
    const { bus, failures } = setup({ emailFails: "rejected", failedMarkFails: true });

    const run = bus.publish(jobDone());

    await expect(run).rejects.toThrow("db down");
    expect(failures()).toHaveLength(1);
  });

  it("Given the provider is down, then nothing is marked and the error is thrown, so it is tried again", async () => {
    const down = setup({ emailFails: "unavailable" });
    const refused = setup({ emailFails: "rejected" });

    const run = down.bus.publish(jobDone());
    await expect(run).rejects.toMatchObject({ name: "EmailSendFailed", reason: "unavailable" });
    await refused.bus.publish(jobDone());

    expect([down.holds(), down.failures(), down.markCalls()]).toEqual([[], [], []]);
    // The control: a refusal is marked.
    expect(refused.failures()).toHaveLength(1);
  });

  it("Given no saved email, or an invoice emailed instead, then nothing is marked", async () => {
    const noEmail = setup({ facts: skipped("no_email") });
    const invoiced = setup({ facts: skipped("invoiced") });
    const noAddress = setup({ facts: sendFacts({ address: null }) });

    for (const { bus } of [noEmail, invoiced, noAddress]) await bus.publish(jobDone());

    for (const { holds, failures, markCalls } of [noEmail, invoiced]) {
      expect([holds(), failures(), markCalls()]).toEqual([[], [], []]);
    }
    // The control: a skip that is a failure is marked.
    expect(noAddress.failures()).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt
describe("A receipt the owner sent (B717)", () => {
  const SEND = "0197a000-0000-7000-8000-0000000000aa";
  const asked = () => ({ ...jobDone(), payload: { ...jobDone().payload, sendId: SEND } });

  it("Given a sendId, then it is the email's idempotency key, so sending again is a new email", async () => {
    const { bus, sent } = setup();

    await bus.publish(asked());

    expect(sent.map((one) => one.idempotencyKey)).toEqual([expect.stringMatching(keyOfSend(SEND))]);
  });

  it("Given the email was removed or an invoice was emailed before it ran, then it is marked failed", async () => {
    for (const reason of ["no_email", "invoiced"] as const) {
      const { bus, sent, failures } = setup({ facts: skipped(reason) });

      await bus.publish(asked());

      expect(sent).toEqual([]);
      expect(failures()).toEqual([["system", BUSINESS, JOB]]);
    }
  });
});

// Spec: agent-os/specs/2026-12-26-0900-tax-on-top (B718)
describe("A receipt with tax", () => {
  it("Given a taxed job, then the email says the total, and the tax on its own line", async () => {
    const { bus, sent } = setup({ facts: sendFacts({ taxCents: 3053 }) });

    await bus.publish(jobDone());

    expect(sent[0]?.text).toContain("Lockout: $370.00\nTax: $30.53\nTotal: $400.53");
  });
});
