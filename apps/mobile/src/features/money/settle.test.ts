// Spec: agent-os/specs/2026-12-15-0630-owner-balances (B89: Confirm settlement dialog and Close week)
import { type ApiResult, closeSettlement, type Settlement, settleSide } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { settleDialog, settleFlow } from "./settle";

const dani = "0193b6a0-7c00-7000-8000-0000000000a1";
const shopA = "0193b6a0-7c00-7000-8000-0000000000b1";

const daniRow = { techId: dani, techName: "Dani", balanceCents: -41650 };

type Answer = ApiResult<{ settlement: Settlement }>;

const settled: Answer = {
  ok: true,
  value: {
    settlement: {
      id: "0193b6a0-7c00-7000-8000-0000000000f1",
      businessId: shopA,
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

/** Stands in for api.call and the reload: answers in turn and keeps what was sent. */
function setup(answers: Answer[], tech = daniRow) {
  const sent: { routeId: string; input: unknown }[] = [];
  let reloads = 0;
  let keys = 0;
  const flow = settleFlow({
    businessId: shopA,
    ...tech,
    call: async (route, input) => {
      sent.push({ routeId: route.id, input });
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

describe("settleDialog", () => {
  it('Given Dani owes $416.50, when the owner opens Close week, then the dialog reads "Mark $416.50 as received?" and "Confirm that Dani paid you. This closes Dani\'s week and starts a new balance at $0."', () => {
    const tech = { techName: "Dani", balanceCents: -41650 };

    const dialog = settleDialog(tech);

    expect(dialog).toEqual({
      title: "Mark $416.50 as received?",
      body: "Confirm that Dani paid you. This closes Dani's week and starts a new balance at $0.",
      confirm: "Mark as received",
      cancel: "Cancel",
    });
  });

  it('Given the business owes Carlos $63.00, when the owner opens Close week, then the dialog reads "Mark $63.00 as paid?" and "Confirm that you paid Carlos. This closes Carlos\'s week and starts a new balance at $0."', () => {
    const tech = { techName: "Carlos", balanceCents: 6300 };

    const dialog = settleDialog(tech);

    expect(dialog).toEqual({
      title: "Mark $63.00 as paid?",
      body: "Confirm that you paid Carlos. This closes Carlos's week and starts a new balance at $0.",
      confirm: "Mark as paid",
      cancel: "Cancel",
    });
  });
});

describe("settleFlow", () => {
  it("Given the dialog, when the owner taps Cancel, then nothing is sent", () => {
    const { flow, sent, reloads } = setup([]);

    flow.cancel();

    expect(sent).toEqual([]);
    expect(reloads()).toBe(0);
  });

  it("Given the dialog, when the owner confirms, then `closeSettlement` is sent with that business and tech, and balances and lines are read again", async () => {
    const { flow, sent, reloads } = setup([settled]);

    const outcome = await flow.confirm();

    expect(outcome).toEqual({ kind: "settled" });
    expect(sent).toEqual([
      {
        routeId: closeSettlement.id,
        input: {
          body: { businessId: shopA, techId: dani, seenBalanceCents: -41650 },
          idempotencyKey: "key-1",
        },
      },
    ]);
    expect(reloads()).toBe(1);
  });

  it("Given a confirm that failed, when the owner taps Try again, then the same Idempotency-Key is sent, so one settlement at most", async () => {
    const { flow, sent } = setup([failure("internal_error", 500), settled]);

    const first = await flow.confirm();
    const again = await flow.confirm();

    expect(first).toEqual({ kind: "failed", text: "Couldn't complete settlement" });
    expect(again).toEqual({ kind: "settled" });
    expect(sent.map((one) => (one.input as { idempotencyKey: string }).idempotencyKey)).toEqual([
      "key-1",
      "key-1",
    ]);
  });

  it("Given the call throws (no network), when the owner confirms, then it reads the failure and Try again sends the same Idempotency-Key", async () => {
    const sent: string[] = [];
    let calls = 0;
    const flow = settleFlow({
      businessId: shopA,
      ...daniRow,
      call: async (_route, input) => {
        sent.push(input.idempotencyKey);
        calls += 1;
        if (calls === 1) throw new Error("Network request failed");
        return settled;
      },
      newKey: () => `key-${calls + 1}`,
      reload: async () => {
        // Nothing to read again in this test.
      },
    });

    const first = await flow.confirm();
    const again = await flow.confirm();

    expect(first).toEqual({ kind: "failed", text: "Couldn't complete settlement" });
    expect(again).toEqual({ kind: "settled" });
    expect(sent).toEqual(["key-1", "key-1"]);
  });

  it('Given 409 `nothing_to_settle`, when the owner confirms, then it reads "Already settled" and balances are read again', async () => {
    const { flow, reloads } = setup([failure("nothing_to_settle", 409)]);

    const outcome = await flow.confirm();

    expect(outcome).toEqual({ kind: "already_settled", text: "Already settled" });
    expect(reloads()).toBe(1);
  });
});

describe("settle dialog uses the shared side (B102)", () => {
  it("Given a balance below 0 and above 0, when the dialog opens, then its words follow `settleSide` from @jovi/shared", () => {
    const owes = settleDialog({ techName: "Dani", balanceCents: -41650 });
    const owed = settleDialog({ techName: "Carlos", balanceCents: 6300 });

    expect([settleSide(-41650), settleSide(6300)]).toEqual(["received", "paid"]);
    expect(owes.title).toBe("Mark $416.50 as received?");
    expect(owed.title).toBe("Mark $63.00 as paid?");
  });
});

// Spec: agent-os/specs/2026-12-23-0001-settle-up-seen-amount (B441)
describe("settleFlow sends the amount seen", () => {
  const changedText =
    "The balance changed, so this didn't go through. Check the amount and try again.";
  type Input = { body: { seenBalanceCents?: number }; idempotencyKey: string };

  /** Opens dialogs one after another, each on the balances as they are then, like the screen. */
  function screen(answers: Answer[]) {
    const sent: Input[] = [];
    const money = { row: daniRow, reloads: 0, keys: 0 };
    const open = () =>
      settleFlow({
        businessId: shopA,
        ...money.row,
        call: async (_route, input) => {
          sent.push(input);
          return answers.shift() ?? settled;
        },
        newKey: () => {
          money.keys += 1;
          return `key-${money.keys}`;
        },
        reload: async () => {
          money.reloads += 1;
        },
      });
    return { money, open, sent };
  }

  it("Given Dani owes $416.50, when the owner confirms, then `closeSettlement` is sent with `seenBalanceCents` -41650", async () => {
    const { open, sent } = screen([settled]);

    await open().confirm();

    expect(sent.map((one) => one.body)).toEqual([
      { businessId: shopA, techId: dani, seenBalanceCents: -41650 },
    ]);
  });

  it("Given the open dialog, when the balance is read again with another amount, then the dialog keeps the amount it opened with and Confirm sends that one", async () => {
    const { money, open, sent } = screen([settled]);
    const flow = open();

    money.row = { ...daniRow, balanceCents: -47000 };
    await flow.confirm();

    expect(flow.words).toEqual(settleDialog(daniRow));
    expect(sent.map((one) => one.body.seenBalanceCents)).toEqual([-41650]);
  });

  it("Given a confirm that failed, when the owner taps Try again, then the same Idempotency-Key and the same amount are sent", async () => {
    const { money, open, sent } = screen([failure("internal_error", 500), settled]);
    const flow = open();
    await flow.confirm();

    money.row = { ...daniRow, balanceCents: -47000 };
    await flow.confirm();

    expect(sent.map((one) => [one.idempotencyKey, one.body.seenBalanceCents])).toEqual([
      ["key-1", -41650],
      ["key-1", -41650],
    ]);
  });

  // The dialog closes on every outcome that is not "failed" (use-settle.ts).
  it('Given 409 `balance_changed`, when the owner confirms, then the dialog closes, balances and lines are read again, and it reads "The balance changed, so this didn\'t go through. Check the amount and try again."', async () => {
    const { money, open } = screen([failure("balance_changed", 409)]);

    const outcome = await open().confirm();

    expect(outcome).toEqual({ kind: "balance_changed", text: changedText });
    expect(money.reloads).toBe(1);
  });

  it("Given a refused settlement, when the owner opens Close week again, then the dialog has the new amount and Confirm sends it with a new Idempotency-Key", async () => {
    const { money, open, sent } = screen([failure("balance_changed", 409), settled]);
    await open().confirm();
    money.row = { ...daniRow, balanceCents: -47000 };

    const again = open();
    await again.confirm();

    expect(again.words.title).toBe("Mark $470.00 as received?");
    expect(sent.map((one) => [one.idempotencyKey, one.body.seenBalanceCents])).toEqual([
      ["key-1", -41650],
      ["key-2", -47000],
    ]);
  });
});
