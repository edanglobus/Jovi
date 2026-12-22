// B327 acceptance "Send", "Email to support" and "Permissions" (API side): POST
// /v1/businesses/{b}/feedback and the FeedbackSent listener, through createApp. The database is a
// fake that answers support.send_feedback and support.feedback_email like the real ones
// (supabase/tests/feedback.sql), with the outbox and Idempotency-Key claims kept in memory. The
// email port is the integrations/email fake, or a small one that fails on purpose.
// Spec: agent-os/specs/2026-12-22-0500-feedback

import { createHash } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { PRODUCT_NAME } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import {
  createFakeEmailSender,
  type EmailFailReason,
  type EmailMessage,
  type EmailSender,
  EmailSendFailed,
} from "../../../../integrations/email";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000003a0";
const DANI = "0193b6a0-7c00-7000-8000-0000000003a1";
const RAE = "0193b6a0-7c00-7000-8000-0000000003a2";
const BOB = "0193b6a0-7c00-7000-8000-0000000003b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000030a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000030b";
const SUPPORT = "support@jovi.test";
const CREATED_AT = "2026-12-22T09:00:00.123456+00:00";
const CREATED_AT_UTC = "2026-12-22T09:00:00.123Z";

const good = {
  text: "The close button is hard to find",
  screen: "me/help",
  appVersion: "1.4.0+52",
  device: "iPhone 15, iOS 18.2",
};

const names: Record<string, string> = {
  [OLIVE]: "Olive",
  [DANI]: "Dani",
  [RAE]: "Rae",
  [BOB]: "Bob",
};
const businessNames: Record<string, string> = {
  [BUSINESS]: "Lock Pros",
  [OTHER_BUSINESS]: "Bob Locks",
};

/** Seven more techs of Lock Pros, for the per-business limit (each sends at most 5 an hour). */
const crew = Array.from({ length: 7 }, (_, n) => `0193b6a0-7c00-7000-8000-0000000003c${n}`);

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.assign", "settlement.manage"] } },
  dani: { userId: DANI, businesses: { [BUSINESS]: ["job.accept"] } },
  // Rae's token still names Lock Pros, but she was removed: the database says no.
  rae: { userId: RAE, businesses: { [BUSINESS]: ["job.accept"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.assign"] } },
  ...Object.fromEntries(
    crew.map((id, n) => [`crew${n}`, { userId: id, businesses: { [BUSINESS]: ["job.accept"] } }]),
  ),
};

/** People the database counts as live members of each business right now. */
const liveMembers: Record<string, string[]> = {
  [BUSINESS]: [OLIVE, DANI, ...crew],
  [OTHER_BUSINESS]: [BOB],
};

interface SavedFeedback {
  id: string;
  businessId: string;
  userId: string;
  text: string;
  screen: string;
  appVersion: string;
  device: string;
  createdAt: string;
}

function fakeKeys() {
  const keys = new Map<string, { hash: string; answer?: unknown }>();
  let pending: { key: string; hash: string } | undefined;
  return {
    claim(params: readonly unknown[]) {
      const [business, key, hash] = params.map(String);
      const id = `${business}/${key}`;
      const saved = keys.get(id);
      if (!saved) {
        pending = { key: id, hash: String(hash) };
        return { outcome: "new" };
      }
      if (saved.hash !== hash) return { outcome: "reused" };
      return { outcome: "repeat", answer: saved.answer };
    },
    save(params: readonly unknown[]) {
      if (pending) keys.set(pending.key, { ...pending, answer: JSON.parse(String(params[2])) });
      pending = undefined;
      return [];
    },
  };
}

/**
 * support.send_feedback and support.feedback_email, like the real ones: the send checks
 * membership live, then saves the row and its FeedbackSent outbox row in one go.
 */
function fakeSupport(removedAfterSending: string[]) {
  const saved: SavedFeedback[] = [];
  const outbox: Record<string, unknown>[] = [];
  const send = (caller: string, params: readonly unknown[]) => {
    const [businessId = "", text = "", screen = "", appVersion = "", device = ""] =
      params.map(String);
    if (!liveMembers[businessId]?.includes(caller)) return [{ answer: { outcome: "not_found" } }];
    const n = String(saved.length).padStart(2, "0");
    const id = `0193b6a0-7c00-7000-8000-0000000004${n}`;
    saved.push({
      id,
      businessId,
      userId: caller,
      text,
      screen,
      appVersion,
      device,
      createdAt: CREATED_AT,
    });
    outbox.push({
      id: `0193b6a0-7c00-7000-8000-0000000005${n}`,
      business_id: businessId,
      name: "FeedbackSent",
      payload: { feedbackId: id },
      attempts: 1,
      occurred_at: CREATED_AT,
    });
    return [{ answer: { outcome: "sent", id, created_at: CREATED_AT } }];
  };
  const email = (params: readonly unknown[]) => {
    const row = saved.find((f) => f.id === params[0]);
    if (!row) return [{ answer: { outcome: "not_found" } }];
    const gone = removedAfterSending.includes(row.userId);
    const answer = {
      outcome: "found",
      feedbackId: row.id,
      businessId: row.businessId,
      businessName: businessNames[row.businessId],
      senderId: row.userId,
      senderName: gone ? null : (names[row.userId] ?? null),
      screen: row.screen,
      appVersion: row.appVersion,
      device: row.device,
      text: row.text,
      createdAt: row.createdAt,
    };
    return [{ answer }];
  };
  return { saved, outbox, send, email };
}

/** platform.claim_events and its marks: a failed row goes back for the next run (pending). */
function fakeOutbox(outbox: Record<string, unknown>[]) {
  const claimed = new Map<string, Record<string, unknown>>();
  const delivered: string[] = [];
  const failed: string[] = [];
  const answer = (text: string, params: readonly unknown[]): unknown[] | undefined => {
    if (text.includes("claim_events")) {
      const rows = outbox.splice(0);
      for (const row of rows) claimed.set(String(row.id), row);
      return rows;
    }
    if (text.includes("event_delivered")) return [{ marked: delivered.push(String(params[0])) }];
    if (!text.includes("event_failed")) return undefined;
    failed.push(String(params[0]));
    const row = claimed.get(String(params[0]));
    if (row) outbox.push({ ...row, attempts: Number(row.attempts) + 1 });
    return [{ state: "pending" }];
  };
  return { delivered, failed, answer };
}

/** An email sender that fails with `reason` the first `times` sends, then works like the fake. */
function failingEmail(reason: EmailFailReason, times = Number.POSITIVE_INFINITY) {
  const fake = createFakeEmailSender();
  const tried: EmailMessage[] = [];
  let left = times;
  const sender: EmailSender = {
    async send(message) {
      tried.push(structuredClone(message));
      if (left > 0) {
        left -= 1;
        throw new EmailSendFailed(reason, 503);
      }
      return fake.send(message);
    },
  };
  return { sender, sent: fake.sent, tried };
}

function setup({
  email = createFakeEmailSender() as EmailSender & { sent?: EmailMessage[] },
  // null: not set (undefined would take this default).
  supportEmail = SUPPORT as string | null,
  removedAfterSending = [] as string[],
  noDb = false,
} = {}) {
  const keys = fakeKeys();
  const support = fakeSupport(removedAfterSending);
  const events = fakeOutbox(support.outbox);
  const { delivered, failed } = events;
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_idempotency_key")) return [{ claim: keys.claim(params) }];
    if (text.includes("save_idempotency_answer")) return keys.save(params);
    const outboxAnswer = events.answer(text, params);
    if (outboxAnswer) return outboxAnswer;
    if (text.includes("sender_is_member")) {
      const caller = db.calls.at(-1)?.userId ?? "";
      return [{ member: liveMembers[String(params[0])]?.includes(caller) ?? false }];
    }
    if (text.includes("send_feedback")) return support.send(db.calls.at(-1)?.userId ?? "", params);
    if (text.includes("feedback_email")) return support.email(params);
    return [];
  });
  const { saved } = support;
  const lines: string[] = [];
  const logger = createLogger("debug", {}, (line) => lines.push(line));
  const reporter = createFakeErrorReporter();
  const app = createApp({
    logger,
    errorReporter: reporter,
    verifyToken: async (token) => {
      const found = callers[token];
      if (!found) throw new Error("unknown test token");
      return found;
    },
    ...(noDb ? {} : { db }),
    email,
    // B327: SUPPORT_EMAIL from config; not set, the email is skipped.
    ...(supportEmail === null ? {} : { supportEmail }),
  } as Parameters<typeof createApp>[0]);
  const send = (
    body: unknown,
    {
      token = "dani" as string | null,
      key = "feedback-key-1" as string | null,
      business = BUSINESS,
    } = {},
  ) =>
    app.request(`/v1/businesses/${business}/feedback`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(key ? { "idempotency-key": keyOf(key) } : {}),
      },
      body: JSON.stringify(body),
    });
  const deliver = () => app.outbox.deliverDue();
  const logs = () => lines.map((line) => JSON.parse(line) as Record<string, unknown>);
  return { send, deliver, saved, delivered, failed, lines, logs, reporter, db };
}

/** Idempotency-Key must be a UUID: one stable UUID per test label ("K", "k-2000"...). */
const keyOf = (label: string) =>
  `0193b6a0-7c00-7000-8000-${createHash("sha256").update(label).digest("hex").slice(0, 12)}`;

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;
const sentTo = (email: unknown) => (email as { sent: EmailMessage[] }).sent;

describe("POST /v1/businesses/{businessId}/feedback: send", () => {
  it("given a tech of business A and good feedback, when they send it to A, then the answer is 201 with feedback.id and feedback.createdAt, and one support.feedback row of A holds the text, screen, app version, device and the tech as sender", async () => {
    const { send, saved } = setup();

    const response = await send(good);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      feedback: { id: saved[0]?.id, createdAt: CREATED_AT_UTC },
    });
    expect(saved).toEqual([
      {
        id: saved[0]?.id,
        businessId: BUSINESS,
        userId: DANI,
        text: good.text,
        screen: good.screen,
        appVersion: good.appVersion,
        device: good.device,
        createdAt: CREATED_AT,
      },
    ]);
  });

  it("given the owner of business A, when they send good feedback to A, then the answer is 201", async () => {
    const { send, saved } = setup();

    const response = await send(good, { token: "olive" });

    expect(response.status).toBe(201);
    expect(saved.map((f) => f.userId)).toEqual([OLIVE]);
  });

  it("given text with spaces around it and new lines inside, when it is sent, then the saved text is trimmed and keeps its new lines", async () => {
    const { send, saved } = setup();

    const response = await send({ ...good, text: "  \n Line one\nLine two\n\n  " });

    expect(response.status).toBe(201);
    expect(saved[0]?.text).toBe("Line one\nLine two");
  });

  it("given a text of 2000 characters, when it is sent, then the answer is 201; with 2001 characters, the answer is 400 validation_failed and no row is saved", async () => {
    const { send, saved } = setup();

    const longest = await send({ ...good, text: "x".repeat(2000) }, { key: "k-2000" });
    const tooLong = await send({ ...good, text: "x".repeat(2001) }, { key: "k-2001" });

    expect(longest.status).toBe(201);
    expect(tooLong.status).toBe(400);
    expect((await errorOf(tooLong)).code).toBe("validation_failed");
    expect(saved).toHaveLength(1);
  });

  it("given an empty or only-spaces text, screen, app version or device, when it is sent, then the answer is 400 validation_failed and no row is saved", async () => {
    const { send, saved } = setup();
    const bodies = ["text", "screen", "appVersion", "device"].flatMap((field) => [
      { ...good, [field]: "" },
      { ...good, [field]: "   " },
    ]);

    const responses = await Promise.all(
      bodies.map((body, n) => send(body, { key: `k-empty-${n}` })),
    );

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
    }
    expect(saved).toHaveLength(0);
  });

  it("given a screen over 100, a device over 120 or an app version over 40 characters, when it is sent, then the answer is 400 validation_failed", async () => {
    const { send, saved } = setup();
    const bodies = [
      { ...good, screen: "s".repeat(101) },
      { ...good, device: "d".repeat(121) },
      { ...good, appVersion: "1".repeat(41) },
    ];

    const responses = await Promise.all(
      bodies.map((body, n) => send(body, { key: `k-long-${n}` })),
    );

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
    }
    expect(saved).toHaveLength(0);
  });

  it("given a control character (not a new line or tab) in the text, or any control character in the screen or device, when it is sent, then the answer is 400 validation_failed", async () => {
    const { send, saved } = setup();
    const bodies = [
      { ...good, text: "Bell \u0007 here" },
      { ...good, text: "Escape \u001b[31m red" },
      { ...good, screen: "me/\nhelp" },
      { ...good, screen: "me/\thelp" },
      { ...good, device: "iPhone\r\n15" },
    ];

    const responses = await Promise.all(bodies.map((body, n) => send(body, { key: `k-ctl-${n}` })));
    const tabbed = await send({ ...good, text: "Col one\tCol two" }, { key: "k-tab" });

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
    }
    expect(tabbed.status).toBe(201);
    expect(saved.map((f) => f.text)).toEqual(["Col one\tCol two"]);
  });

  it("given a C1 control character (U+0080 to U+009F) in the text, screen or device, when it is sent, then the answer is 400 validation_failed and no row is saved", async () => {
    const { send, saved } = setup();
    const bodies = [
      { ...good, text: "Next line \u0085 here" },
      { ...good, text: "Escape \u009b31m red" },
      { ...good, screen: "me/\u0080help" },
      { ...good, device: "iPhone\u009f15" },
    ];

    const responses = await Promise.all(bodies.map((body, n) => send(body, { key: `k-c1-${n}` })));

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
    }
    expect(saved).toHaveLength(0);
  });

  it("given an app version with a space or a slash, when it is sent, then the answer is 400 validation_failed", async () => {
    const { send, saved } = setup();

    const spaced = await send({ ...good, appVersion: "1.4.0 52" }, { key: "k-v1" });
    const slashed = await send({ ...good, appVersion: "1.4/52" }, { key: "k-v2" });

    expect(spaced.status).toBe(400);
    expect((await errorOf(spaced)).code).toBe("validation_failed");
    expect(slashed.status).toBe(400);
    expect((await errorOf(slashed)).code).toBe("validation_failed");
    expect(saved).toHaveLength(0);
  });

  it("given no Idempotency-Key, when feedback is sent, then the answer is 400 idempotency_key_required and no row is saved", async () => {
    const { send, saved } = setup();

    const response = await send(good, { key: null });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("idempotency_key_required");
    expect(saved).toHaveLength(0);
  });

  it("given feedback was sent with key K, when the same request is sent again with K, then the answer is the first 201 answer, there is one row, and one email is sent", async () => {
    const email = createFakeEmailSender();
    const { send, saved, deliver } = setup({ email });

    const first = await send(good, { key: "K" });
    await deliver();
    const again = await send(good, { key: "K" });
    await deliver();

    expect(first.status).toBe(201);
    expect(again.status).toBe(201);
    expect(await again.json()).toEqual(await first.json());
    expect(saved).toHaveLength(1);
    expect(email.sent).toHaveLength(1);
  });

  it("given a person sent 5 feedbacks to A in the last hour, when they send a 6th, then the answer is 429 rate_limited with Retry-After and no row is saved", async () => {
    const { send, saved } = setup();
    for (let n = 0; n < 5; n += 1) {
      expect((await send(good, { key: `k-person-${n}` })).status).toBe(201);
    }

    const sixth = await send(good, { key: "k-person-6" });

    expect(sixth.status).toBe(429);
    expect((await errorOf(sixth)).code).toBe("rate_limited");
    expect(Number(sixth.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(saved).toHaveLength(5);
  });

  it("given a person sent 5 feedbacks to A in the last hour, when they retry the 5th with its key, then the answer is the first 201 and the retry spends no count", async () => {
    const { send, saved } = setup();
    const answers: Response[] = [];
    for (let n = 0; n < 5; n += 1) answers.push(await send(good, { key: `k-retry-${n}` }));

    const retry = await send(good, { key: "k-retry-4" });
    const sixth = await send(good, { key: "k-retry-6" });

    expect(retry.status).toBe(201);
    expect(await retry.json()).toEqual(await answers[4]?.json());
    expect(sixth.status).toBe(429);
    expect(saved).toHaveLength(5);
  });

  it("given a person removed from A sends feedback many times, when the members of A then send 30, then all 30 are 201: a removed member spends no business count", async () => {
    const { send, saved } = setup();
    for (let n = 0; n < 5; n += 1) {
      expect((await send(good, { token: "rae", key: `k-rae-${n}` })).status).toBe(404);
    }

    for (let person = 0; person < 6; person += 1) {
      for (let n = 0; n < 5; n += 1) {
        const response = await send(good, { token: `crew${person}`, key: `k-c-${person}-${n}` });
        expect(response.status).toBe(201);
      }
    }

    expect(saved.filter((f) => f.businessId === BUSINESS)).toHaveLength(30);
  });

  it("given business A got 30 feedbacks in the last day, when any member of A sends one more, then the answer is 429 rate_limited with Retry-After; a member of business B can still send to B", async () => {
    const { send, saved } = setup();
    // Six people send five each: 30, none over the person limit.
    for (let person = 0; person < 6; person += 1) {
      for (let n = 0; n < 5; n += 1) {
        const response = await send(good, { token: `crew${person}`, key: `k-${person}-${n}` });
        expect(response.status).toBe(201);
      }
    }

    const more = await send(good, { token: "crew6", key: "k-31" });
    const otherBusiness = await send(good, {
      token: "bob",
      key: "k-bob",
      business: OTHER_BUSINESS,
    });

    expect(more.status).toBe(429);
    expect((await errorOf(more)).code).toBe("rate_limited");
    expect(Number(more.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(otherBusiness.status).toBe(201);
    expect(saved.filter((f) => f.businessId === BUSINESS)).toHaveLength(30);
  });

  it("given the database is not reachable, when feedback is sent, then the answer is 503 and nothing is emailed", async () => {
    const email = createFakeEmailSender();
    const { send, deliver } = setup({ email, noDb: true });

    const response = await send(good);
    await deliver();

    expect(response.status).toBe(503);
    expect(email.sent).toHaveLength(0);
  });
});

describe("FeedbackSent listener: email to support", () => {
  it(`given feedback was saved, when the outbox delivers FeedbackSent, then one email goes to SUPPORT_EMAIL with subject ${PRODUCT_NAME} feedback: <business name> and idempotency key feedback-<id>`, async () => {
    const email = createFakeEmailSender();
    const { send, deliver, saved, delivered } = setup({ email });
    await send(good);

    await deliver();

    expect(email.sent).toHaveLength(1);
    expect(email.sent[0]).toMatchObject({
      to: SUPPORT,
      subject: `${PRODUCT_NAME} feedback: Lock Pros`,
      idempotencyKey: `feedback-${saved[0]?.id}`,
    });
    expect(delivered).toHaveLength(1);
  });

  it("given that email, when its body is read, then it has the business name and id, the sender's name and person id, screen, app version, device, sent time (UTC), feedback id and the text; it has no html part and no unsubscribe link", async () => {
    const email = createFakeEmailSender();
    const { send, deliver, saved } = setup({ email });
    await send(good);

    await deliver();

    expect(email.sent).toHaveLength(1);
    const message = email.sent[0];
    for (const part of [
      "Lock Pros",
      BUSINESS,
      "Dani",
      DANI,
      good.screen,
      good.appVersion,
      good.device,
      CREATED_AT_UTC,
      String(saved[0]?.id),
      good.text,
    ]) {
      expect(message?.text).toContain(part);
    }
    expect(message?.html).toBeUndefined();
    expect(message?.unsubscribeUrl).toBeUndefined();
  });

  it("given feedback whose text holds <b>hi</b>, when the email is sent, then the text part holds it as typed and there is no html part", async () => {
    const email = createFakeEmailSender();
    const { send, deliver } = setup({ email });
    await send({ ...good, text: "<b>hi</b>" });

    await deliver();

    expect(email.sent).toHaveLength(1);
    expect(email.sent[0]?.text).toContain("<b>hi</b>");
    expect(email.sent[0]?.text).not.toContain("&lt;b&gt;");
    expect(email.sent[0]?.html).toBeUndefined();
  });

  it("given the email provider is unavailable, when feedback is sent, then the answer is still 201 and the outbox retries the email later with the same idempotency key", async () => {
    const down = failingEmail("unavailable", 1);
    const { send, deliver, failed, delivered, saved } = setup({ email: down.sender });

    const response = await send(good);
    await deliver();
    await deliver();

    expect(response.status).toBe(201);
    expect(failed.length).toBeGreaterThan(0);
    expect(down.tried.length).toBeGreaterThanOrEqual(2);
    expect(new Set(down.tried.map((m) => m.idempotencyKey))).toEqual(
      new Set([`feedback-${saved[0]?.id}`]),
    );
    expect(down.sent).toHaveLength(1);
    expect(delivered).toHaveLength(1);
  });

  it("given the provider rejects the email (rejected or not_allowed), when the listener runs, then the error is logged with the feedback id and reported, and it is not retried", async () => {
    for (const reason of ["rejected", "not_allowed"] as const) {
      const refused = failingEmail(reason);
      const { send, deliver, failed, delivered, saved, logs, reporter } = setup({
        email: refused.sender,
      });
      await send(good);

      await deliver();
      await deliver();

      const errors = logs().filter((line) => line.severity === "ERROR");
      expect(errors.some((line) => JSON.stringify(line).includes(String(saved[0]?.id)))).toBe(true);
      expect(errors.some((line) => JSON.stringify(line).includes(reason))).toBe(true);
      expect(reporter.captured).toHaveLength(1);
      expect(refused.tried).toHaveLength(1);
      expect(failed).toHaveLength(0);
      expect(delivered).toHaveLength(1);
    }
  });

  it("given SUPPORT_EMAIL is not set and the provider is the fake, when feedback is sent, then the answer is 201, the row is saved, no email is sent, and the log says support_email_not_set", async () => {
    const email = createFakeEmailSender();
    const { send, deliver, saved, logs } = setup({ email, supportEmail: null });

    const response = await send(good);
    await deliver();

    expect(response.status).toBe(201);
    expect(saved).toHaveLength(1);
    expect(email.sent).toHaveLength(0);
    expect(logs().some((line) => line.reason === "support_email_not_set")).toBe(true);
  });

  it("given the sender was removed from the business after sending, when the email is sent, then it still goes, with no sender name", async () => {
    const email = createFakeEmailSender();
    const { send, deliver } = setup({ email, removedAfterSending: [DANI] });
    await send(good);

    await deliver();

    expect(email.sent).toHaveLength(1);
    expect(email.sent[0]?.text).toContain(DANI);
    expect(email.sent[0]?.text).not.toContain("Dani");
  });

  it("given any send or email, when the logs are read, then they hold ids and reasons only: no feedback text, screen, device, names or the support address", async () => {
    const email = createFakeEmailSender();
    const rejected = failingEmail("rejected");
    const ok = setup({ email });
    const refused = setup({ email: rejected.sender });
    const unset = setup({ email: createFakeEmailSender(), supportEmail: null });
    for (const run of [ok, refused, unset]) {
      await run.send(good);
      await run.deliver();
    }

    const written = [ok, refused, unset].flatMap((run) => run.lines).join("\n");

    expect(sentTo(email)).toHaveLength(1);
    expect(written).toContain(String(ok.saved[0]?.id));
    for (const secret of [good.text, good.screen, good.device, "Dani", "Lock Pros", SUPPORT]) {
      expect(written).not.toContain(secret);
    }
  });
});

describe("POST /v1/businesses/{businessId}/feedback: permissions", () => {
  it("given a member of business B only, when they send feedback to business A, then the answer is 404 not_found and no row is saved", async () => {
    const { send, saved, db } = setup();

    const response = await send(good, { token: "bob" });
    const member = await send(good, { token: "dani", key: "k-member" });

    expect(member.status).toBe(201);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(saved.map((f) => f.userId)).toEqual([DANI]);
    expect(db.calls.filter((call) => call.userId === BOB)).toHaveLength(0);
  });

  it("given a person removed from business A after their token was issued, when they send feedback to A, then the answer is 404 not_found (the database checks membership live)", async () => {
    const { send, saved, db } = setup();

    const response = await send(good, { token: "rae" });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(saved).toHaveLength(0);
    expect(db.calls.filter((call) => call.text.includes("sender_is_member"))).toHaveLength(1);
  });

  it("given no token, when feedback is sent, then the answer is 401", async () => {
    const { send, saved } = setup();

    const response = await send(good, { token: null });
    const signedIn = await send(good, { key: "k-signed-in" });

    expect(response.status).toBe(401);
    expect(signedIn.status).toBe(201);
    expect(saved).toHaveLength(1);
  });
});
