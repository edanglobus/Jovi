// Spec: agent-os/specs/2026-12-25-2350-paid-features/b684.md (Emails, with a fake check)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLogger } from "../../../platform/logger";
import { TryLater } from "../../../platform/try-later";
import { createCountedEmail } from "./counted-email";

/** What the email adapters throw (integrations/email/port.ts EmailSendFailed); this layer can't import it. */
const emailSendFailed = (reason: string, status?: number) =>
  Object.assign(new Error("Email provider failed"), { name: "EmailSendFailed", reason, status });

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const KEY = "receipt-0193b6a0-0123456789abcdef";
const USE = { businessId: BUSINESS, feature: "emails", key: KEY, as: "system" };
const message = {
  to: "maria@example.com",
  subject: "Your receipt from Key Pro",
  text: "Thanks, Maria Garcia",
  senderName: "Key Pro",
  unsubscribeUrl: "https://api.example.com/email/unsubscribe/x",
  idempotencyKey: KEY,
};
const request = { businessId: BUSINESS, message };

type Outcome = "taken" | "not_in_plan" | "limit_reached" | "paused";

function setup({
  outcome = "taken" as Outcome,
  checkFails = false,
  sendFails,
  giveBackFails = false,
}: {
  outcome?: Outcome;
  checkFails?: boolean;
  sendFails?: Error;
  giveBackFails?: boolean;
} = {}) {
  const steps: string[] = [];
  const lines: Record<string, unknown>[] = [];
  const broken = () => Object.assign(new Error("maria@example.com Key Pro"), { code: "57014" });
  const uses = {
    take: vi.fn(async (_use: unknown) => {
      steps.push("take");
      if (checkFails) throw broken();
      return outcome;
    }),
    giveBack: vi.fn(async (_use: unknown) => {
      if (giveBackFails) throw broken();
      return "given_back" as const;
    }),
  };
  const email = {
    send: vi.fn(async (_message: unknown) => {
      steps.push("send");
      if (sendFails) throw sendFails;
      return { providerMessageId: "fake-1" };
    }),
  };
  const logger = createLogger("debug", {}, (line) => lines.push(JSON.parse(line)));
  const counted = createCountedEmail({ email, uses, logger });
  const warns = () => lines.filter((line) => /warn/i.test(String(line.severity ?? line.level)));
  const thrown = () =>
    counted.send(request).then(
      () => undefined,
      (error: unknown) => error,
    );
  return { counted, uses, email, steps, warns, thrown };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-26T15:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("counted customer email", () => {
  it("Given an email to a customer, when it is sent, then the check is asked first, by the system, with the email's own key and its business", async () => {
    const s = setup();

    await s.counted.send(request);

    expect(s.steps).toEqual(["take", "send"]);
    expect(s.uses.take.mock.calls).toEqual([[USE]]);
    expect(s.email.send.mock.calls).toEqual([[message]]);
  });

  it.each(["limit_reached", "not_in_plan"] as const)(
    "Given the check says `limit_reached` or `not_in_plan`, when an email is sent, then it still goes (%s)",
    async (outcome) => {
      const s = setup({ outcome });

      await s.counted.send(request);

      expect(s.steps).toEqual(["take", "send"]);
      expect(s.uses.giveBack).not.toHaveBeenCalled();
    },
  );

  it("Given the check fails, when an email is sent, then it still goes, once, and one warn line has only a code", async () => {
    const s = setup({ checkFails: true });

    await s.counted.send(request);

    expect(s.email.send).toHaveBeenCalledTimes(1);
    expect(s.uses.take).toHaveBeenCalledTimes(1);
    expect(s.warns()).toEqual([
      expect.objectContaining({ message: "customer email not counted", reason: "57014" }),
    ]);
  });

  it("Given emails are paused, when a customer email is sent, then nothing goes to the provider and it waits for the next UTC day", async () => {
    const s = setup({ outcome: "paused" });

    const error = await s.thrown();

    expect(s.email.send).not.toHaveBeenCalled();
    expect(error).toBeInstanceOf(TryLater);
    expect((error as TryLater).at).toEqual(new Date("2026-12-27T00:01:00Z"));
  });

  it.each([
    ["rejected", emailSendFailed("rejected", 422)],
    ["not_allowed", emailSendFailed("not_allowed", 403)],
    ["quota", new TryLater(new Date("2026-12-27T00:01:00Z"))],
  ])(
    "Given the provider refused the email or its quota is used up, when the send ends, then the use is given back once and the error stays the same (%s)",
    async (_name, failure) => {
      const s = setup({ sendFails: failure });

      const error = await s.thrown();

      expect(error).toBe(failure);
      expect(s.uses.giveBack.mock.calls).toEqual([[USE]]);
    },
  );

  it.each([
    ["no answer", emailSendFailed("unavailable")],
    ["5xx", emailSendFailed("unavailable", 503)],
    ["time out", Object.assign(new Error("timed out"), { name: "TimeoutError" })],
  ])(
    "Given no answer, a time out or a 5xx, when the send ends, then it stays counted (%s)",
    async (_name, failure) => {
      const s = setup({ sendFails: failure });

      const error = await s.thrown();

      expect(error).toBe(failure);
      expect(s.uses.take).toHaveBeenCalledTimes(1);
      expect(s.uses.giveBack).not.toHaveBeenCalled();
    },
  );

  it("Given the provider says it was sent by an earlier try, when the send ends, then it stays counted and is a success", async () => {
    const s = setup({ sendFails: emailSendFailed("already_sent", 409) });

    const error = await s.thrown();

    expect(error).toBeUndefined();
    expect(s.uses.take).toHaveBeenCalledTimes(1);
    expect(s.uses.giveBack).not.toHaveBeenCalled();
  });

  it("Given the give back fails, when the send ends, then the error is the provider's and one warn line has only a code", async () => {
    const failure = emailSendFailed("rejected", 422);
    const s = setup({ sendFails: failure, giveBackFails: true });

    const error = await s.thrown();

    expect(error).toBe(failure);
    expect(s.warns()).toEqual([
      expect.objectContaining({ message: "customer email not given back", reason: "57014" }),
    ]);
  });

  it("Given a warn line about the count, when it is read, then it has no address, name or text", async () => {
    const notCounted = setup({ checkFails: true });
    const notBack = setup({
      sendFails: emailSendFailed("rejected", 422),
      giveBackFails: true,
    });

    await notCounted.thrown();
    await notBack.thrown();

    const warns = [...notCounted.warns(), ...notBack.warns()];
    expect(warns).toHaveLength(2);
    expect(JSON.stringify(warns)).not.toMatch(/maria|Garcia|Key Pro|receipt from|Thanks/i);
    for (const line of warns) expect(line.businessId).toBe(BUSINESS);
  });
});
