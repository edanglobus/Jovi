// B125 acceptance "Footer" (and the fake config line). The database is a fake that answers
// messaging.email_context like the real one: the list is matched lower case and trimmed.
// Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { emailLinks, loadConfig } from "../../../platform/config";
import { createFakeDb } from "../../../platform/db";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { createMessagingModule, readUnsubscribeToken } from "../index";
import { composeCustomerEmail } from "./customer-email";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const GONE = "0193b6a0-7c00-7000-8000-00000000000c";
const SECRET = "test-email-link-secret-0123456789abcdef";
const PUBLIC_API_URL = "https://api.example.com";

const fullAddress = {
  street: "412 7th St",
  unit: "Suite 2",
  city: "Austin",
  region: "TX",
  postal_code: "78701",
  country: "US",
};

interface Business {
  name: string;
  address: typeof fullAddress | null;
  /** Lower case, trimmed: what the list holds (as a hash in the real database). */
  list: string[];
}

const keyPro = (change: Partial<Business> = {}): Business => ({
  name: "Key Pro",
  address: fullAddress,
  list: [],
  ...change,
});

function setup(
  business: Business = keyPro(),
  links = { secret: SECRET, publicApiUrl: PUBLIC_API_URL },
) {
  const db = createFakeDb((text, params) => {
    if (!text.includes("email_context")) return [];
    const [businessId, email] = params;
    if (businessId !== BUSINESS) return [{ answer: { outcome: "not_found" } }];
    const suppressed = business.list.includes(String(email).trim().toLowerCase());
    return [
      {
        answer: {
          outcome: "found",
          name: business.name,
          address: business.address,
          suppressed,
        },
      },
    ];
  });
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
    db,
    push: { send: async () => undefined },
    pushReceipts: { read: async () => new Map() },
    email: { send: async () => ({}) },
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    emailLinks: links,
  });
  return { messaging, db };
}

const receipt = {
  businessId: BUSINESS,
  to: "dana@example.com",
  kind: "receipt" as const,
  subject: "Your receipt from Key Pro",
  text: "Thanks for choosing Key Pro. Total: $120.00",
  idempotencyKey: "receipt-0193b6a0-7c00-7000-8000-0000000000c1",
};

const reviewRequest = {
  ...receipt,
  kind: "review_request" as const,
  subject: "How did we do?",
  text: "Tell us how the job went.",
  idempotencyKey: "review-0193b6a0-7c00-7000-8000-0000000000c1",
};

/** What a ready answer holds (the email port's EmailMessage). */
interface ReadyMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  senderName?: string;
  replyTo?: string;
  unsubscribeUrl?: string;
  idempotencyKey?: string;
}

/** The message of a ready answer; fails the test on any other answer. */
function readyMessage(answer: unknown) {
  expect(answer).toMatchObject({ outcome: "ready" });
  return (answer as { message: ReadyMessage }).message;
}

const footerOf = (name: string, url: string, street = "412 7th St, Suite 2") =>
  [
    "--",
    name,
    street,
    "Austin, TX 78701",
    "US",
    `You get this email because you gave your email to ${name}.`,
    // B325, spec 2026-12-23-0041-terms-privacy-pages (Emails)
    `Sent with ${PRODUCT_NAME} for ${name}.`,
    `Privacy: ${PUBLIC_API_URL}/privacy`,
    `Unsubscribe: ${url}`,
  ].join("\n");

describe("prepareCustomerEmail: footer", () => {
  it("Given a business with a name and address and a receipt email, when it is prepared, then the message is ready with senderName the business name, the given to, subject and idempotencyKey", async () => {
    const { messaging } = setup();

    const answer = await messaging.prepareCustomerEmail(OLIVE, receipt);

    const message = readyMessage(answer);
    expect(message).toMatchObject({
      senderName: "Key Pro",
      to: "dana@example.com",
      subject: "Your receipt from Key Pro",
      idempotencyKey: receipt.idempotencyKey,
    });
    expect(message.replyTo).toBeUndefined();
  });

  it('Given a ready message, when its text is read, then it ends with the footer: business name, street and unit, city region postal code, country, "You get this email because you gave your email to <name>." and "Unsubscribe: <link>"', async () => {
    const { messaging } = setup();

    const message = readyMessage(await messaging.prepareCustomerEmail(OLIVE, receipt));

    const url = String(message.unsubscribeUrl);
    expect(message.text.startsWith(receipt.text)).toBe(true);
    expect(message.text.endsWith(footerOf("Key Pro", url))).toBe(true);
  });

  it("Given a business address without a unit, when the footer is made, then the street line has no comma or empty unit", async () => {
    const { messaging } = setup(keyPro({ address: { ...fullAddress, unit: null as never } }));

    const message = readyMessage(await messaging.prepareCustomerEmail(OLIVE, receipt));

    const url = String(message.unsubscribeUrl);
    expect(message.text.endsWith(footerOf("Key Pro", url, "412 7th St"))).toBe(true);
    expect(message.text).not.toMatch(/412 7th St,/);
    expect(message.text).not.toContain("null");
    expect(message.text).not.toContain("undefined");
  });

  it('Given html, when the email is prepared, then the heading and the body come first and the html ends with the same footer and an unsubscribe link, and a business name with < > & " is escaped', async () => {
    const name = 'Locks <b>&</b> "Keys"';
    const body = "<p>Thanks for choosing us.</p>";
    const html = { title: "Your <receipt>", body };
    const { messaging } = setup(keyPro({ name }));

    const message = readyMessage(await messaging.prepareCustomerEmail(OLIVE, { ...receipt, html }));

    const url = String(message.unsubscribeUrl);
    const escaped = "Locks &lt;b&gt;&amp;&lt;/b&gt; &quot;Keys&quot;";
    const [before = "", footer = "", ...more] = String(message.html).split(body);
    expect(more).toEqual([]);
    expect(before.indexOf("Your &lt;receipt&gt;")).toBeGreaterThan(before.indexOf(escaped));
    expect(footer).not.toContain(name);
    expect(footer).not.toContain("<b>");
    let from = 0;
    for (const part of [
      escaped,
      "412 7th St, Suite 2",
      "Austin, TX 78701",
      "US",
      `You get this email because you gave your email to ${escaped}.`,
      `href="${url}"`,
    ]) {
      const at = footer.indexOf(part, from);
      expect(at, part).toBeGreaterThanOrEqual(from);
      from = at + part.length;
    }
  });

  it("Given no html, when the email is prepared, then the message has no html", async () => {
    const { messaging } = setup();

    const message = readyMessage(await messaging.prepareCustomerEmail(OLIVE, receipt));

    expect(message.html).toBeUndefined();
  });

  it("Given a ready message, when its unsubscribeUrl is read, then it is PUBLIC_API_URL/email/unsubscribe/<token> and the same link is in the footer, and the token reads back to this business and address", async () => {
    const { messaging } = setup();

    const message = readyMessage(
      await messaging.prepareCustomerEmail(OLIVE, { ...receipt, to: " Dana@Example.COM " }),
    );

    const url = String(message.unsubscribeUrl);
    const prefix = `${PUBLIC_API_URL}/email/unsubscribe/`;
    expect(url.startsWith(prefix)).toBe(true);
    expect(message.text).toContain(`Unsubscribe: ${url}`);
    expect(readUnsubscribeToken(SECRET, url.slice(prefix.length))).toEqual({
      businessId: BUSINESS,
      email: "dana@example.com",
    });
  });

  it("Given a business with no address, when any email is prepared, then it is skipped with reason no_address", async () => {
    const { messaging } = setup(keyPro({ address: null }));

    const answers = await Promise.all([
      messaging.prepareCustomerEmail(OLIVE, receipt),
      messaging.prepareCustomerEmail(OLIVE, reviewRequest),
    ]);

    expect(answers).toEqual([
      { outcome: "skipped", reason: "no_address" },
      { outcome: "skipped", reason: "no_address" },
    ]);
  });

  it("Given an address on the business's list, when a review_request is prepared, then it is skipped with reason suppressed", async () => {
    const { messaging } = setup(keyPro({ list: ["dana@example.com"] }));

    const answer = await messaging.prepareCustomerEmail(OLIVE, reviewRequest);

    expect(answer).toEqual({ outcome: "skipped", reason: "suppressed" });
  });

  it("Given an address on the business's list, when a receipt is prepared, then it is ready (a receipt still goes)", async () => {
    const { messaging } = setup(keyPro({ list: ["dana@example.com"] }));

    const answer = await messaging.prepareCustomerEmail(OLIVE, receipt);

    expect(readyMessage(answer).to).toBe("dana@example.com");
  });

  it('Given " Dana@Example.COM " on the list as dana@example.com, when a review_request to it is prepared, then it is skipped with reason suppressed', async () => {
    const { messaging } = setup(keyPro({ list: ["dana@example.com"] }));

    const answer = await messaging.prepareCustomerEmail(OLIVE, {
      ...reviewRequest,
      to: " Dana@Example.COM ",
    });

    expect(answer).toEqual({ outcome: "skipped", reason: "suppressed" });
  });

  it("Given a removed business, when an email is prepared, then it is skipped with reason not_found", async () => {
    const { messaging } = setup();

    const answer = await messaging.prepareCustomerEmail(OLIVE, { ...receipt, businessId: GONE });

    expect(answer).toEqual({ outcome: "skipped", reason: "not_found" });
  });
});

// B128: every kind but the receipt is skipped for an unsubscribed address (ADR 0020 point 4).
// Spec: agent-os/specs/2026-12-19-0026-on-the-way-email
describe("prepareCustomerEmail: kind on_the_way (B128)", () => {
  it("Given an address on the business's unsubscribe list, when an on_the_way email is prepared, then it is skipped with reason suppressed", async () => {
    const { messaging } = setup(keyPro({ list: ["dana@example.com"] }));

    const answer = await messaging.prepareCustomerEmail(OLIVE, {
      ...receipt,
      kind: "on_the_way" as never,
      subject: "Dani from Key Pro is on the way",
      text: "Dani from Key Pro is on the way.",
      idempotencyKey: "on-the-way-0193b6a0-7c00-7000-8000-0000000000e1",
    });

    expect(answer).toEqual({ outcome: "skipped", reason: "suppressed" });
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B940)
describe("composeCustomerEmail: how to ask", () => {
  const messageFor = (phone: string | null, replyTo: string | null) =>
    readyMessage(
      composeCustomerEmail(
        { name: "Key Pro", address: fullAddress, suppressed: false, phone },
        { ...receipt, html: { body: "" }, replyTo },
        { unsubscribeUrl: () => "https://x.test/stop", webAddress: null },
      ),
    );

  it.each([
    ["both", "+15125550100", "o@x.test", "Questions? Reply to this email or call 512-555-0100."],
    ["only an address", null, "o@x.test", "Questions? Reply to this email."],
    ["only a phone", "+15125550100", null, "Questions? Call 512-555-0100."],
  ])(
    "Given a business with %s, then the text and the html say it before the address",
    (_what, phone, replyTo, words) => {
      const { text, html = "" } = messageFor(phone, replyTo);

      for (const part of [text, html]) {
        expect(part).toContain(words);
        expect(part.indexOf(words)).toBeLessThan(part.indexOf("412 7th St"));
      }
    },
  );

  it("Given neither, then there is no Questions line", () => {
    const { text, html } = messageFor(null, null);

    expect(`${text} ${html}`).not.toContain("Questions?");
  });
});

describe("email link config with the fake (B125)", () => {
  it("Given the fake and no EMAIL_LINK_SECRET or PUBLIC_API_URL, when config loads, then it loads and unsubscribe links start with https://api.jovi.invalid/email/unsubscribe/", async () => {
    const config = loadConfig({
      TRUSTED_PROXY_COUNT: "1",
      LIMITS_HMAC_SECRET: "l".repeat(32),
      RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
    });
    const { messaging } = setup(keyPro(), emailLinks(config));

    const message = readyMessage(await messaging.prepareCustomerEmail(OLIVE, receipt));

    expect(config.EMAIL_PROVIDER).toBe("fake");
    expect(message.unsubscribeUrl).toMatch(
      /^https:\/\/api\.jovi\.invalid\/email\/unsubscribe\/v1\./,
    );
  });
});
