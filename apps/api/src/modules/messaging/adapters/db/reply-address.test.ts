// B722: every customer email carries the owner's login email as Reply-To, and a retry the provider
// calls `already_sent` counts as sent. The database is a fake that answers each messaging function
// like the real one (messaging.reply_address: supabase/tests/customer_reply_address.sql).
// Spec: agent-os/specs/2026-12-26-1300-customer-reply-address
import { createHash } from "node:crypto";
import { toCents } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createTestEmailCap, createTestUses } from "../../../../platform/testing";
import { createMessagingModule } from "../../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const EVENT = "0193b6a0-7c00-7000-8000-0000000000e1";
const ESTIMATE = "0193b6a0-7c00-7000-8000-0000000000e5";
const EMAIL_ID = "0193b6a0-7c00-7000-8000-0000000000e9";
const OWNER = "olive@example.com";
const NEW_OWNER = "olive.new@example.com";
const CUSTOMER = "maria@example.com";
const OTHER_CUSTOMER = "maria.other@example.com";

const hashOf = (text: string) => createHash("sha256").update(text).digest("hex");

const address = {
  street: "412 7th St",
  unit: null,
  city: "Austin",
  region: "TX",
  postal_code: "78701",
  country: "US",
};

const business = { name: "Lock Pros", address, suppressed: false, logoId: null };

interface Sent {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  idempotencyKey?: string;
}

type Kind = "on the way" | "receipt" | "estimate" | "invoice" | "review request";
const KINDS: Kind[] = ["on the way", "receipt", "estimate", "invoice", "review request"];

const portError = (reason: string) =>
  Object.assign(new Error("Email provider answered"), { name: "EmailSendFailed", reason });

interface World {
  replyAddress: string | null;
  isReadDown: boolean;
  customer: string;
  phone: string | null;
  /** What the port throws, one per try; an empty list sends. */
  failures: string[];
}

/** What each messaging function answers, by the name in the query. */
function answerTo(world: World, text: string) {
  const to = world.customer;
  const send = {
    outcome: "send",
    to,
    ...business,
    phone: world.phone,
    customerName: "Maria Garcia",
    techName: "Dani",
    title: "Lockout",
    jobAddress: "12 Oak St, Austin, TX",
    scheduledAt: null,
    timeZone: "America/Chicago",
  };
  const receipt = {
    ...send,
    inbox: hashOf(to),
    number: 1042,
    title: "Lockout",
    amountCents: 37_000,
    taxCents: 0,
    paymentMethod: "cash",
    closedAt: "2026-12-18T03:30:00+00:00",
    timeZone: "America/Chicago",
  };
  const estimate = {
    ...send,
    inbox: hashOf(to),
    phone: world.phone,
    timeZone: "America/Chicago",
    number: 1007,
    customerName: "Maria Garcia",
    title: "Smart lock install",
    jobAddress: "12 Oak St, Austin, TX",
    totalCents: 46_981,
    validUntil: "2027-01-22T03:00:00+00:00",
  };
  if (text.includes("reply_address")) {
    if (world.isReadDown) throw new Error("db down");
    return [{ answer: world.replyAddress, reply_address: world.replyAddress }];
  }
  // The longer names first: "settle_estimate_email" holds "estimate_email".
  const answers: [string, object][] = [
    ["settle_estimate_email", { outcome: "unchanged" }],
    ["on_the_way_email", send],
    ["receipt_email", receipt],
    ["review_request_email", { ...send, placeId: "ChIJabc" }],
    ["estimate_email", estimate],
  ];
  const found = answers.find(([name]) => text.includes(name));
  return found ? [{ answer: found[1] }] : [];
}

function setup() {
  // A test may change these between two sends.
  const world: World = {
    replyAddress: OWNER,
    isReadDown: false,
    customer: CUSTOMER,
    phone: "+15125550100",
    failures: [],
  };
  const db = createFakeDb((text) => answerTo(world, text));
  /** Every message the port was asked to send, failed tries too. */
  const tried: Sent[] = [];
  const lines: string[] = [];
  const logger = createLogger("debug", {}, (line) => lines.push(line));
  const reporter = createFakeErrorReporter();
  const cap = createTestEmailCap();
  const capKeys: (string | undefined)[] = [];
  const emailCap: typeof cap = {
    ...cap,
    take: (email) => {
      capKeys.push(email.key);
      return cap.take(email);
    },
    takeOrWait: (email) => {
      capKeys.push(email.key);
      return cap.takeOrWait(email);
    },
  };
  const messaging = createMessagingModule({
    emailCap,
    uses: createTestUses(),
    db,
    push: { send: async () => undefined },
    pushReceipts: { read: async () => new Map() },
    email: {
      send: async (message: Sent) => {
        tried.push(structuredClone(message));
        const reason = world.failures.shift();
        if (reason) throw portError(reason);
        return { providerMessageId: `fake-${tried.length}` };
      },
    },
    logger,
    errorReporter: reporter,
    emailLinks: {
      secret: "test-email-link-secret-0123456789abcdef",
      publicApiUrl: "https://api.example.com",
    },
  } as Parameters<typeof createMessagingModule>[0]);
  const event = (name: string, payload: object) => ({
    name,
    businessId: BUSINESS,
    occurredAt: "2026-12-18T03:30:00.000Z",
    payload,
  });
  const sends: Record<Kind, () => Promise<unknown>> = {
    "on the way": () =>
      messaging.sendOnTheWay(
        event("JobMovedOnTheWay", { jobId: JOB, eventId: EVENT }) as Parameters<
          typeof messaging.sendOnTheWay
        >[0],
      ),
    receipt: () =>
      messaging.sendReceipt(
        event("JobDone", { jobId: JOB, eventId: EVENT }) as Parameters<
          typeof messaging.sendReceipt
        >[0],
      ),
    estimate: () =>
      messaging.sendEstimateEmail(
        event("EstimateSent", { estimateId: ESTIMATE, emailId: EMAIL_ID }) as Parameters<
          typeof messaging.sendEstimateEmail
        >[0],
      ),
    invoice: () =>
      messaging.sendInvoiceEmail({
        businessId: BUSINESS,
        emailId: EMAIL_ID,
        to: world.customer,
        business: { name: "Lock Pros", address, logoId: null },
        number: 1042,
        totalCents: toCents(97.43),
        paid: false,
        jobAddress: "4 Center St, Springfield, NJ 07081",
        pdf: new Uint8Array([1]),
      }),
    "review request": () =>
      messaging.sendReviewRequest({
        id: "0193b6a0-7c00-7000-8000-0000000000f1",
        businessId: BUSINESS,
        kind: "messaging.review_request",
        payload: { jobId: JOB },
        tries: 1,
      }),
  };
  const callsOf = (name: string) => db.calls.filter((call) => call.text.includes(name));
  return { world, sends, tried, lines, reporter, capKeys, callsOf };
}

/** The one message of one send. */
async function sentBy(app: ReturnType<typeof setup>, kind: Kind) {
  app.tried.length = 0;
  await app.sends[kind]();
  expect(app.tried).toHaveLength(1);
  return app.tried[0] as Sent;
}

/** The first try's answer gets lost and the second says `already_sent`. */
async function triedAgain(app: ReturnType<typeof setup>, kind: Kind) {
  app.world.failures = ["unavailable", "already_sent"];
  await app.sends[kind]().catch(() => undefined);
  app.world.replyAddress = NEW_OWNER;
  return app.sends[kind]();
}

const errorsOf = (lines: string[]) =>
  lines.map((line) => JSON.parse(line)).filter((line) => line.severity === "ERROR");

describe("every customer email has a reply address (B722)", () => {
  it.each(KINDS)(
    "Given an owner's login email, when the %s email is sent, then it has it as `replyTo`",
    async (kind) => {
      const app = setup();

      const message = await sentBy(app, kind);

      expect(message.replyTo).toBe(OWNER);
      expect(app.callsOf("reply_address").map((call) => [call.userId, ...call.params])).toEqual([
        ["system", BUSINESS],
      ]);
    },
  );

  it.each(KINDS)(
    "Given no reply address, when the %s email is sent, then it goes out with no `replyTo`",
    async (kind) => {
      const app = setup();
      app.world.replyAddress = null;

      const message = await sentBy(app, kind);

      expect(app.callsOf("reply_address")).toHaveLength(1);
      expect(message).not.toHaveProperty("replyTo");
    },
  );

  it.each([
    ["a line break", "olive@example.com\r\nBcc: x@evil.test"],
    ["a display name", "Olive <olive@example.com>"],
    ["two addresses", "olive@example.com, x@evil.test"],
  ])(
    "Given a saved address with %s, when an email is sent, then it goes out with no `replyTo`, and the warning holds the business id and not the address",
    async (_case, saved) => {
      const app = setup();
      app.world.replyAddress = saved;

      const message = await sentBy(app, "receipt");

      expect(message).not.toHaveProperty("replyTo");
      const warnings = app.lines.filter((line) => JSON.parse(line).severity === "WARNING");
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toContain(BUSINESS);
      expect(app.lines.join(" ")).not.toContain("olive");
      expect(app.lines.join(" ")).not.toContain("evil.test");
    },
  );

  it.each(KINDS)(
    "Given the read fails, when the %s email is sent, then nothing is sent and the error is thrown, so it is tried again",
    async (kind) => {
      const app = setup();
      app.world.isReadDown = true;

      const run = app.sends[kind]();

      await expect(run).rejects.toThrow("db down");
      expect(app.tried).toEqual([]);
    },
  );

  it("Given the read fails, when the on the way email is sent, then the move is saved as not told", async () => {
    const app = setup();
    app.world.isReadDown = true;

    await app.sends["on the way"]().catch(() => undefined);

    expect(app.callsOf("settle_on_the_way").map((call) => call.params.at(-1))).toEqual([false]);
  });

  it("Given a sent invoice and then another login email, when the invoice is sent again, then `replyTo` is the new one", async () => {
    const app = setup();
    const first = await sentBy(app, "invoice");
    app.world.replyAddress = NEW_OWNER;

    const again = await sentBy(app, "invoice");

    expect([first.replyTo, again.replyTo]).toEqual([OWNER, NEW_OWNER]);
  });

  it("Given a customer email is sent, then no log line or error report holds the reply address", async () => {
    const app = setup();

    for (const kind of KINDS) expect((await sentBy(app, kind)).replyTo).toBe(OWNER);
    // A refused send writes an error line and a report too.
    app.world.failures = ["rejected"];
    await app.sends.receipt();

    expect(app.reporter.captured.length).toBeGreaterThan(0);
    const written = JSON.stringify([
      app.lines,
      app.reporter.captured.map((one) => [String(one.error), one.context]),
    ]);
    expect(written).not.toContain(OWNER);
  });
});

describe("a retry whose body changed (B722)", () => {
  it("Given the first answer got lost and the owner's email changed, when the receipt is tried again and the port says `already_sent`, then it is marked sent, not failed", async () => {
    const app = setup();

    await triedAgain(app, "receipt");

    expect(app.tried.map((message) => message.replyTo)).toEqual([OWNER, NEW_OWNER]);
    expect(app.tried[1]?.idempotencyKey).toBe(app.tried[0]?.idempotencyKey);
    expect(app.callsOf("mark_receipt_sent")).toHaveLength(1);
    expect(app.callsOf("mark_receipt_failed")).toEqual([]);
  });

  it.each(["estimate", "invoice", "on the way", "review request"] as const)(
    "Given the port says `already_sent`, when the %s email is tried again, then it ends as sent and nothing is reported as an error",
    async (kind) => {
      const app = setup();

      await expect(triedAgain(app, kind)).resolves.toBeUndefined();

      expect(app.tried).toHaveLength(2);
      expect(errorsOf(app.lines)).toEqual([]);
      expect(app.reporter.captured).toEqual([]);
      if (kind === "estimate")
        expect(app.callsOf("settle_estimate_email").map((call) => call.params.at(-1))).toEqual([
          false,
        ]);
      if (kind === "on the way")
        expect(app.callsOf("settle_on_the_way").map((call) => call.params.at(-1))).toEqual([
          false,
          true,
        ]);
    },
  );

  it.each(["receipt", "on the way", "review request"] as const)(
    "Given a %s email, when the customer's address changed between two tries, then the key is another one; unchanged, it is the same",
    async (kind) => {
      const app = setup();
      const first = await sentBy(app, kind);
      const unchanged = await sentBy(app, kind);
      app.world.customer = OTHER_CUSTOMER;

      const changed = await sentBy(app, kind);

      expect(unchanged.idempotencyKey).toBe(first.idempotencyKey);
      expect(changed.idempotencyKey).not.toBe(first.idempotencyKey);
      expect(changed.idempotencyKey).not.toContain(OTHER_CUSTOMER);
    },
  );

  it("Given an estimate email, then its key is the same as before this change", async () => {
    const app = setup();

    const message = await sentBy(app, "estimate");

    const digest = hashOf(`${EMAIL_ID} ${hashOf(CUSTOMER)}`).slice(0, 16);
    expect(message.idempotencyKey).toBe(`estimate-${EMAIL_ID}-${digest}`);
  });

  it.each(["receipt", "on the way", "review request"] as const)(
    "Given a retry with the same key, then the daily cap counts it once (%s)",
    async (kind) => {
      const app = setup();
      app.world.failures = ["unavailable"];
      await app.sends[kind]().catch(() => undefined);

      await app.sends[kind]();

      const keys = app.tried.map((message) => message.idempotencyKey);
      expect(keys[0]).toMatch(/-[0-9a-f]{16}$/);
      expect(keys[1]).toBe(keys[0]);
      // The cap counts by key, so it is given the message's own.
      expect(app.capKeys).toEqual(keys);
    },
  );
});

describe("the words about replying (B722)", () => {
  /** The estimate email's two parts. */
  async function estimateWith(replyAddress: string | null, phone: string | null) {
    const app = setup();
    app.world.replyAddress = replyAddress;
    app.world.phone = phone;
    const { text, html } = await sentBy(app, "estimate");
    return [text, String(html)];
  }

  it('Given a reply address and a phone, when the estimate email is made, then text and html say "Questions? Reply to this email or call 512-555-0100."', async () => {
    const parts = await estimateWith(OWNER, "+15125550100");

    for (const part of parts)
      expect(part).toContain("Questions? Reply to this email or call 512-555-0100.");
  });

  it('Given a reply address and no phone, then they say "Questions? Reply to this email."', async () => {
    const parts = await estimateWith(OWNER, null);

    for (const part of parts) {
      expect(part).toContain("Questions? Reply to this email.");
      expect(part).not.toMatch(/call/i);
    }
  });

  it('Given no reply address, then they say "Questions? Call 512-555-0100.", with no phone nothing, and never "reply"', async () => {
    const withPhone = await estimateWith(null, "+15125550100");
    const without = await estimateWith(null, null);

    for (const part of withPhone) expect(part).toContain("Questions? Call 512-555-0100.");
    for (const part of without) expect(part).not.toContain("Questions?");
    for (const part of [...withPhone, ...without]) expect(part).not.toMatch(/reply/i);
  });

  it.each(KINDS)(
    "Given any of the five emails, then no text or html holds the reply address (%s)",
    async (kind) => {
      const app = setup();

      const message = await sentBy(app, kind);

      expect(message.replyTo).toBe(OWNER);
      expect(`${message.subject} ${message.text} ${message.html ?? ""}`).not.toContain(OWNER);
    },
  );
});
