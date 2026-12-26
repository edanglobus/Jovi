// Spec: agent-os/specs/2026-12-26-0845-owner-sends-receipt (acceptance "Web and phone"), B717.
import type { ApiClient, ReceiptView } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { receiptCard, receiptSending } from "./past-job-receipt";

const ZONE = "America/Chicago";
const TO = "maria@example.com";
const AT = "2026-12-22T15:05:00.000Z";
const never: ReceiptView = { state: "never", to: TO, canSend: true };

describe("Past job's Receipt card (B717)", () => {
  it("Given a saved email, then the card has the address and Send receipt; given none, then a field and Send receipt", () => {
    const saved = receiptCard(never, ZONE);
    const none = receiptCard({ ...never, to: null }, ZONE);

    expect(saved).toEqual({
      line: `Goes to ${TO} when you send it.`,
      isError: false,
      needsEmail: false,
      button: "Send receipt",
    });
    expect(none).toMatchObject({ line: null, needsEmail: true, button: "Send receipt" });
  });

  it("Given it is on its way or waits, then it says so with no button; given it failed or was sent, then with Send again", () => {
    const until = "2026-12-23T00:01:00.000Z";

    const cards = [
      receiptCard({ state: "onItsWay", to: TO, canSend: false }, ZONE),
      receiptCard({ state: "waits", until, to: TO, canSend: false }, ZONE),
      receiptCard({ state: "failed", to: TO, canSend: true }, ZONE),
      receiptCard({ state: "sent", at: AT, to: TO, canSend: true }, ZONE),
      receiptCard({ state: "sent", at: AT, to: null, canSend: true }, ZONE),
    ];

    expect(cards.map(({ line, button }) => [line, button])).toEqual([
      [`On its way to ${TO}`, null],
      ["The email limit is reached. It goes out by itself after 6:01 PM on Dec 22.", null],
      ["The receipt email didn't go out.", "Send again"],
      [`Sent Dec 22, 9:05 AM to ${TO}`, "Send again"],
      ["Sent Dec 22, 9:05 AM", "Send again"],
    ]);
    expect(cards.map((card) => card.isError)).toEqual([false, false, true, false, false]);
    expect(cards.map((card) => card.needsEmail)).toEqual([false, false, false, false, true]);
  });
});

/** One open card; each call takes the next answer, else the send works. */
function world(...answers: (string | Promise<void>)[]) {
  const sent: { body: unknown; key: unknown }[] = [];
  let reads = 0;
  let keys = 0;
  const call = async (_route: unknown, input: { body: unknown; idempotencyKey: string }) => {
    sent.push({ body: input.body, key: input.idempotencyKey });
    const answer = answers.shift();
    if (typeof answer === "string") return { ok: false, error: { code: answer, message: "" } };
    await answer;
    return { ok: true, value: { receipt: { to: TO, invoiced: false, askedAt: AT, sentAt: AT } } };
  };
  const flow = receiptSending({
    call: call as unknown as ApiClient["call"],
    businessId: "b",
    jobId: "j",
    newKey: () => {
      keys += 1;
      return `key-${keys}`;
    },
    readAgain: async () => {
      reads += 1;
    },
  });
  return { flow, sent, reads: () => reads };
}

describe("Sending the receipt from the phone (B717)", () => {
  it("Given two presses, then one send goes out and the job is read again", async () => {
    let answer: () => void = () => undefined;
    const { flow, sent, reads } = world(
      new Promise<void>((resolve) => {
        answer = resolve;
      }),
    );

    const first = flow.send(null);
    const second = await flow.send(null);
    answer();

    expect(await first).toBeNull();
    expect(second).toBeUndefined();
    expect(sent).toEqual([{ body: { businessId: "b" }, key: "key-1" }]);
    expect(reads()).toBe(1);
  });

  it("Given a typed email, then a wrong one is refused before a call and a right one is sent, tidied", async () => {
    const { flow, sent } = world();

    const wrong = await flow.send("new@");
    const callsBefore = sent.length;
    const right = await flow.send(" New@example.com ");

    expect(wrong).toEqual({
      at: "field",
      line: "Enter a valid email, like name@example.com.",
    });
    expect(callsBefore).toBe(0);
    expect(right).toBeNull();
    expect(sent.map((one) => one.body)).toEqual([
      { businessId: "b", customerEmail: "new@example.com" },
    ]);
  });

  it.each([
    ["no_customer_email", "This customer has no email any more. Add one to send the receipt.", 1],
    ["no_business_address", "Add your business address in Business settings, then send it.", 0],
    ["rate_limited", "Too many receipts in a short time. Try again later.", 0],
    ["job_invoiced", "This receipt can't be sent now. This is the job as it is.", 1],
    ["service_unavailable", "You're offline. Connect, then send it.", 0],
    ["internal", "That didn't go through. Try again.", 0],
  ])(
    "Given a send refused with %s, then the words say why, and the next press keeps its key",
    async (code, line, readAgain) => {
      const { flow, sent, reads } = world(code);

      const refused = await flow.send(null);
      const readsThen = reads();
      const again = await flow.send(null);

      expect(refused).toEqual({ at: "card", line });
      expect(readsThen).toBe(readAgain);
      expect(again).toBeNull();
      expect(sent.map((one) => one.key)).toEqual(["key-1", "key-1"]);
    },
  );
});
