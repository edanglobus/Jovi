// B333 acceptance "Sending": the EstimateSent listener emails the customer the link to approve or
// decline. The database is a fake that answers messaging.estimate_email like the real one
// (supabase/tests/estimate_approve_page.sql); the email port is a small fake shaped like
// integrations/email, wrapped like app.ts wraps it. The real send is in
// adapters/http/estimate.page.db.test.ts.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page, and how an email ended (B532)
// agent-os/specs/2026-12-23-2155-estimate-email-failed
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createInMemoryEventBus } from "../../../platform/events";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { outsideTransaction } from "../../../platform/outside-transaction";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { TryLater } from "../../../platform/try-later";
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
/** The email this event asked for (B532): in the event, never shown to anyone. */
const EMAIL = "0193b6a0-7c00-7000-8000-0000000000e9";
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
/** The same event since B532. */
const emailAsked = { ...estimateSent, payload: { estimateId: ESTIMATE, emailId: EMAIL } };

function setup({
  facts = sendFacts() as Record<string, unknown>,
  emailFails,
  settleFails = false,
  heldUntil,
  holdFails = false,
}: {
  facts?: Record<string, unknown>;
  emailFails?: EmailFailReason;
  settleFails?: boolean;
  /** The day's emails are used up: this one waits until then (B525). */
  heldUntil?: Date;
  holdFails?: boolean;
} = {}) {
  // A test may change these between two runs.
  const world = { facts, emailFails, settleFails };
  const db = createFakeDb((text) => {
    if (text.includes("settle_estimate_email")) {
      if (world.settleFails) throw new Error("the database is down");
      return [{ answer: { outcome: "unchanged" } }];
    }
    if (text.includes("hold_estimate_email")) {
      if (holdFails) throw new Error("the database is down");
      return [{ answer: { outcome: "held" } }];
    }
    return text.includes("estimate_email") ? [{ answer: world.facts }] : [];
  });
  const sent: SentEmail[] = [];
  let tries = 0;
  const email = outsideTransaction("email", {
    async send(message: SentEmail) {
      tries += 1;
      if (heldUntil) throw new TryLater(heldUntil);
      if (world.emailFails) throw emailSendFailed(world.emailFails);
      sent.push(structuredClone(message));
      return { providerMessageId: `fake-${sent.length}` };
    },
  });
  const lines: string[] = [];
  const logger = createLogger("debug", {}, (line) => lines.push(line));
  const reporter = createFakeErrorReporter();
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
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
  const callsOf = (name: string) => db.calls.filter((call) => call.text.includes(name));
  const factCalls = () => callsOf("messaging.estimate_email");
  /** How each email ended, as the database is told: business, estimate, email, failed. */
  const settled = () =>
    callsOf("settle_estimate_email").map((call) => [call.userId, ...call.params]);
  /** Each saved wait: business, estimate, email, until. */
  const held = () =>
    callsOf("hold_estimate_email").map((call) => [
      call.userId,
      ...call.params.slice(0, 3),
      new Date(call.params[3] as string | Date),
    ]);
  return {
    world,
    settled,
    held,
    sent,
    lines,
    reporter,
    factCalls,
    tries: () => tries,
    run: (event: typeof estimateSent = estimateSent) => bus.publish(event),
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
    expect(
      factCalls().map((call) => [call.userId, ...call.params.filter((one) => one !== null)]),
    ).toEqual([["system", BUSINESS, ESTIMATE]]);
    expect(email).toMatchObject({
      to: SARAH,
      senderName: "Bright Home Services",
      subject: "Your estimate from Bright Home Services: $469.81",
    });
    expect(email.unsubscribeUrl).toMatch(/^https:\/\/api\.example\.com\/email\/unsubscribe\//);
    const link = LINK.exec(email.text)?.[0];
    expect(link).toBeDefined();
    expect(email.html).toContain(`href="${link}"`);
    expect(email.html).toMatch(/font-size:36px[^>]*>\$469\.81<[^$]*>Estimate E-1007 · Good until/);
    for (const part of [email.text, email.html]) {
      for (const words of [
        "Hi Sarah,",
        "12 Oak St",
        "E-1007",
        "$469.81",
        "Good until Jan 21, 2027",
        "See it and say yes",
        "Questions? Call 512-555-0100.",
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

// B532. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
describe("how an estimate email ended (B532)", () => {
  const failed = ["system", BUSINESS, ESTIMATE, EMAIL, true];
  const worked = ["system", BUSINESS, ESTIMATE, EMAIL, false];

  it.each([
    ["the provider refuses it (rejected)", { emailFails: "rejected" as const }, 1],
    ["the provider refuses it (not_allowed)", { emailFails: "not_allowed" as const }, 1],
    ["the business has no address", { facts: sendFacts({ address: null }) }, 0],
  ])(
    "Given a provider that refuses, or a business with no address (%s), when it runs, then it settles as failed and is not tried again",
    async (_why, options, sends) => {
      const { run, settled, tries } = setup(options);

      await expect(run(emailAsked)).resolves.toBeUndefined();

      expect(tries()).toBe(sends);
      expect(settled()).toEqual([failed]);
    },
  );

  it("Given a provider that is down, when it runs, then it throws and settles nothing", async () => {
    const { run, settled, world } = setup({ emailFails: "unavailable" });

    await expect(run(emailAsked)).rejects.toMatchObject({ reason: "unavailable" });
    const whileDown = settled();
    world.emailFails = undefined;
    await run(emailAsked);

    expect(whileDown).toEqual([]);
    // The try that worked does settle, so the silence above is the outage's.
    expect(settled()).toEqual([worked]);
  });

  it.each(["not_found", "not_open", "no_email", "newer_email"])(
    "Given an email that is not to go out any more (%s), when it runs, then nothing is sent or settled and the event is done",
    async (reason) => {
      const { run, settled, tries, factCalls, lines } = setup({ facts: skipped(reason) });

      await expect(run(emailAsked)).resolves.toBeUndefined();

      expect(factCalls().map((call) => call.params)).toEqual([[BUSINESS, ESTIMATE, EMAIL]]);
      expect([tries(), settled()]).toEqual([0, []]);
      expect(lines.join("\n")).toContain(reason);
    },
  );

  it("Given a settling that fails after a good send, when it runs again, then the first run threw, and key and body are the same", async () => {
    const { run, sent, settled, world } = setup({ settleFails: true });

    await expect(run(emailAsked)).rejects.toThrow("the database is down");
    world.settleFails = false;
    await run(emailAsked);

    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    expect(settled().at(-1)).toEqual(worked);
  });

  it("Given a retry, then key and body are the same; given the address changed between two tries, then the key is another; neither shows an address or its hash, nor does the log", async () => {
    const corrected = "sarah.miler@example.com";
    const { run, sent, lines, world } = setup();

    await run(emailAsked);
    await run(emailAsked);
    world.facts = sendFacts({ to: corrected, inbox: inboxOf(corrected) });
    await run(emailAsked);

    expect(sent.map((one) => one.to)).toEqual([SARAH, SARAH, corrected]);
    expect(sent[1]).toEqual(sent[0]);
    const keys = sent.map((one) => one.idempotencyKey as string);
    expect(keys[2]).not.toBe(keys[0]);
    const written = lines.join("\n");
    expect(written).toContain(ESTIMATE);
    for (const key of keys) {
      const [, digest = ""] = new RegExp(`^estimate-${EMAIL}-([\\w-]{8,40})$`).exec(key) ?? [];
      expect(digest, key).not.toBe("");
      for (const address of [SARAH, corrected]) {
        // Not a piece of the hash either: that can be guessed back.
        expect(inboxOf(address)).not.toContain(digest);
        expect(`${key} ${written}`).not.toContain(address);
        expect(`${key} ${written}`).not.toContain(inboxOf(address));
      }
    }
  });

  it("Given an event with no `emailId`, when it runs, then the email goes out as before, and a refused one settles with no email id", async () => {
    const before = setup();
    const refused = setup({ emailFails: "rejected" });

    await before.run(estimateSent);
    await refused.run(estimateSent);

    expect(theEmail(before.sent)).toMatchObject({
      to: SARAH,
      idempotencyKey: `estimate-${ESTIMATE}`,
    });
    expect(refused.settled()).toEqual([["system", BUSINESS, ESTIMATE, null, true]]);
  });
});

// B525. Spec: agent-os/specs/2026-12-25-1901-email-waits-for-tomorrow
describe("an estimate email that waits (B525)", () => {
  const until = new Date("2026-12-24T00:01:00.000Z");
  const warnings = (lines: string[]) =>
    lines.map((line) => JSON.parse(line)).filter((line) => line.severity === "WARNING");

  it("Given an email that is held back, when it runs, then its wait is saved once and it still waits; one with room in the day saves none", async () => {
    const full = setup({ heldUntil: until });
    const room = setup();

    await expect(full.run(emailAsked)).rejects.toMatchObject({ name: "TryLater", at: until });
    await room.run(emailAsked);

    expect(full.held()).toEqual([["system", BUSINESS, ESTIMATE, EMAIL, until]]);
    expect([full.settled(), warnings(full.lines)]).toEqual([[], []]);
    expect([room.sent.length, room.held()]).toEqual([1, []]);
  });

  it("Given a mark that can't be saved, when an email is held back, then it still waits, no try is spent and one warning is logged without address or name", async () => {
    const { run, held, settled, lines } = setup({ heldUntil: until, holdFails: true });

    // A TryLater gives the try back; any other error would spend one.
    await expect(run(emailAsked)).rejects.toMatchObject({ name: "TryLater", at: until });

    expect([held().length, settled()]).toEqual([1, []]);
    expect(warnings(lines)).toHaveLength(1);
    expect(JSON.stringify(warnings(lines))).toContain(ESTIMATE);
    expect(lines.join("\n")).not.toMatch(/sarah|miller|example\.com/i);
  });
});
