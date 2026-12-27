// B679: the email when a feature's day is full. The email port is a small fake shaped like
// integrations/email (the application layer may not import it); the real wiring is in
// billing.repo.db.test.ts.
// Spec: agent-os/specs/2026-12-25-2350-paid-features/b679.md
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../platform/db";
import { createEmailCap } from "../../../platform/email-cap";
import { createInMemoryEventBus } from "../../../platform/events";
import { createLogger } from "../../../platform/logger";
import { createFakeErrorReporter } from "../../../platform/monitoring";
import { createMemoryRateLimits } from "../../../platform/rate-limit";
import { subscribeBilling } from "../index";
import type { EmailPort, OpsEmailMessage } from "./ports";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000067a";
const SUPPORT = "support@jovi.test";
const ADA = { id: "6f1c2a4e-8b3d-4c5e-9f00-0000000000a1", email: "ada@admins.test" };
const BEA = { id: "6f1c2a4e-8b3d-4c5e-9f00-0000000000b1", email: "bea@admins.test" };
const CY = { id: "6f1c2a4e-8b3d-4c5e-9f00-0000000000c1", email: null };
const DEE = { id: "6f1c2a4e-8b3d-4c5e-9f00-0000000000d1", email: null };
const KEY = "paid-feature-full-address_search-2026-12-26";

function setup(
  options: {
    email?: EmailPort;
    supportEmail?: string | undefined;
    /** What `billing.admin_emails` answers (B848). */
    admins?: { id: string; email: string | null }[];
  } = {},
) {
  const db = createFakeDb((text) => {
    if (!text.includes("admin_emails")) return [];
    const column = text.match(/admin_emails\(\)(?:::\w+)?\s+as\s+(\w+)/)?.[1] ?? "admin_emails";
    return [{ [column]: options.admins ?? [] }];
  });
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
  const memory = createMemoryRateLimits();
  /** How many emails the day's total holds. */
  let counted = 0;
  const emailCap = createEmailCap({
    rateLimits: {
      take: async (checks) => {
        const full = await memory.take(checks);
        if (full === null && checks.some(({ name }) => name === "email_total")) counted += 1;
        return full;
      },
    },
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
  });
  const events = createInMemoryEventBus();
  subscribeBilling(events, {
    db,
    email: options.email ?? fake,
    emailCap: {
      countNotice: async (kind, key) => {
        steps.push(kind);
        await emailCap.countNotice(kind, key);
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
  return { deliver, sent, steps, lines, errorReporter, emailCap, db, counted: () => counted };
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

describe("PaidFeatureDayFull listener: to the admins (B848)", () => {
  /** A sender that fails for one address, the first `times` times. */
  function failingFor(to: string, reason: "unavailable" | "rejected", times = Infinity) {
    const sent: OpsEmailMessage[] = [];
    let left = times;
    const email: EmailPort = {
      send: async (message) => {
        if (message.to === to && left-- > 0) await failing(reason).send(message);
        return sent.push(message);
      },
    };
    return { email, sent };
  }
  const sentTo = (sent: OpsEmailMessage[]) => sent.map(({ to }) => to).sort();

  it("Given `PaidFeatureDayFull` and two admins, when it is delivered, then each gets the email and `SUPPORT_EMAIL` gets none", async () => {
    const { deliver, sent } = setup({ admins: [ADA, BEA] });

    await deliver();

    expect(sentTo(sent)).toEqual([ADA.email, BEA.email]);
    expect(sent.map(({ idempotencyKey }) => idempotencyKey).sort()).toEqual([
      `${KEY}-${ADA.id}`,
      `${KEY}-${BEA.id}`,
    ]);
    for (const { text } of sent) expect(text).toContain("2000 on 2026-12-26 (UTC)");
  });

  it("Given no admin who may open the door, when it is delivered, then it goes to `SUPPORT_EMAIL`, with the same key as before", async () => {
    const { deliver, sent, db } = setup({ admins: [] });

    await deliver();

    expect(db.calls.filter(({ text }) => text.includes("admin_emails"))).toHaveLength(1);
    expect(sent.map(({ to, idempotencyKey }) => [to, idempotencyKey])).toEqual([[SUPPORT, KEY]]);
  });

  it("Given an admin with no login email, when it is delivered, then theirs goes to `SUPPORT_EMAIL`, once, also with two such admins", async () => {
    const { deliver, sent } = setup({ admins: [ADA, CY, DEE] });

    await deliver();

    expect(sentTo(sent)).toEqual([ADA.email, SUPPORT]);
    expect(sent.find(({ to }) => to === SUPPORT)?.idempotencyKey).toBe(KEY);
  });

  it("Given one admin's send fails, when it is delivered, then the others still get theirs; a refused one is one error line, a provider that is down is tried again with the same keys", async () => {
    const refused = failingFor(ADA.email, "rejected");
    const down = failingFor(ADA.email, "unavailable", 1);
    const whenRefused = setup({ admins: [ADA, BEA], email: refused.email });
    const whenDown = setup({ admins: [ADA, BEA], email: down.email });

    await whenRefused.deliver();
    const first = whenDown.deliver();
    await expect(first).rejects.toMatchObject({ reason: "unavailable" });
    const afterFirst = sentTo(down.sent);
    await whenDown.deliver();

    expect(sentTo(refused.sent)).toEqual([BEA.email]);
    expect(whenRefused.lines.filter((line) => line.includes('"ERROR"'))).toHaveLength(1);
    expect(afterFirst).toEqual([BEA.email]);
    expect(down.sent.map(({ idempotencyKey }) => idempotencyKey).sort()).toEqual([
      `${KEY}-${ADA.id}`,
      `${KEY}-${BEA.id}`,
      `${KEY}-${BEA.id}`,
    ]);
  });

  it("Given emails that were sent or refused, when the log is read, then each line has the admin's id, `SUPPORT_EMAIL`'s has none, and no line has an address", async () => {
    const refused = failingFor(ADA.email, "rejected");
    const { deliver, lines } = setup({ admins: [ADA, BEA, CY], email: refused.email });

    await deliver();

    const each = lines
      .map((line) => JSON.parse(line) as { message: string; adminId?: string })
      .filter(({ message }) => message.startsWith("paid feature email"))
      .map(({ message, adminId }) => [message, adminId]);
    expect(each).toEqual([
      ["paid feature email failed", ADA.id],
      ["paid feature email sent", BEA.id],
      ["paid feature email sent", undefined],
    ]);
    expect(lines.join("\n")).not.toMatch(/@(admins|jovi)\.test/);
  });

  it("Given the emails were sent after a try that failed, when the daily count is read, then each is counted once", async () => {
    const down = failingFor(BEA.email, "unavailable", 1);
    const { deliver, counted } = setup({ admins: [ADA, BEA], email: down.email });

    await expect(deliver()).rejects.toMatchObject({ reason: "unavailable" });
    const afterFirst = counted();
    await deliver();

    expect(afterFirst).toBe(1);
    expect(new Set(sentTo(down.sent))).toEqual(new Set([ADA.email, BEA.email]));
    expect(counted()).toBe(2);
  });
});
