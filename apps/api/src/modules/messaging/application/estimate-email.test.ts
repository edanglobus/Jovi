// B333 acceptance "Sending": the EstimateSent listener emails the customer the link to approve or
// decline. The database is a fake that answers messaging.estimate_email like the real one
// (supabase/tests/estimate_approve_page.sql); the email port is a small fake shaped like
// integrations/email, wrapped like app.ts wraps it. The real send is in
// adapters/http/estimate.page.db.test.ts.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createInMemoryEventBus } from "../../../platform/events";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { outsideTransaction } from "../../../platform/outside-transaction";
import { createTestEmailCap } from "../../../platform/testing";
import { createMessagingModule, readEstimateToken, subscribeMessaging } from "../index";

type EmailFailReason = "rejected" | "not_allowed" | "unavailable";

interface SentEmail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  senderName?: string;
  unsubscribeUrl?: string;
  idempotencyKey?: string;
}

const emailSendFailed = (reason: EmailFailReason) =>
  Object.assign(new Error("Email provider answered 503"), {
    name: "EmailSendFailed",
    reason,
    status: 503,
  });

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const ESTIMATE = "0193b6a0-7c00-7000-8000-0000000000e1";
const SARAH = "sarah.miller@example.com";
/** What the link carries since B533: the hash of the address it is mailed to. */
const inboxOf = (email: string) => createHash("sha256").update(email).digest("hex");
const LINK = /https:\/\/api\.example\.com\/e\/[A-Za-z0-9._-]+/;

/**
 * What messaging.estimate_email answers for an open estimate. Valid until 03:00 UTC on Jan 22,
 * which is Jan 21 in Chicago: the email must say Jan 21.
 */
const sendFacts = (change: Record<string, unknown> = {}) => ({
  outcome: "send",
  to: SARAH,
  inbox: inboxOf(SARAH),
  name: "Bright Home Services",
  phone: "+15125550100",
  address: {
    street: "412 7th St",
    unit: null,
    city: "Austin",
    region: "TX",
    postal_code: "78701",
    country: "US",
  },
  suppressed: false,
  logoId: null,
  timeZone: "America/Chicago",
  number: 1007,
  customerName: "Sarah Miller",
  title: "Smart lock install",
  jobAddress: "12 Oak St, Austin, TX",
  totalCents: 46_981,
  validUntil: "2027-01-22T03:00:00+00:00",
  ...change,
});

const skipped = (reason: string) => ({ outcome: "skipped", reason });

const estimateSent = {
  name: "EstimateSent",
  businessId: BUSINESS,
  occurredAt: "2026-12-23T03:00:00.000Z",
  payload: { estimateId: ESTIMATE },
};

function setup({
  facts = sendFacts() as Record<string, unknown>,
  emailFails,
}: {
  facts?: Record<string, unknown>;
  emailFails?: EmailFailReason;
} = {}) {
  const db = createFakeDb((text) => (text.includes("estimate_email") ? [{ answer: facts }] : []));
  const sent: SentEmail[] = [];
  let tries = 0;
  const email = outsideTransaction("email", {
    async send(message: SentEmail) {
      tries += 1;
      if (emailFails) throw emailSendFailed(emailFails);
      sent.push(structuredClone(message));
      return { providerMessageId: `fake-${sent.length}` };
    },
  });
  const lines: string[] = [];
  const logger = createLogger("debug", {}, (line) => lines.push(line));
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    db,
    push: { send: async () => undefined },
    logger,
    errorReporter: reporter,
    emailLinks: {
      secret: "test-email-link-secret-0123456789abcdef",
      publicApiUrl: "https://api.example.com",
    },
    pushReceipts: { read: async () => new Map() },
    email,
  } as Parameters<typeof createMessagingModule>[0]);
  const bus = createInMemoryEventBus();
  subscribeMessaging(bus, messaging);
  const factCalls = () => db.calls.filter((call) => call.text.includes("estimate_email"));
  return {
    sent,
    lines,
    reporter,
    factCalls,
    tries: () => tries,
    run: () => bus.publish(estimateSent),
  };
}

const theEmail = (sent: SentEmail[]) => {
  expect(sent).toHaveLength(1);
  return sent[0] as SentEmail;
};

describe("estimate email", () => {
  it('Given a draft with lines and a customer email, when it is sent, then one email goes to the customer in the business\'s name with the subject "Your estimate from {name}: $469.81", the number, the total, valid until with the year, a link to `/e/{token}`, the postal footer and an unsubscribe link', async () => {
    const { run, sent, factCalls } = setup();

    await run();

    const email = theEmail(sent);
    expect(factCalls().map((call) => [call.userId, ...call.params])).toEqual([
      ["system", BUSINESS, ESTIMATE],
    ]);
    expect(email).toMatchObject({
      to: SARAH,
      senderName: "Bright Home Services",
      subject: "Your estimate from Bright Home Services: $469.81",
    });
    expect(email.unsubscribeUrl).toMatch(/^https:\/\/api\.example\.com\/email\/unsubscribe\//);
    const link = LINK.exec(email.text)?.[0];
    expect(link).toBeDefined();
    expect(email.html).toContain(`href="${link}"`);
    for (const part of [email.text, email.html]) {
      for (const words of [
        "Hi Sarah,",
        "12 Oak St",
        "E-1007",
        "$469.81",
        "Valid until Jan 21, 2027",
        "View and approve",
        "Questions? Call (512) 555-0100.",
        "412 7th St",
        "Austin, TX 78701",
        email.unsubscribeUrl as string,
      ]) {
        expect(part).toContain(words);
      }
      expect(part).toMatch(/smart lock install/i);
      expect(part).not.toMatch(/reply/i);
    }
  });

  it('Given a customer with no name, when the email is made, then it starts "Hi,"; a business with no phone has no "Questions?" line', async () => {
    const { run, sent } = setup({ facts: sendFacts({ customerName: null, phone: null }) });

    await run();

    const { text, html } = theEmail(sent);
    expect(text).toMatch(/^Hi,\n/);
    expect(html).toContain("Hi,");
    for (const part of [text, html]) {
      expect(part).not.toContain("Questions?");
      expect(part).not.toMatch(/null|undefined/);
    }
  });

  it("Given a name, job type or address with HTML in it, when the email is made, then it is escaped", async () => {
    const { run, sent } = setup({
      facts: sendFacts({
        name: "Locks <b>&</b> Keys",
        customerName: "<script>x</script> Miller",
        title: "Lock<u>out</u>",
        jobAddress: "1 <i>Main</i> St",
      }),
    });

    await run();

    const { html } = theEmail(sent);
    for (const raw of ["<b>", "<script>", "<u>", "<i>"]) expect(html).not.toContain(raw);
    expect(html).toMatch(/lock&lt;u&gt;out&lt;\/u&gt;/i);
    expect(html).toContain("1 &lt;i&gt;Main&lt;/i&gt; St");
  });

  it("Given `EstimateSent` arrives twice, when both run, then both sends have the same key and the same body", async () => {
    const { run, sent } = setup();

    await run();
    await run();

    expect(sent).toHaveLength(2);
    expect(sent[0]?.idempotencyKey).toBe(`estimate-${ESTIMATE}`);
    expect(sent[1]).toEqual(sent[0]);
  });

  it("Given the provider is down, when the email is sent, then the listener throws and the outbox tries again", async () => {
    const { run, reporter } = setup({ emailFails: "unavailable" });

    await expect(run()).rejects.toMatchObject({ name: "EmailSendFailed", reason: "unavailable" });

    expect(reporter.captured).toEqual([]);
  });

  it.each(["rejected", "not_allowed"] as const)(
    "Given an email refused for good (%s), when it is sent, then it is logged and reported once with ids only",
    async (reason) => {
      const { run, lines, reporter, tries } = setup({ emailFails: reason });

      await expect(run()).resolves.toBeUndefined();

      expect(tries()).toBe(1);
      expect(reporter.captured).toHaveLength(1);
      const written = JSON.stringify([lines, reporter.captured.map((c) => c.context)]);
      expect(written).toContain(ESTIMATE);
      for (const secret of [SARAH, "Sarah", "Bright Home", "Oak St", "469.81", "/e/"]) {
        expect(written, secret).not.toContain(secret);
      }
    },
  );

  it.each(["not_found", "not_open", "no_email"])(
    "Given an estimate that was decided, replaced or expired, whose job closed, or whose customer was erased or has no email now (%s), when its event runs, then nothing is sent and the event is done",
    async (reason) => {
      const { run, tries, lines, reporter, factCalls } = setup({ facts: skipped(reason) });

      await expect(run()).resolves.toBeUndefined();

      expect(factCalls()).toHaveLength(1);
      expect(tries()).toBe(0);
      expect(reporter.captured).toEqual([]);
      expect(lines.join("\n")).toContain(reason);
    },
  );

  it("Given an unsubscribed address, when an estimate is sent, then it still gets the estimate", async () => {
    const { run, sent } = setup({ facts: sendFacts({ suppressed: true }) });

    await run();

    expect(theEmail(sent).to).toBe(SARAH);
  });

  it("Given a sent email, when the log is read, then no line holds the token, a name or an address", async () => {
    const { run, sent, lines } = setup();

    await run();

    const link = LINK.exec(theEmail(sent).text)?.[0] ?? "";
    const written = lines.join("\n");
    expect(written).toContain(ESTIMATE);
    for (const secret of [link.split("/e/")[1] as string, SARAH, "Sarah", "Bright Home", "Oak"]) {
      expect(written, secret).not.toContain(secret);
    }
  });

  // B533. Spec: agent-os/specs/2026-12-23-2046-estimate-link-email
  it("Given the same version and address, when two links are made, then they are the same; another address gives another link, and neither the address nor its hash shows in a log line", async () => {
    const corrected = "sarah.miler@example.com";
    const worlds = [
      setup(),
      setup(),
      setup({ facts: sendFacts({ to: corrected, inbox: inboxOf(corrected) }) }),
    ];

    for (const { run } of worlds) await run();

    const tokens = worlds.map(
      ({ sent }) => LINK.exec(theEmail(sent).text)?.[0].split("/e/")[1] as string,
    );
    expect(tokens[1]).toBe(tokens[0]);
    expect(tokens[2]).not.toBe(tokens[0]);
    expect(
      tokens.map((token) => readEstimateToken("test-email-link-secret-0123456789abcdef", token)),
    ).toMatchObject([
      { estimateId: ESTIMATE, inbox: inboxOf(SARAH) },
      { estimateId: ESTIMATE, inbox: inboxOf(SARAH) },
      { estimateId: ESTIMATE, inbox: inboxOf(corrected) },
    ]);
    const written = worlds.flatMap(({ lines }) => lines).join("\n");
    expect(written).toContain(ESTIMATE);
    for (const email of [SARAH, corrected]) {
      expect(written).not.toContain(email);
      expect(written).not.toContain(inboxOf(email));
    }
  });
});
