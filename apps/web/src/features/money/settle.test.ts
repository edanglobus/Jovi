// Spec: agent-os/specs/2026-12-15-0715-web-money (Close week; B102). The confirm words and what
// Confirm sends, one Idempotency-Key per confirm step, in plain logic.
import { type ApiResult, closeSettlement, type Settlement } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { settleDialog, settleFlow } from "./settle";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const dani = "0193b6a0-7c00-7000-8000-0000000000a1";

type Answer = ApiResult<{ settlement: Settlement }>;

const settled: Answer = {
  ok: true,
  value: {
    settlement: {
      id: "0193b6a0-7c00-7000-8000-0000000000f1",
      businessId: A,
      techId: dani,
      amountCents: -41650,
      entryCount: 3,
      closedAt: "2026-12-15T06:30:00.000Z",
      closedBy: null,
    },
  },
};
const failure = (code: string, status: number): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});

function setup(answers: Answer[]) {
  const sent: { routeId: string; body: unknown; key: string }[] = [];
  let reloads = 0;
  let keys = 0;
  const flow = settleFlow({
    businessId: A,
    techId: dani,
    techName: "Dani",
    balanceCents: -41650,
    call: async (route, input) => {
      sent.push({ routeId: route.id, body: input.body, key: input.idempotencyKey });
      return answers.shift() ?? settled;
    },
    newKey: () => {
      keys += 1;
      return `key-${keys}`;
    },
    reload: async () => {
      reloads += 1;
    },
  });
  return { flow, sent, reloads: () => reloads };
}

describe("settle words", () => {
  it('Given Dani owes $416.50, when Close week is pressed, then the drawer reads "Dani gives you $416.50" and "Confirm when the money is in your hand. This closes Dani\'s week and starts a new balance at $0."', () => {
    const words = settleDialog({ techName: "Dani", balanceCents: -41650 });

    expect(words.title).toBe("Dani gives you $416.50");
    expect(words.body).toBe(
      "Confirm when the money is in your hand. This closes Dani's week and starts a new balance at $0.",
    );
  });

  it('Given the business owes Carlos $63.00, when Close week is pressed, then it reads "You give Carlos $63.00" and "Confirm when Carlos has the money. This closes Carlos\'s week and starts a new balance at $0."', () => {
    const words = settleDialog({ techName: "Carlos", balanceCents: 6300 });

    expect(words.title).toBe("You give Carlos $63.00");
    expect(words.body).toBe(
      "Confirm when Carlos has the money. This closes Carlos's week and starts a new balance at $0.",
    );
  });
});

describe("settle flow", () => {
  it("Given the confirm step, when the owner confirms, then `closeSettlement` is sent with that business and tech and an Idempotency-Key, and balances, that tech's lines and the history are read again", async () => {
    const { flow, sent, reloads } = setup([settled]);

    const outcome = await flow.confirm();

    expect(outcome).toEqual({ kind: "settled" });
    expect(sent).toEqual([
      {
        routeId: closeSettlement.id,
        body: { businessId: A, techId: dani, seenBalanceCents: -41650 },
        key: "key-1",
      },
    ]);
    expect(reloads()).toBe(1);
  });

  it("Given a confirm that failed, when Try again is pressed, then the same Idempotency-Key is sent, so one settlement at most", async () => {
    const { flow, sent } = setup([failure("internal", 500), settled]);

    await flow.confirm();
    await flow.confirm();

    expect(sent.map((one) => one.key)).toEqual(["key-1", "key-1"]);
  });

  it('Given 409 `nothing_to_settle`, when the owner confirms, then it reads "Already settled" and balances are read again', async () => {
    const { flow, reloads } = setup([failure("nothing_to_settle", 409)]);

    const outcome = await flow.confirm();

    expect(outcome).toEqual({ kind: "already_settled", text: "Already settled" });
    expect(reloads()).toBe(1);
  });

  it('Given another failure, when it arrives, then it reads "Couldn\'t complete settlement" and balances are read again', async () => {
    const { flow, reloads } = setup([failure("internal", 500)]);

    const outcome = await flow.confirm();

    expect(outcome).toEqual({ kind: "failed", text: "The settle-up didn't go through" });
    expect(reloads()).toBe(1);
  });

  // Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
  it("Given a settle up with no answer, then it says we can't tell if it worked, and balances are read again without waiting for them", async () => {
    let reads = 0;
    const flow = settleFlow({
      businessId: A,
      techId: dani,
      techName: "Dani",
      balanceCents: -41650,
      call: async () => ({ ok: false, error: { code: "service_unavailable", message: "x" } }),
      newKey: () => "key-1",
      reload: () => {
        reads += 1;
        return new Promise(() => undefined);
      },
    });

    const outcome = await flow.confirm();

    expect(outcome).toEqual({
      kind: "unsure",
      text: "We can't tell if this worked. Check your connection and try again.",
    });
    expect(reads).toBe(1);
  });
});
