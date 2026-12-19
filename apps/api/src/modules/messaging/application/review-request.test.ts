// B127 acceptance "Email" and "Permissions" (API side): the ReviewRequestDue listener sends the
// customer one email in the business's name with the direct Google "write a review" link. The
// database is a fake that answers messaging.review_request_email like the real one
// (supabase/tests/review_request_email.sql); the email port is a small fake shaped like
// integrations/email (the application layer may not import it), wrapped like app.ts wraps it (no
// send inside a transaction). review-request.repo.db.test.ts runs the real close and sweep.
// Spec: agent-os/specs/2026-12-19-0215-review-request-email
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createInMemoryEventBus } from "../../../platform/events";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createOutboxDeliverer } from "../../../platform/outbox";
import { outsideTransaction } from "../../../platform/outside-transaction";
import { createMessagingModule, readUnsubscribeToken, subscribeMessaging } from "../index";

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
const OUTBOX_ROW = "0193b6a0-7c00-7000-8000-0000000000f1";
const AT = "2026-12-18T05:35:00.000Z";
const SECRET = "test-email-link-secret-0123456789abcdef";
const PUBLIC_API_URL = "https://api.example.com";
const MARIA = "maria@example.com";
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
  name: "Lock Pros",
  address,
  suppressed: false,
  placeId: PLACE_ID,
  ...change,
});

const skipped = (reason: string) => ({ outcome: "skipped", reason });

const reviewRequestDue = (jobId = JOB) => ({
  name: "ReviewRequestDue",
  businessId: BUSINESS,
  occurredAt: AT,
  payload: { jobId },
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

function setup({
  facts = sendFacts() as Record<string, unknown>,
  emailFails,
  dbFails = false,
}: {
  facts?: Record<string, unknown>;
  emailFails?: EmailFailReason;
  dbFails?: boolean;
} = {}) {
  let claimed: unknown[] = [];
  const db = createFakeDb((text) => {
    if (text.includes("claim_events")) {
      const rows = claimed;
      claimed = [];
      return rows;
    }
    if (text.includes("event_delivered") || text.includes("event_failed")) return [];
    if (text.includes("review_request_email")) {
      if (dbFails) throw new Error("db down");
      return [{ answer: facts }];
    }
    return [];
  });
  const sent: SentEmail[] = [];
  const email = outsideTransaction("email", {
    async send(message: SentEmail) {
      if (emailFails) throw emailSendFailed(emailFails);
      sent.push(structuredClone(message));
      return { providerMessageId: `fake-${sent.length}` };
    },
  });
  const lines: LogLine[] = [];
  const logger = recordingLogger(lines);
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    db,
    push: { send: async () => undefined },
    logger,
    errorReporter: reporter,
    emailLinks: { secret: SECRET, publicApiUrl: PUBLIC_API_URL },
    email,
  } as Parameters<typeof createMessagingModule>[0]);
  const bus = createInMemoryEventBus();
  subscribeMessaging(bus, messaging);
  const deliverer = createOutboxDeliverer({ db, bus, logger, errorReporter: reporter });
  /** The outbox claims one row of this event and runs its listeners, as after the sweep. */
  const deliver = async (event = reviewRequestDue()) => {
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
  const factCalls = () => db.calls.filter((call) => call.text.includes("review_request_email"));
  return { sent, lines, reporter, bus, deliver, marked, factCalls };
}

const footerOf = (name: string, url: string) =>
  [
    "--",
    name,
    "412 7th St, Suite 2",
    "Austin, TX 78701",
    "US",
    `You get this email because you gave your email to ${name}.`,
    `Unsubscribe: ${url}`,
  ].join("\n");

describe("review request email", () => {
  it('Given a customer with an email, a done job in business "Lock Pros" with Place ID "ChIJabc-123_x", when ReviewRequestDue is delivered, then one email goes to that address with subject "How did Lock Pros do?" and senderName "Lock Pros"', async () => {
    const { deliver, sent, marked, factCalls } = setup();

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: MARIA,
      subject: "How did Lock Pros do?",
      senderName: "Lock Pros",
    });
    expect(sent[0]?.replyTo).toBeUndefined();
    expect(marked("event_delivered")).toBe(1);
  });

  it('Given that email, when its text is read, then it starts "Thanks again for choosing Lock Pros.", has the link "https://search.google.com/local/writereview?placeid=ChIJabc-123_x", and ends with the B125 footer (business name, address, why line, unsubscribe link)', async () => {
    const { deliver, sent } = setup();

    await deliver();

    const text = String(sent[0]?.text);
    const url = String(sent[0]?.unsubscribeUrl);
    expect(text.startsWith("Thanks again for choosing Lock Pros.")).toBe(true);
    expect(text).toContain(REVIEW_LINK);
    expect(
      readUnsubscribeToken(SECRET, url.slice(`${PUBLIC_API_URL}/email/unsubscribe/`.length)),
    ).toEqual({ businessId: BUSINESS, email: MARIA });
    expect(text.endsWith(footerOf("Lock Pros", url))).toBe(true);
  });

  it("Given that email, when its html is read, then it has the same lines, the review link as a link, and the B125 footer", async () => {
    const { deliver, sent } = setup();

    await deliver();

    const html = String(sent[0]?.html);
    const url = String(sent[0]?.unsubscribeUrl);
    let from = 0;
    for (const part of [
      "Thanks again for choosing Lock Pros.",
      `href="${REVIEW_LINK}"`,
      "412 7th St, Suite 2",
      "Austin, TX 78701",
      "You get this email because you gave your email to Lock Pros.",
      `href="${url}"`,
    ]) {
      const at = html.indexOf(part, from);
      expect(at, part).toBeGreaterThanOrEqual(from);
      from = at + part.length;
    }
    expect(html.endsWith(`<a href="${url}">Unsubscribe</a></p>`)).toBe(true);
  });

  it('Given that email, when its html is read, then a business name with < > & " is escaped', async () => {
    const business = 'Locks <b>&</b> "Keys"';
    const { deliver, sent } = setup({ facts: sendFacts({ name: business }) });

    await deliver();

    const html = String(sent[0]?.html);
    expect(html).not.toBe("undefined");
    expect(html).not.toContain(business);
    expect(html).not.toContain("<b>");
    expect(html).toContain(
      "Thanks again for choosing Locks &lt;b&gt;&amp;&lt;/b&gt; &quot;Keys&quot;.",
    );
    expect(sent[0]?.subject).toBe(`How did ${business} do?`);
  });

  it("Given a customer with no email (or erased since the close), when ReviewRequestDue is delivered, then nothing is sent (skipped, no_email)", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({ facts: skipped("no_email") });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "no_email")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
    expect(marked("event_failed")).toBe(0);
  });

  it("Given an address on the business's unsubscribe list, when ReviewRequestDue is delivered, then nothing is sent (skipped, suppressed)", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({
      facts: sendFacts({ suppressed: true }),
    });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "suppressed")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a business with no Place ID, when ReviewRequestDue is delivered, then nothing is sent (skipped, no_place_id)", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({ facts: skipped("no_place_id") });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "no_place_id")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a business with no postal address, when ReviewRequestDue is delivered, then nothing is sent (skipped, no_address)", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({
      facts: sendFacts({ address: null }),
    });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "no_address")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a deleted job or a removed business, when ReviewRequestDue is delivered, then nothing is sent (skipped, not_found)", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({ facts: skipped("not_found") });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "not_found")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a job closed more than 24 hours ago (or with no close time), when ReviewRequestDue is delivered, then nothing is sent (skipped, too_late)", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({ facts: skipped("too_late") });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "too_late")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it('Given the same ReviewRequestDue delivered twice, when both sends go out, then both carry idempotencyKey "review-request-<jobId>" and the same text and html', async () => {
    const { deliver, sent } = setup();

    await deliver();
    await deliver();

    expect(sent).toHaveLength(2);
    expect(sent.map((message) => message.idempotencyKey)).toEqual([
      `review-request-${JOB}`,
      `review-request-${JOB}`,
    ]);
    expect(sent[1]?.text).toBe(sent[0]?.text);
    expect(sent[1]?.html).toBe(sent[0]?.html);
    expect(sent[1]?.unsubscribeUrl).toBe(sent[0]?.unsubscribeUrl);
  });

  it("Given the email provider answers unavailable, when the listener runs, then it throws so the outbox retries", async () => {
    const { bus, deliver, marked, factCalls } = setup({ emailFails: "unavailable" });

    const run = bus.publish(reviewRequestDue());
    await expect(run).rejects.toMatchObject({ name: "EmailSendFailed", reason: "unavailable" });
    await deliver();

    expect(factCalls()).toHaveLength(2);
    expect(marked("event_failed")).toBe(1);
    expect(marked("event_delivered")).toBe(0);
  });

  it("Given the database fails while reading the facts, when the listener runs, then it throws so the outbox retries", async () => {
    const { bus, sent, factCalls } = setup({ dbFails: true });

    const run = bus.publish(reviewRequestDue());

    await expect(run).rejects.toThrow();
    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
  });

  it.each(["rejected", "not_allowed"] as const)(
    "Given the email provider answers rejected or not_allowed (%s), when the listener runs, then it does not throw, and the error is logged and reported",
    async (reason) => {
      const { bus, lines, reporter, factCalls } = setup({ emailFails: reason });

      const run = bus.publish(reviewRequestDue());

      await expect(run).resolves.toBeUndefined();
      expect(factCalls()).toHaveLength(1);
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
      const { deliver, lines, reporter, sent } = setup({ facts: facts as Record<string, unknown> });

      await deliver();

      const own = lines.filter((line) => line.fields.jobId === JOB);
      expect(own.some((line) => line.fields.reason === reason)).toBe(true);
      const written = JSON.stringify([lines, reporter.captured]);
      const url = String(sent[0]?.unsubscribeUrl ?? "");
      for (const secret of [
        MARIA,
        "Lock Pros",
        PLACE_ID,
        "How did",
        "Thanks again for choosing",
        "writereview",
        "412 7th St",
        ...(url ? [url] : []),
      ]) {
        expect(written, secret).not.toContain(secret);
      }
    },
  );
});

describe("review request email permissions", () => {
  it("Given a ReviewRequestDue of business A naming a job of business B, when it is delivered, then nothing is sent (not_found)", async () => {
    const { deliver, sent, factCalls, lines } = setup({ facts: skipped("not_found") });

    await deliver(reviewRequestDue(OTHER_BUSINESS_JOB));

    expect(factCalls()[0]?.params).toEqual([BUSINESS, OTHER_BUSINESS_JOB]);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "not_found")).toBe(true);
  });

  it("Given the tech or the owner closed the job, when ReviewRequestDue is delivered, then the same email goes (the business sends it, not the person)", async () => {
    const { deliver, sent, factCalls } = setup();

    await deliver();
    await deliver();

    expect(factCalls().map((call) => call.userId)).toEqual(["system", "system"]);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
  });
});
