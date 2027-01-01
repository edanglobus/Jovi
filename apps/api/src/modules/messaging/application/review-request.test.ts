// B201 acceptance "Review request handler" and "Permissions" (API side), and the B127 email lines
// moved from the ReviewRequestDue listener to the 'messaging.review_request' queue item: the
// queue worker runs the item through the handler messaging exports (messagingQueueHandlers),
// which sends the customer one email in the business's name with the direct Google "write a
// review" link. The database is a fake that answers platform.claim_queue with the item and
// messaging.review_request_email like the real one (supabase/tests/review_request_email.sql);
// the email port is a small fake shaped like integrations/email (the application layer may not
// import it), wrapped like app.ts wraps it (no send inside a transaction).
// review-request.repo.db.test.ts runs a real close through the worker.
// Specs: agent-os/specs/2026-12-19-0430-scheduled-sends-queue,
// agent-os/specs/2026-12-19-0215-review-request-email
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import type { EventBus } from "../../../platform/events";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { outsideTransaction } from "../../../platform/outside-transaction";
import { createQueueWorker } from "../../../platform/queue";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { TryLater } from "../../../platform/try-later";
import {
  createMessagingModule,
  messagingQueueHandlers,
  readUnsubscribeToken,
  subscribeMessaging,
} from "../index";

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
const QUEUE_ITEM = "0193b6a0-7c00-7000-8000-0000000000f1";
const SECRET = "test-email-link-secret-0123456789abcdef";
const PUBLIC_API_URL = "https://api.example.com";
const MARIA = "maria@example.com";
/** B722: the key ends with a digest of the address. */
const KEY = new RegExp(`^review-request-${JOB}-[0-9a-f]{16}$`);
const PLACE_ID = "ChIJabc-123_x";
const REVIEW_LINK = `https://search.google.com/local/writereview?placeid=${PLACE_ID}`;

const address = {
  street: "412 7th St",
  unit: "Suite 2",
  city: "Austin",
  region: "TX",
  postal_code: "78701",
  country: "US",
};

/** What messaging.review_request_email answers for a done job closed 2 to 24 hours ago. */
const sendFacts = (change: Record<string, unknown> = {}) => ({
  outcome: "send",
  to: MARIA,
  customerName: "Maria Lopez",
  techName: "Dani Levi",
  name: "Lock Pros",
  phone: null,
  address,
  suppressed: false,
  placeId: PLACE_ID,
  ...change,
});

const skipped = (reason: string) => ({ outcome: "skipped", reason });

/** A 'messaging.review_request' row as platform.claim_queue answers it (system work, no requester). */
const reviewRequestItem = (jobId = JOB) => ({
  id: QUEUE_ITEM,
  business_id: BUSINESS,
  kind: "messaging.review_request",
  payload: { jobId },
  tries: 1,
  state: "waiting",
  requested_by: null,
  run_at: "2026-12-18T07:35:00.000Z",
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
  heldBy,
  holdFails = false,
  logoUrl = fakeLogoUrl,
}: {
  facts?: Record<string, unknown>;
  emailFails?: EmailFailReason;
  dbFails?: boolean;
  /** B692: what holds the email back until UNTIL, our cap or the provider's quota. */
  heldBy?: HeldBy;
  /** B692: saving the wait fails (messaging.hold_review_request). */
  holdFails?: boolean;
  /** B148: the files module's logoUrl door; null when the logo reader is `off`. */
  logoUrl?: (businessId: string, logoId: string) => string | null;
} = {}) {
  let due: unknown[] = [];
  const db = createFakeDb((text) => {
    failOn(text, { hold_review_request: holdFails });
    if (text.includes("claim_queue")) return due.splice(0, 1);
    if (text.includes("queue_failed")) return [{ state: "waiting" }];
    if (text.includes("queue_done")) return [];
    if (text.includes("review_request_email")) {
      if (dbFails) throw new Error("db down");
      return [{ answer: facts }];
    }
    return [];
  });
  const sent: SentEmail[] = [];
  const email = outsideTransaction("email", {
    async send(message: SentEmail) {
      if (heldBy === "quota") throw new TryLater(UNTIL);
      if (emailFails) throw emailSendFailed(emailFails);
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
  // A logger of its own: the worker's lines are not the handler's lines.
  const workerLines: LogLine[] = [];
  const worker = createQueueWorker({
    db,
    handlers: messagingQueueHandlers(messaging),
    logger: recordingLogger(workerLines),
    errorReporter: reporter,
  });
  /** The worker claims one due item and runs its handler, as after run_at. */
  const runItem = async (item = reviewRequestItem()) => {
    due = [item];
    await worker.runDue();
  };
  const marked = (step: "queue_done" | "queue_failed") =>
    db.calls.filter((call) => call.text.includes(step));
  const factCalls = () => db.calls.filter((call) => call.text.includes("review_request_email"));
  /** B692: each saved wait as [caller, business, job, until]. */
  const holds = () =>
    db.calls
      .filter((call) => call.text.includes("hold_review_request"))
      .map((call) => [
        call.userId,
        ...call.params.slice(0, 2),
        new Date(call.params[2] as string | Date),
      ]);
  /** B692: the time each item was put back for (platform.queue_later). */
  const putBack = () =>
    db.calls
      .filter((call) => call.text.includes("queue_later"))
      .map((call) => new Date(call.params[1] as string | Date));
  return { sent, lines, workerLines, reporter, runItem, marked, factCalls, holds, putBack };
}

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

describe("review request handler", () => {
  it('Given a \'messaging.review_request\' item for a done job of "Lock Pros" with Place ID "ChIJabc-123_x", when the worker runs it, then one email goes with subject "How did it go with Dani?", the review link, the B125 footer and idempotencyKey "review-request-<jobId>-<address digest>", and the item is done', async () => {
    const { runItem, sent, marked, factCalls } = setup();

    await runItem();

    expect(factCalls().map((call) => call.params)).toEqual([[BUSINESS, JOB]]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: MARIA,
      subject: "How did it go with Dani?",
      senderName: "Lock Pros",
      idempotencyKey: expect.stringMatching(KEY),
    });
    expect(sent[0]?.replyTo).toBeUndefined();
    const text = String(sent[0]?.text);
    const url = String(sent[0]?.unsubscribeUrl);
    expect(text).toContain(REVIEW_LINK);
    expect(text.endsWith(footerOf("Lock Pros", url))).toBe(true);
    expect(marked("queue_done").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
    expect(marked("queue_failed")).toHaveLength(0);
  });

  it('Given that email, when its text is read, then it greets her and asks if she is happy, has the link "https://search.google.com/local/writereview?placeid=ChIJabc-123_x", and ends with the B125 footer (business name, address, why line, unsubscribe link)', async () => {
    const { runItem, sent } = setup();

    await runItem();

    const text = String(sent[0]?.text);
    const url = String(sent[0]?.unsubscribeUrl);
    expect(text).toMatch(
      /^Hi Maria,\n\nAre you happy with the work\?\n\nThanks for choosing Lock Pros\./,
    );
    // Nobody reads a reply here, so none is asked for.
    expect(text).not.toContain("Reply to this email");
    expect(text).toContain(REVIEW_LINK);
    expect(
      readUnsubscribeToken(SECRET, url.slice(`${PUBLIC_API_URL}/email/unsubscribe/`.length)),
    ).toEqual({ businessId: BUSINESS, email: MARIA });
    expect(text.endsWith(footerOf("Lock Pros", url))).toBe(true);
  });

  it("Given that email, when its html is read, then it has the same lines, the review link as a link, and the B125 footer", async () => {
    const { runItem, sent } = setup();

    await runItem();

    const html = String(sent[0]?.html);
    const url = String(sent[0]?.unsubscribeUrl);
    let from = 0;
    for (const part of [
      "Thanks for choosing Lock Pros.",
      `href="${REVIEW_LINK}"`,
      "Write a review",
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

  it('Given that email, when its html is read, then a business name with < > & " is escaped', async () => {
    const business = 'Locks <b>&</b> "Keys"';
    const { runItem, sent } = setup({ facts: sendFacts({ name: business, techName: null }) });

    await runItem();

    const html = String(sent[0]?.html);
    expect(html).not.toBe("undefined");
    expect(html).not.toContain(business);
    expect(html).not.toContain("<b>");
    expect(html).toContain("Thanks for choosing Locks &lt;b&gt;&amp;&lt;/b&gt; &quot;Keys&quot;.");
    expect(sent[0]?.subject).toBe(`How did ${business} do?`);
  });

  it.each([
    ["no_email", skipped("no_email")],
    ["suppressed", sendFacts({ suppressed: true })],
    ["no_place_id", skipped("no_place_id")],
    ["no_address", sendFacts({ address: null })],
    ["not_found", skipped("not_found")],
    ["too_late", skipped("too_late")],
  ] as const)(
    "Given a skip (no_email, suppressed, no_place_id, no_address, not_found, too_late) (%s), when the worker runs the item, then nothing is sent and the item is done",
    async (reason, facts) => {
      const { runItem, sent, lines, marked, factCalls } = setup({
        facts: facts as Record<string, unknown>,
      });

      await runItem();

      expect(factCalls()).toHaveLength(1);
      expect(sent).toHaveLength(0);
      expect(lines.some((line) => line.fields.reason === reason)).toBe(true);
      expect(marked("queue_done").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
      expect(marked("queue_failed")).toHaveLength(0);
    },
  );

  it("Given the same 'messaging.review_request' item run twice, when both sends go out, then both carry idempotencyKey \"review-request-<jobId>-<address digest>\" and the same text and html", async () => {
    const { runItem, sent } = setup();

    await runItem();
    await runItem();

    expect(sent).toHaveLength(2);
    expect(sent.map((message) => message.idempotencyKey)).toEqual([
      expect.stringMatching(KEY),
      expect.stringMatching(KEY),
    ]);
    expect(sent[1]?.text).toBe(sent[0]?.text);
    expect(sent[1]?.html).toBe(sent[0]?.html);
    expect(sent[1]?.unsubscribeUrl).toBe(sent[0]?.unsubscribeUrl);
  });

  it("Given the email provider answers unavailable, when the worker runs the item, then the handler throws so the queue retries", async () => {
    const { runItem, marked, factCalls, workerLines } = setup({ emailFails: "unavailable" });

    await runItem();

    expect(factCalls()).toHaveLength(1);
    expect(marked("queue_failed").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
    expect(String(marked("queue_failed")[0]?.params[1])).toContain("EmailSendFailed");
    expect(marked("queue_done")).toHaveLength(0);
    expect(workerLines.some((line) => line.message === "queue item failed")).toBe(true);
  });

  it("Given the database fails while reading the facts, when the worker runs the item, then the handler throws so the queue retries", async () => {
    const { runItem, sent, marked, factCalls } = setup({ dbFails: true });

    await runItem();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(marked("queue_failed").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
    expect(marked("queue_done")).toHaveLength(0);
  });

  it.each(["rejected", "not_allowed"] as const)(
    "Given the email provider answers rejected or not_allowed (%s), when the worker runs the item, then the handler does not throw, and the error is logged and reported",
    async (reason) => {
      const { runItem, lines, reporter, marked, factCalls } = setup({ emailFails: reason });

      await runItem();

      expect(factCalls()).toHaveLength(1);
      expect(marked("queue_done").map((call) => call.params[0])).toEqual([QUEUE_ITEM]);
      expect(marked("queue_failed")).toHaveLength(0);
      expect(lines.some((line) => line.level === "error" || line.level === "warn")).toBe(true);
      expect(reporter.captured).toHaveLength(1);
      const written = JSON.stringify([lines, reporter.captured.map((c) => c.context)]);
      expect(written).not.toContain(MARIA);
      expect(written).not.toContain(PLACE_ID);
      expect(written).not.toContain("How did");
    },
  );

  it.each([
    ["send", sendFacts(), "sent"],
    ["suppressed", sendFacts({ suppressed: true }), "suppressed"],
    ["no_email", skipped("no_email"), "no_email"],
    ["no_place_id", skipped("no_place_id"), "no_place_id"],
    ["no_address", sendFacts({ address: null }), "no_address"],
    ["not_found", skipped("not_found"), "not_found"],
    ["too_late", skipped("too_late"), "too_late"],
  ] as const)(
    "Given any send or skip (%s), when the log lines are read, then they have jobId and the reason, and never the address, a name, the Place ID, the subject or the text",
    async (_case, facts, reason) => {
      const { runItem, lines, reporter, sent } = setup({
        facts: facts as Record<string, unknown>,
      });

      await runItem();

      const own = lines.filter((line) => line.fields.jobId === JOB);
      expect(own.some((line) => line.fields.reason === reason)).toBe(true);
      const written = JSON.stringify([lines, reporter.captured]);
      const url = String(sent[0]?.unsubscribeUrl ?? "");
      for (const secret of [
        MARIA,
        "Lock Pros",
        PLACE_ID,
        "How did",
        "Thanks for choosing",
        "writereview",
        "412 7th St",
        ...(url ? [url] : []),
      ]) {
        expect(written, secret).not.toContain(secret);
      }
    },
  );
});

describe("review request handler permissions", () => {
  it("Given a 'messaging.review_request' item of business A naming a job of business B, when the worker runs it, then nothing is sent (not_found)", async () => {
    const { runItem, sent, factCalls, lines, marked } = setup({ facts: skipped("not_found") });

    await runItem(reviewRequestItem(OTHER_BUSINESS_JOB));

    expect(factCalls()[0]?.params).toEqual([BUSINESS, OTHER_BUSINESS_JOB]);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "not_found")).toBe(true);
    expect(marked("queue_done")).toHaveLength(1);
  });

  it("Given the tech or the owner closed the job, when the item runs, then the same email goes (the business sends it, not the person)", async () => {
    const { runItem, sent, factCalls } = setup();

    await runItem();
    await runItem();

    expect(factCalls().map((call) => call.userId)).toEqual(["system", "system"]);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
  });
});

// B201 acceptance "Wiring": the outbox no longer carries review requests.
describe("review request listeners", () => {
  it("Given the outbox listeners, when they are listed, then nothing subscribes to ReviewRequestDue", () => {
    const names: string[] = [];
    const bus: EventBus = {
      publish: async () => undefined,
      subscribe: (name) => {
        names.push(name);
      },
    };
    const messaging = createMessagingModule({
      emailCap: createTestEmailCap(),
      uses: createTestUses(),
      db: createFakeDb(() => []),
      push: { send: async () => undefined },
      logger: recordingLogger([]),
      errorReporter: createFakeErrorReporter(),
      emailLinks: { secret: SECRET, publicApiUrl: PUBLIC_API_URL },
      pushReceipts: { read: async () => new Map() },
      email: outsideTransaction("email", { send: async () => ({ providerMessageId: "x" }) }),
    } as Parameters<typeof createMessagingModule>[0]);

    subscribeMessaging(bus, messaging);

    expect(names.length).toBeGreaterThan(0);
    expect(names).not.toContain("ReviewRequestDue");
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
  const { runItem, sent } = setup({ facts, logoUrl });
  await runItem();
  return sent[0];
}

describe("The review request email logo (B148)", () => {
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
    const { runItem, lines } = setup({ facts: sendFacts({ logoId: LOGO }) });

    await runItem();

    expect(JSON.stringify(lines)).not.toContain("/logo/");
  });
});

// B692: the job says that its review request waits. Assumed door (the builder writes it), with no caller:
// `messaging.hold_review_request($1, $2, $3)` with [businessId, jobId, until]. What it writes is in
// supabase/tests/receipt_email_waits.sql.
// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits
describe("a review request that waits (B692)", () => {
  it.each(["cap", "quota"] as const)(
    "Given a full day or Resend's quota used up (%s), when the review request is tried, then the same happens for it: the wait is saved with the time of the `TryLater` and the item waits until then",
    async (heldBy) => {
      const { runItem, sent, holds, putBack, marked } = setup({ heldBy });

      await runItem();

      expect(holds()).toEqual([["system", BUSINESS, JOB, UNTIL]]);
      // A TryLater puts the item back; any other error would spend one of its tries.
      expect(putBack()).toEqual([UNTIL]);
      expect([sent, marked("queue_failed"), marked("queue_done")]).toEqual([[], [], []]);
    },
  );

  it("Given a wait that can't be saved, then the email still waits and one warning is logged with no address or name (review request)", async () => {
    const { runItem, lines, reporter, holds, putBack } = setup({ heldBy: "cap", holdFails: true });

    await runItem();

    expect(holds()).toHaveLength(1);
    expect(putBack()).toEqual([UNTIL]);
    const warnings = lines.filter((line) => line.level === "warn");
    expect(warnings.map((line) => line.fields.jobId)).toEqual([JOB]);
    expect(JSON.stringify([lines, reporter.captured])).not.toMatch(/maria|example\.com|Lock Pros/i);
  });
});
