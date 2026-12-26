// B327 review fix: the business name goes in the email subject, a header. A CR or LF in it would
// start a new header line, so the subject is one line whatever the name holds.
// Spec: agent-os/specs/2026-12-22-0500-feedback
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createTestEmailCap } from "../../../platform/testing";
import { emailFeedback } from "./email-feedback";
import type { FeedbackFacts, SupportEmailMessage } from "./ports";

const FEEDBACK = "0193b6a0-7c00-7000-8000-000000000400";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000030a";

const facts = (businessName: string): FeedbackFacts => ({
  feedbackId: FEEDBACK,
  businessId: BUSINESS,
  businessName,
  senderId: "0193b6a0-7c00-7000-8000-0000000003a1",
  senderName: "Dani",
  screen: "me/help",
  appVersion: "1.4.0+52",
  device: "iPhone 15",
  text: "Hi",
  createdAt: "2026-12-22T09:00:00.123Z",
});

async function emailFor(businessName: string) {
  const sent: SupportEmailMessage[] = [];
  const listener = emailFeedback({
    emailCap: createTestEmailCap(),
    feedback: {
      check: async () => ({ outcome: "not_found" }),
      send: async () => ({ outcome: "not_found" }),
      emailFacts: async () => facts(businessName),
    },
    email: { send: async (message) => sent.push(message) },
    supportEmail: "support@jovi.test",
    logger: createLogger("error", {}, () => undefined),
    errorReporter: createFakeErrorReporter(),
  });
  await listener({ name: "FeedbackSent", businessId: BUSINESS, payload: { feedbackId: FEEDBACK } });
  return sent[0];
}

const subjectFor = async (businessName: string) => (await emailFor(businessName))?.subject;

describe("FeedbackSent listener: email subject", () => {
  it("given a business name with CR, LF or other control characters, when the email is sent, then the subject is one line with each run of them as one space", async () => {
    expect(await subjectFor("Lock\r\nBcc: someone@x.test")).toBe(
      `${PRODUCT_NAME} feedback: Lock Bcc: someone@x.test`,
    );
    expect(await subjectFor("Lock\u0085Pros\u0000\t")).toBe(`${PRODUCT_NAME} feedback: Lock Pros`);
  });

  it(`given a plain business name, when the email is sent, then the subject is ${PRODUCT_NAME} feedback: <name>`, async () => {
    expect(await subjectFor("Lock Pros")).toBe(`${PRODUCT_NAME} feedback: Lock Pros`);
  });
});

// B722. Spec: agent-os/specs/2026-12-26-1300-customer-reply-address
describe("FeedbackSent listener: no reply address (B722)", () => {
  it("Given a feedback email, when it is sent, then it has no `replyTo`", async () => {
    const message = await emailFor("Lock Pros");

    expect(message).toBeDefined();
    expect(message).not.toHaveProperty("replyTo");
  });
});
