// What the invoice email says when it is paid and when it is not, through messaging's door.
// Spec: agent-os/specs/2026-12-24-0040-clean-after-deploy
import { toCents } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createTestEmailCap, createTestUses } from "../../../platform/testing";
import { createMessagingModule } from "../index";

/** The text and html of the one email that goes out for an invoice of $97.43. */
async function bodiesOf(paid: boolean) {
  const sent: { text: string; html?: string | undefined }[] = [];
  const messaging = createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
    db: createFakeDb(() => []),
    push: { send: async () => undefined },
    pushReceipts: { read: async () => new Map() },
    email: {
      send: async (message) => {
        sent.push(message);
      },
    },
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    emailLinks: { secret: "test-email-link-secret-0123456789abcdef", publicApiUrl: "https://x" },
  });
  await messaging.sendInvoiceEmail({
    businessId: "0193b6a0-7c00-7000-8000-00000000000a",
    emailId: "0193b6a0-7c00-7000-8000-0000000000e1",
    to: "carla@example.com",
    business: {
      name: "Lone Star Locks",
      address: {
        street: "100 Congress Ave",
        unit: null,
        city: "Austin",
        region: "TX",
        postal_code: "78701",
        country: "US",
      },
      phone: "+15125550100",
      logoId: null,
    },
    number: 1042,
    totalCents: toCents(97.43),
    paid,
    jobAddress: "4 Center St, Springfield, NJ 07081",
    pdf: new Uint8Array([1]),
  });
  expect(sent).toHaveLength(1);
  return [sent[0]?.text, sent[0]?.html];
}

describe("the invoice email", () => {
  it('Given a paid invoice, when its email is written, then it says that it is paid, "Thank you." and "The PDF is attached."', async () => {
    const bodies = await bodiesOf(true);

    expect(bodies[0]).toMatch(
      /^Hello,\n\nHere is invoice 1042 from Lone Star Locks for the work at 4 Center St\./,
    );
    expect(bodies[0]).toContain("$97.43 paid. Thank you.");
    expect(bodies[1]).toMatch(/>\$97\.43<.*>Paid\. Thank you\.</);
    for (const body of bodies) {
      expect(body).toContain("The PDF is attached.");
      expect(body).not.toMatch(/due on receipt/i);
    }
  });

  it('Given an unpaid invoice, when its email is written, then it says the total, that it is due on receipt and "The PDF is attached."', async () => {
    const bodies = await bodiesOf(false);

    for (const body of bodies) expect(body).toContain("Questions? Call 512-555-0100.");
    expect(bodies[0]).toContain("Total $97.43, due on receipt.");
    expect(bodies[1]).toMatch(/>\$97\.43<.*>Due on receipt</);
    for (const body of bodies) {
      expect(body).toContain("The PDF is attached.");
      expect(body).not.toContain("Thank you");
    }
  });
});
