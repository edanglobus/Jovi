// B128 acceptance "Email" and "Permissions" (API side): the JobMovedOnTheWay listener sends the
// customer one "on the way" email in the business's name. The database is a fake that answers
// messaging.on_the_way_email like the real one (supabase/tests/on_the_way_email.sql); the email
// port is a small fake shaped like integrations/email (the application layer may not import it),
// wrapped like app.ts wraps it (no send inside a transaction). email.repo.db.test.ts runs the
// real fake through createApp.
// Spec: agent-os/specs/2026-12-19-0026-on-the-way-email
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createInMemoryEventBus } from "../../../platform/events";
import type { LogFields, Logger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createOutboxDeliverer } from "../../../platform/outbox";
import { outsideTransaction } from "../../../platform/outside-transaction";
import { createTestEmailCap } from "../../../platform/testing";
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
const EVENT = "0193b6a0-7c00-7000-8000-0000000000e1";
const LATER_EVENT = "0193b6a0-7c00-7000-8000-0000000000e2";
const OUTBOX_ROW = "0193b6a0-7c00-7000-8000-0000000000f1";
const AT = "2026-12-19T09:10:00.000Z";
const SECRET = "test-email-link-secret-0123456789abcdef";
const PUBLIC_API_URL = "https://api.example.com";
const CARLA = "carla@example.com";

const address = {
  street: "412 7th St",
  unit: "Suite 2",
  city: "Austin",
  region: "TX",
  postal_code: "78701",
  country: "US",
};

/** What messaging.on_the_way_email answers for a job still on the way. */
const sendFacts = (change: Record<string, unknown> = {}) => ({
  outcome: "send",
  to: CARLA,
  techName: "Dani",
  name: "Lock Pros",
  address,
  suppressed: false,
  ...change,
});

const skipped = (reason: string) => ({ outcome: "skipped", reason });

const onTheWay = (eventId = EVENT, jobId = JOB) => ({
  name: "JobMovedOnTheWay",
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

function setup({
  facts = sendFacts() as Record<string, unknown>,
  emailFails,
  dbFails = false,
  logoUrl = fakeLogoUrl,
}: {
  facts?: Record<string, unknown>;
  emailFails?: EmailFailReason;
  dbFails?: boolean;
  /** B148: the files module's logoUrl door; null when the logo reader is `off`. */
  logoUrl?: (businessId: string, logoId: string) => string | null;
} = {}) {
  let claimed: unknown[] = [];
  const db = createFakeDb((text) => {
    if (text.includes("claim_events")) {
      const rows = claimed;
      claimed = [];
      return rows;
    }
    if (text.includes("event_delivered") || text.includes("event_failed")) return [];
    if (text.includes("on_the_way_email")) {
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
    emailCap: createTestEmailCap(),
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
  const deliver = async (event = onTheWay()) => {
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
  const factCalls = () => db.calls.filter((call) => call.text.includes("on_the_way_email"));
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
    // B325, spec 2026-12-23-0041-terms-privacy-pages (Emails)
    `Sent with ${PRODUCT_NAME} for ${name}.`,
    `Privacy: ${PUBLIC_API_URL}/privacy`,
    `Unsubscribe: ${url}`,
  ].join("\n");

describe("on the way email", () => {
  it('Given a customer with an email and a tech named Dani in business "Lock Pros", when JobMovedOnTheWay is delivered, then one email goes to that address with subject "Dani from Lock Pros is on the way", senderName "Lock Pros", and text starting "Dani from Lock Pros is on the way."', async () => {
    const { deliver, sent, marked } = setup();

    await deliver();

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: CARLA,
      subject: "Dani from Lock Pros is on the way",
      senderName: "Lock Pros",
    });
    expect(sent[0]?.text.startsWith("Dani from Lock Pros is on the way.")).toBe(true);
    expect(sent[0]?.replyTo).toBeUndefined();
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given that email, when its text and html are read, then they end with the B125 footer (business name, address, why line, unsubscribe link) and unsubscribeUrl is set", async () => {
    const { deliver, sent } = setup();

    await deliver();

    const message = sent[0];
    const url = String(message?.unsubscribeUrl);
    const prefix = `${PUBLIC_API_URL}/email/unsubscribe/`;
    expect(url.startsWith(prefix)).toBe(true);
    expect(readUnsubscribeToken(SECRET, url.slice(prefix.length))).toEqual({
      businessId: BUSINESS,
      email: CARLA,
    });
    expect(message?.text.endsWith(footerOf("Lock Pros", url))).toBe(true);
    const html = String(message?.html);
    expect(html).toContain("Dani from Lock Pros is on the way.");
    let from = html.indexOf("Dani from Lock Pros is on the way.");
    for (const part of [
      "Lock Pros",
      "412 7th St, Suite 2",
      "Austin, TX 78701",
      "US",
      "You get this email because you gave your email to Lock Pros.",
      `href="${url}"`,
    ]) {
      const at = html.indexOf(part, from);
      expect(at, part).toBeGreaterThanOrEqual(from);
      from = at + part.length;
    }
    expect(html.endsWith(`<a href="${url}">Unsubscribe</a></p>`)).toBe(true);
  });

  it('Given a tech with no saved name, when the email is made, then it says "Your technician from Lock Pros is on the way"', async () => {
    const { deliver, sent } = setup({ facts: sendFacts({ techName: null }) });

    await deliver();

    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toBe("Your technician from Lock Pros is on the way");
    expect(sent[0]?.text.startsWith("Your technician from Lock Pros is on the way.")).toBe(true);
    expect(sent[0]?.html).toContain("Your technician from Lock Pros is on the way.");
  });

  it('Given a business or tech name with < > & ", when the html is made, then it is escaped', async () => {
    const business = 'Locks <b>&</b> "Keys"';
    const tech = "D<i>ani</i>";
    const { deliver, sent } = setup({ facts: sendFacts({ name: business, techName: tech }) });

    await deliver();

    const html = String(sent[0]?.html);
    expect(html).not.toContain(business);
    expect(html).not.toContain(tech);
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("<i>");
    expect(html).toContain(
      "D&lt;i&gt;ani&lt;/i&gt; from Locks &lt;b&gt;&amp;&lt;/b&gt; &quot;Keys&quot; is on the way.",
    );
    expect(sent[0]?.subject).toBe(`${tech} from ${business} is on the way`);
  });

  it("Given a customer with no email, when JobMovedOnTheWay is delivered, then nothing is sent and the event is done", async () => {
    const { deliver, sent, marked, factCalls } = setup({ facts: skipped("no_email") });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(marked("event_delivered")).toBe(1);
    expect(marked("event_failed")).toBe(0);
  });

  it("Given an address on the business's unsubscribe list, when JobMovedOnTheWay is delivered, then nothing is sent (skipped, suppressed)", async () => {
    const { deliver, sent, lines, marked } = setup({ facts: sendFacts({ suppressed: true }) });

    await deliver();

    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "suppressed")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a business with no postal address, when JobMovedOnTheWay is delivered, then nothing is sent (skipped, no_address)", async () => {
    const { deliver, sent, lines, marked } = setup({ facts: sendFacts({ address: null }) });

    await deliver();

    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "no_address")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given the job already moved to arrived, was canceled or was taken back before delivery, when JobMovedOnTheWay is delivered, then nothing is sent", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({
      facts: skipped("not_on_the_way"),
    });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "not_on_the_way")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it("Given a deleted job or a removed business, when JobMovedOnTheWay is delivered, then nothing is sent", async () => {
    const { deliver, sent, lines, marked, factCalls } = setup({ facts: skipped("not_found") });

    await deliver();

    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "not_found")).toBe(true);
    expect(marked("event_delivered")).toBe(1);
  });

  it('Given the same JobMovedOnTheWay delivered twice, when both sends go out, then both carry idempotencyKey "on-the-way-<eventId>"', async () => {
    const { deliver, sent } = setup();

    await deliver();
    await deliver();

    expect(sent.map((message) => message.idempotencyKey)).toEqual([
      `on-the-way-${EVENT}`,
      `on-the-way-${EVENT}`,
    ]);
  });

  it("Given the same JobMovedOnTheWay delivered twice, when both sends go out, then they have the same text and html (the provider refuses a repeated key with another body)", async () => {
    const { deliver, sent } = setup();

    await deliver();
    await deliver();

    expect(sent).toHaveLength(2);
    expect(sent[1]?.text).toBe(sent[0]?.text);
    expect(sent[1]?.html).toBe(sent[0]?.html);
    expect(sent[1]?.unsubscribeUrl).toBe(sent[0]?.unsubscribeUrl);
  });

  it("Given the job moved on the way again later (a new event), when it is delivered, then a second email goes with the new event's key", async () => {
    const { deliver, sent } = setup();

    await deliver(onTheWay(EVENT));
    await deliver(onTheWay(LATER_EVENT));

    expect(sent.map((message) => message.idempotencyKey)).toEqual([
      `on-the-way-${EVENT}`,
      `on-the-way-${LATER_EVENT}`,
    ]);
  });

  it("Given the email provider answers unavailable, when the listener runs, then it throws so the outbox retries", async () => {
    const { bus, deliver, marked } = setup({ emailFails: "unavailable" });

    const run = bus.publish(onTheWay());
    await expect(run).rejects.toMatchObject({ name: "EmailSendFailed", reason: "unavailable" });
    await deliver();

    expect(marked("event_failed")).toBe(1);
    expect(marked("event_delivered")).toBe(0);
  });

  it("Given the database fails while reading the facts, when the listener runs, then it throws so the outbox retries", async () => {
    const { bus, sent, factCalls } = setup({ dbFails: true });

    const run = bus.publish(onTheWay());

    await expect(run).rejects.toThrow();
    expect(factCalls()).toHaveLength(1);
    expect(sent).toHaveLength(0);
  });

  it.each(["rejected", "not_allowed"] as const)(
    "Given the email provider answers rejected or not_allowed (%s), when the listener runs, then it does not throw, and the error is logged and reported",
    async (reason) => {
      const { bus, lines, reporter, factCalls } = setup({ emailFails: reason });

      const run = bus.publish(onTheWay());

      await expect(run).resolves.toBeUndefined();
      expect(factCalls()).toHaveLength(1);
      expect(lines.some((line) => line.level === "error" || line.level === "warn")).toBe(true);
      expect(reporter.captured).toHaveLength(1);
      const written = JSON.stringify([lines, reporter.captured.map((c) => c.context)]);
      expect(written).not.toContain(CARLA);
      expect(written).not.toContain("is on the way");
    },
  );

  it.each([
    ["send", sendFacts(), undefined],
    ["no_email", skipped("no_email"), "no_email"],
    ["suppressed", sendFacts({ suppressed: true }), "suppressed"],
    ["no_address", sendFacts({ address: null }), "no_address"],
    ["not_on_the_way", skipped("not_on_the_way"), "not_on_the_way"],
    ["not_found", skipped("not_found"), "not_found"],
  ] as const)(
    "Given any send or skip (%s), when the log lines are read, then they have jobId, eventId and the reason, and never the address, a name, the subject or the text",
    async (_case, facts, reason) => {
      const { deliver, lines, reporter } = setup({ facts: facts as Record<string, unknown> });

      await deliver();

      const own = lines.filter(
        (line) => line.fields.jobId === JOB && line.fields.eventId === EVENT,
      );
      expect(own.length).toBeGreaterThan(0);
      if (reason !== undefined)
        expect(own.some((line) => line.fields.reason === reason)).toBe(true);
      const written = JSON.stringify([lines, reporter.captured]);
      for (const secret of [CARLA, "Dani", "Lock Pros", "is on the way", "412 7th St"]) {
        expect(written, secret).not.toContain(secret);
      }
    },
  );
});

describe("on the way email permissions", () => {
  it("Given a JobMovedOnTheWay of business A naming a job of business B, when it is delivered, then nothing is sent (not_found)", async () => {
    const { deliver, sent, factCalls, lines } = setup({ facts: skipped("not_found") });

    await deliver(onTheWay(EVENT, OTHER_BUSINESS_JOB));

    expect(factCalls()[0]?.params).toEqual([BUSINESS, OTHER_BUSINESS_JOB, EVENT]);
    expect(sent).toHaveLength(0);
    expect(lines.some((line) => line.fields.reason === "not_found")).toBe(true);
  });

  it("Given the tech or the owner moved the job on the way, when the event is delivered, then the same email goes (the business sends it, not the person)", async () => {
    const { deliver, sent, factCalls } = setup();

    await deliver(onTheWay(EVENT));
    await deliver(onTheWay(LATER_EVENT));

    expect(factCalls().map((call) => call.userId)).toEqual(["system", "system"]);
    const [byTech, byOwner] = sent.map(({ idempotencyKey: _key, ...message }) => message);
    expect(byTech).toBeDefined();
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

describe("The on-the-way email logo (B148)", () => {
  it("Given the business has a logo, when the email is sent, then its html starts with the logo image and the business name", async () => {
    const without = await sentWith(sendFacts());

    const withLogo = await sentWith(sendFacts({ logoId: LOGO }));

    const html = String(withLogo?.html);
    const plain = String(without?.html);
    expect(plain).not.toBe("undefined");
    expect(html.endsWith(plain)).toBe(true);
    const header = html.slice(0, html.length - plain.length);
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
