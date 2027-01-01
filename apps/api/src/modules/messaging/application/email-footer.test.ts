// B325 acceptance "Emails": the Privacy link in every customer email.
// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages. The one switch is the object
// `LEGAL_PAGES`, read when the email is made.
import { LEGAL_PAGES, toCents } from "@jovi/shared";
import { afterEach, describe, expect, it } from "vitest";
import { emailLinks } from "../../../platform/config";
import { createFakeDb } from "../../../platform/db";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { createMessagingModule } from "../index";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const SECRET = "test-email-link-secret-0123456789abcdef";
const PUBLIC_API_URL = "https://api.example.com";
const PRIVACY = `${PUBLIC_API_URL}/privacy`;
const LAST_ADDRESS_LINE = "Austin, TX 78701";

/** The address and the words of the last link. */
const lastLink = (html: string) =>
  [...html.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].at(-1)?.slice(1);

const legal = LEGAL_PAGES as { areLive: boolean };
const wasLive = legal.areLive;

const address = {
  street: "412 7th St",
  unit: "Suite 2",
  city: "Austin",
  region: "TX",
  postal_code: "78701",
  country: "US",
};

interface Message {
  text: string;
  html?: string | undefined;
  unsubscribeUrl?: string | undefined;
}

const KINDS = ["on_the_way", "receipt", "invoice", "review_request"] as const;
type Kind = (typeof KINDS)[number];

function setup(links = { secret: SECRET, publicApiUrl: PUBLIC_API_URL }) {
  const sent: Message[] = [];
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
    db: createFakeDb((text) =>
      text.includes("email_context")
        ? [{ answer: { outcome: "found", name: "Bright Home", address, suppressed: false } }]
        : [],
    ),
    push: { send: async () => undefined },
    pushReceipts: { read: async () => new Map() },
    email: {
      send: async (message: Message) => {
        sent.push(message);
        return {};
      },
    },
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    emailLinks: links,
  });
  /** The invoice has a sender of its own; the others are prepared here. */
  const emailOf = async (kind: Kind): Promise<Message> => {
    if (kind === "invoice") {
      await messaging.sendInvoiceEmail({
        businessId: BUSINESS,
        emailId: "0193b6a0-7c00-7000-8000-0000000000e1",
        to: "dana@example.com",
        business: { name: "Bright Home", address, logoId: null },
        number: 7,
        totalCents: toCents(120),
        paid: false,
        jobAddress: "4 Center St, Springfield, NJ 07081",
        pdf: new Uint8Array([1]),
      });
      const message = sent.at(-1);
      if (!message) throw new Error("no invoice email went out");
      return message;
    }
    const answer = await messaging.prepareCustomerEmail(OLIVE, {
      businessId: BUSINESS,
      to: "dana@example.com",
      kind,
      idempotencyKey: `${kind}-test`,
      subject: "Hello",
      text: "Hello Dana.",
      html: { title: "Hello Dana.", body: "" },
    });
    if (answer.outcome !== "ready") throw new Error(`not sent: ${answer.reason}`);
    return answer.message;
  };
  return { emailOf };
}

afterEach(() => {
  legal.areLive = wasLive;
});

describe("customer emails: Privacy (B325)", () => {
  it.each(KINDS)(
    "Given a customer email (%s), then its text and html footers have the Privacy link after the business's address, and the Unsubscribe link stays last",
    async (kind) => {
      const { emailOf } = setup();

      const { text, html = "", unsubscribeUrl } = await emailOf(kind);

      expect(text.lastIndexOf(LAST_ADDRESS_LINE)).toBeGreaterThan(0);
      expect(text.indexOf(`Privacy: ${PRIVACY}`)).toBeGreaterThan(
        text.lastIndexOf(LAST_ADDRESS_LINE),
      );
      expect(text.endsWith(`\nUnsubscribe: ${unsubscribeUrl}`)).toBe(true);
      expect(html.indexOf(`href="${PRIVACY}"`)).toBeGreaterThan(
        html.lastIndexOf(LAST_ADDRESS_LINE),
      );
      expect(lastLink(html)).toEqual([unsubscribeUrl, "Unsubscribe"]);
    },
  );

  it("Given no public address or the pages are not live, then customer emails are sent with no Terms or Privacy link", async () => {
    const live = await setup().emailOf("receipt");
    // What the API runs with when PUBLIC_API_URL is not set.
    const noAddress = setup(emailLinks({ EMAIL_LINK_SECRET: SECRET }));
    const withoutAddress = await Promise.all(KINDS.map(noAddress.emailOf));
    legal.areLive = false;
    const notLive = setup();
    const whenOff = await Promise.all(KINDS.map(notLive.emailOf));

    // The guard means something only when the link is there otherwise.
    expect(live.text).toContain(PRIVACY);
    for (const { text, html } of [...withoutAddress, ...whenOff]) {
      expect(`${text} ${html}`).not.toMatch(/terms|privacy/i);
      expect(text).toContain("Unsubscribe: ");
    }
  });
});
