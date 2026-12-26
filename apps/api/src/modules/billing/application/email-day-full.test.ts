// B679: the email when a feature's day is full. The email port is a small fake shaped like
// integrations/email (the application layer may not import it); the real wiring is in
// billing.repo.db.test.ts.
// Spec: agent-os/specs/2026-12-25-2350-paid-features/b679.md
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createEmailCap } from "../../../platform/email-cap";
import { createInMemoryEventBus } from "../../../platform/events";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createMemoryRateLimits } from "../../../platform/rate-limit";
import { subscribeBilling } from "../index";
import type { EmailPort, OpsEmailMessage } from "./ports";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000067a";
const SUPPORT = "support@jovi.test";

function setup(options: { email?: EmailPort; supportEmail?: string | undefined } = {}) {
  const sent: OpsEmailMessage[] = [];
  /** What happened, in order: "sent", then the kind of each counted notice. */
  const steps: string[] = [];
  const fake: EmailPort = {
    send: async (message) => {
      steps.push("sent");
      return sent.push(message);
    },
  };
  const lines: string[] = [];
  const logger = createLogger("debug", {}, (line) => void lines.push(line));
  const errorReporter = createFakeErrorReporter();
  const emailCap = createEmailCap({
    rateLimits: createMemoryRateLimits(),
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
  });
  const events = createInMemoryEventBus();
  subscribeBilling(events, {
    email: options.email ?? fake,
    emailCap: {
      countNotice: async (kind) => {
        steps.push(kind);
        await emailCap.countNotice(kind);
      },
    },
    supportEmail: "supportEmail" in options ? options.supportEmail : SUPPORT,
    logger,
    errorReporter,
  });
  const deliver = (feature = "address_search") =>
    events.publish({
      name: "PaidFeatureDayFull",
      businessId: BUSINESS,
      occurredAt: "2026-12-26T18:00:00.000Z",
      payload: { feature, day: "2026-12-26", limit: 2000 },
    });
  return { deliver, sent, steps, lines, errorReporter, emailCap };
}

/** What the email adapters throw (integrations/email/port.ts EmailSendFailed). */
const failing = (reason: "unavailable" | "rejected"): EmailPort => ({
  send: async () => {
    throw Object.assign(new Error("Email provider call failed"), {
      name: "EmailSendFailed",
      reason,
    });
  },
});

describe("PaidFeatureDayFull listener", () => {
  it("Given `PaidFeatureDayFull`, when the outbox delivers it, then one email goes to `SUPPORT_EMAIL` with the feature, the number, the UTC day and what to do, and the key `paid-feature-full-<feature>-<day>`", async () => {
    const { deliver, sent } = setup();

    await deliver();

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: SUPPORT,
      subject: `${PRODUCT_NAME}: Address search is paused until midnight UTC`,
      idempotencyKey: "paid-feature-full-address_search-2026-12-26",
    });
    expect(sent[0]).not.toHaveProperty("html");
    expect(sent[0]?.text).toContain("Address search");
    expect(sent[0]?.text).toContain("2000 on 2026-12-26 (UTC)");
    expect(sent[0]?.text).toContain('"Paid features: pause, raise, look" in infra/README.md');
  });

  it("Given the event is delivered again, when the email is sent, then it has the same key", async () => {
    const { deliver, sent } = setup();

    await deliver();
    await deliver();

    expect(sent.map((message) => message.idempotencyKey)).toEqual([
      "paid-feature-full-address_search-2026-12-26",
      "paid-feature-full-address_search-2026-12-26",
    ]);
  });

  it("Given the daily email limit is used up, when it is delivered, then the email still goes out", async () => {
    const { deliver, sent, emailCap } = setup();
    for (let n = 0; n < 40; n++)
      await emailCap.take({ kind: "receipt", businessId: `business-${n}`, key: `key-${n}` });

    await deliver();

    expect(sent).toHaveLength(1);
  });

  it("Given the email is sent, when the daily count is read, then it is counted once, after the send; a try that failed counts nothing", async () => {
    const good = setup();
    const down = setup({ email: failing("unavailable") });
    const refused = setup({ email: failing("rejected") });

    await good.deliver();
    await down.deliver().catch(() => undefined);
    await refused.deliver();

    expect(good.steps).toEqual(["sent", "paid_feature_full"]);
    expect(down.steps).toEqual([]);
    expect(refused.steps).toEqual([]);
  });

  it("Given the provider is down, when it is delivered, then it throws and the outbox tries again; a refused email is one error line and no retry", async () => {
    const down = setup({ email: failing("unavailable") });
    const refused = setup({ email: failing("rejected") });

    const whenDown = down.deliver();
    const whenRefused = refused.deliver();

    await expect(whenDown).rejects.toMatchObject({
      name: "EmailSendFailed",
      reason: "unavailable",
    });
    await expect(whenRefused).resolves.toBeUndefined();
    expect(refused.lines.filter((line) => line.includes('"ERROR"'))).toHaveLength(1);
  });

  it("Given `SUPPORT_EMAIL` is not set, when it is delivered, then no email is sent and the log says `support_email_not_set`", async () => {
    const { deliver, sent, lines } = setup({ supportEmail: undefined });

    await deliver();

    expect(sent).toHaveLength(0);
    expect(lines.join("\n")).toContain("support_email_not_set");
  });

  it("Given a feature this API does not know, when it is delivered, then the email names its key", async () => {
    const { deliver, sent } = setup();

    await deliver("hologram_calls");

    expect(sent[0]?.subject).toContain("hologram_calls");
    expect(sent[0]?.text).toContain("hologram_calls");
  });

  it("Given the email or a log line, when it is read, then it names no business, person or address", async () => {
    const { deliver, sent, lines } = setup();

    await deliver();

    const email = `${sent[0]?.subject}\n${sent[0]?.text}`;
    expect(lines.join("\n")).toContain("paid feature day full");
    for (const read of [email, lines.join("\n")]) {
      expect(read).not.toContain(BUSINESS);
      expect(read).not.toContain(SUPPORT);
    }
  });
});
