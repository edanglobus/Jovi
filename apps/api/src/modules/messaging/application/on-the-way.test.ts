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
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { TryLater } from "../../../platform/try-later";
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
  customerName: "Carla Mendes",
  title: "Lock change",
  jobAddress: "9 Meisel Ave, Springfield, NJ 07081",
  scheduledAt: "2026-12-19T19:00:00.000Z",
  timeZone: "America/Chicago",
  name: "Lock Pros",
  phone: null,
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
  markFails = false,
  isDayFull = false,
  isQuotaUsedUp = false,
  isPaused = false,
  logoUrl = fakeLogoUrl,
}: {
  facts?: Record<string, unknown>;
  emailFails?: EmailFailReason;
  dbFails?: boolean;
  /** B686: messaging.settle_on_the_way throws. */
  markFails?: boolean;
  /** The day's emails of this business are used up: ours (B467) or the provider's (B526). */
  isDayFull?: boolean;
  isQuotaUsedUp?: boolean;
  /** B684: our own switch holds the customer emails. */
  isPaused?: boolean;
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
    if (text.includes("settle_on_the_way") && markFails) throw new Error("db down");
    if (text.includes("on_the_way_email")) {
      if (dbFails) throw new Error("db down");
      return [{ answer: facts }];
    }
    return [];
  });
  const sent: SentEmail[] = [];
  const email = outsideTransaction("email", {
    async send(message: SentEmail) {
      if (isQuotaUsedUp) throw new TryLater(new Date("2026-12-20T00:01:00.000Z"));
      if (emailFails) throw emailSendFailed(emailFails);
      sent.push(structuredClone(message));
      return { providerMessageId: `fake-${sent.length}` };
    },
  });
  const emailCap = createTestEmailCap();
  const useUpTheDay = async () => {
    for (let i = 0; isDayFull && i < 40; i += 1)
      await emailCap.take({ kind: "on_the_way", businessId: BUSINESS, key: `earlier-${i}` });
  };
  const lines: LogLine[] = [];
  const logger = recordingLogger(lines);
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    emailCap,
    uses: isPaused ? { ...createTestUses(), take: async () => "paused" } : createTestUses(),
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
  /** Every settle call (B686). */
  const settles = () => db.calls.filter((call) => call.text.includes("settle_on_the_way"));
  return { sent, lines, reporter, bus, deliver, marked, factCalls, settles, useUpTheDay };
}

/** B722: the key ends in a digest of the customer's address. */
const keyOfSend = (id: string) => new RegExp(`^on-the-way-${id}-[0-9a-f]{16}$`);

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
  it('Given a customer with an email and a tech named Dani in business "Lock Pros", when JobMovedOnTheWay is delivered, then one email goes to that address with subject "Dani from Lock Pros is on the way", senderName "Lock Pros", and text that greets her, says who comes, for what and when', async () => {
    const { deliver, sent, marked } = setup();

    await deliver();

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: CARLA,
      subject: "Dani from Lock Pros is on the way",
      senderName: "Lock Pros",
    });
    expect(sent[0]?.text).toMatch(
      /^Hi Carla,\n\nDani is on the way to you\.\n\nLock change at 9 Meisel Ave, planned for Dec 19, 1:00 PM\.\n/,
    );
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
    let from = html.indexOf("Dani is on the way to you.");
    expect(from).toBeGreaterThan(0);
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
    expect(html.lastIndexOf("<a ")).toBe(html.lastIndexOf(`<a href="${url}"`));
  });

  it('Given a tech with no saved name, when the email is made, then it says "Your technician from Lock Pros is on the way"', async () => {
    const { deliver, sent } = setup({ facts: sendFacts({ techName: null }) });

    await deliver();

    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toBe("Your technician from Lock Pros is on the way");
    expect(sent[0]?.text).toContain("Your technician is on the way to you.");
    expect(sent[0]?.html).toContain("Your technician is on the way to you.");
  });

  it("Given a phone, a tech's full name, no customer name, no address and no set time, then it can be pressed to call, says only what is known and only the first name", async () => {
    const bare = { customerName: null, jobAddress: null, scheduledAt: null };
    const facts = sendFacts({ techName: "Dani Levi", phone: "+12025550100", ...bare });
    const { deliver, sent } = setup({ facts });

    await deliver();

    expect(sent[0]?.subject).toBe("Dani from Lock Pros is on the way");
    expect(sent[0]?.text).toMatch(/^Hi,\n\nDani is on the way to you\.\n\nLock change\.\n/);
    expect(sent[0]?.text).toContain("Call Lock Pros: 202-555-0100");
    expect(sent[0]?.html).toContain('href="tel:+12025550100"');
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
    expect(html).toContain("D&lt;i&gt;ani&lt;/i&gt; is on the way to you.");
    expect(html).toContain("Locks &lt;b&gt;&amp;&lt;/b&gt; &quot;Keys&quot;");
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

  it('Given the same JobMovedOnTheWay delivered twice, when both sends go out, then both carry idempotencyKey "on-the-way-<eventId>-<address digest>"', async () => {
    const { deliver, sent } = setup();

    await deliver();
    await deliver();

    expect(sent.map((message) => message.idempotencyKey)).toEqual([
      expect.stringMatching(keyOfSend(EVENT)),
      expect.stringMatching(keyOfSend(EVENT)),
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
      expect.stringMatching(keyOfSend(EVENT)),
      expect.stringMatching(keyOfSend(LATER_EVENT)),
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

describe("on the way email held back", () => {
  it.each([
    ["paused", { isPaused: true }],
    ["daily_cap", { isQuotaUsedUp: true }],
  ])(
    "Given emails are paused or the provider's quota is used up, when the listener runs, then no email goes and the log says which (%s)",
    async (reason, world) => {
      const { deliver, sent, lines, marked } = setup(world);

      await deliver();

      expect(sent).toEqual([]);
      expect(marked("event_delivered")).toBe(1);
      expect(lines).toContainEqual(
        expect.objectContaining({
          message: "on the way email skipped",
          fields: expect.objectContaining({ reason }),
        }),
      );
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
  it("Given the business has a logo, when the email is sent, then its html starts with the logo image and the business name, in the place of the initials", async () => {
    const without = await sentWith(sendFacts());

    const withLogo = await sentWith(sendFacts({ logoId: LOGO }));

    const html = String(withLogo?.html);
    const plain = String(without?.html);
    expect(plain).not.toBe("undefined");
    const body = "Hi Carla,";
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

// B686: after each try the listener says if the customer was told (messaging.settle_on_the_way). The
// SQL rules are in supabase/tests/customer_not_told.sql.
// Spec: agent-os/specs/2026-12-26-0012-customer-not-told
type World = NonNullable<Parameters<typeof setup>[0]>;

const UNTOLD = [BUSINESS, JOB, EVENT, false];
const TOLD = [BUSINESS, JOB, EVENT, true];

/** JSON leaves an error's words out; a log line has them. */
const withErrors = (_key: string, value: unknown) =>
  value instanceof Error ? { ...value, message: value.message, stack: value.stack } : value;

async function listener(world: World = {}) {
  const { bus, settles, useUpTheDay, sent, lines, reporter } = setup(world);
  await useUpTheDay();
  return {
    sent,
    /** Runs the listener once; gives what it threw, so the outbox would try again, or null. */
    run: (): Promise<unknown> =>
      bus.publish(onTheWay()).then(
        () => null,
        (error: unknown) => error,
      ),
    /** Every settle call, each as [business, job, event, told]. */
    marks: () => settles().map((call) => call.params),
    markCallers: () => settles().map((call) => call.userId),
    written: () => JSON.stringify([lines, reporter.captured], withErrors),
  };
}

const NOT_SENT: [string, World][] = [
  ["no email", { facts: skipped("no_email") }],
  ["an unsubscribed customer", { facts: sendFacts({ suppressed: true }) }],
  ["no postal address", { facts: sendFacts({ address: null }) }],
];
const GIVEN_UP: [string, World][] = [
  ["our day's limit", { isDayFull: true }],
  ["the provider's day limit", { isQuotaUsedUp: true }],
  ["paused emails", { isPaused: true }],
  ["a refused email (rejected)", { emailFails: "rejected" }],
  ["a refused email (not_allowed)", { emailFails: "not_allowed" }],
];
const DOWN: World = { emailFails: "unavailable" };

describe("the customer got no message: the on the way listener (B686)", () => {
  it.each(NOT_SENT)(
    "Given no email, an unsubscribed customer or no postal address (%s), when the listener runs, then the move is marked untold and nothing is sent",
    async (_what, world) => {
      const { run, marks, markCallers, sent } = await listener(world);

      const thrown = await run();

      expect(marks()).toEqual([UNTOLD]);
      expect(markCallers()).toEqual(["system"]);
      expect(sent).toEqual([]);
      expect(thrown).toBeNull();
    },
  );

  it.each(GIVEN_UP)(
    "Given the day's limit (ours or the provider's), paused emails, or the provider refused the email (%s), then the move is marked untold and it is not tried again",
    async (_what, world) => {
      const { run, marks, sent } = await listener(world);

      const thrown = await run();

      expect(marks()).toEqual([UNTOLD]);
      expect(sent).toEqual([]);
      expect(thrown).toBeNull();
    },
  );

  it.each([
    ["the mark is saved", DOWN],
    ["the mark fails", { ...DOWN, markFails: true }],
  ])(
    "Given the provider is down, then the move is marked untold and the first error is thrown, so the outbox tries again; also when the mark fails (%s)",
    async (_what, world) => {
      const { run, marks } = await listener(world);

      const thrown = await run();

      expect(marks()).toEqual([UNTOLD]);
      expect(thrown).toMatchObject({ name: "EmailSendFailed", reason: "unavailable" });
    },
  );

  it("Given a try that gets through, then the move is marked told", async () => {
    const { run, marks, sent } = await listener();

    const thrown = await run();

    expect(sent).toHaveLength(1);
    expect(marks()).toEqual([TOLD]);
    expect(thrown).toBeNull();
  });

  it.each(["not_found", "not_on_the_way"])(
    "Given a job that is gone or not on the way any more (%s), then nothing is marked",
    async (reason) => {
      const { run, marks, sent } = await listener({ facts: skipped(reason) });

      const thrown = await run();

      expect(marks()).toEqual([]);
      expect(sent).toEqual([]);
      expect(thrown).toBeNull();
    },
  );

  it.each([
    ...NOT_SENT,
    ...GIVEN_UP,
    ["the provider down", DOWN],
    ["a failed mark", { ...DOWN, markFails: true }],
    ["a sent email", {}],
  ] as [string, World][])(
    "Given any of these (%s), then no log line has the customer's name, email or phone",
    async (_what, world) => {
      const { run, marks, written } = await listener(world);

      await run();

      expect(marks()).toHaveLength(1);
      for (const secret of [CARLA, "Carla", "+1512"])
        expect(written(), secret).not.toContain(secret);
    },
  );
});
