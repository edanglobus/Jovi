// Spec: agent-os/specs/2026-12-15-0630-owner-balances (B89: Confirm settlement dialog and Close week)
import { type ApiResult, closeSettlement, type Settlement, settleSide } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { settleDialog, settleFlow } from "./settle";

const dani = "0193b6a0-7c00-7000-8000-0000000000a1";
const shopA = "0193b6a0-7c00-7000-8000-0000000000b1";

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
function setup(answers: Answer[]) {
  const sent: { routeId: string; input: unknown }[] = [];
  let reloads = 0;
  let keys = 0;
  const flow = settleFlow({
    businessId: shopA,
    techId: dani,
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
        input: { body: { businessId: shopA, techId: dani }, idempotencyKey: "key-1" },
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
      techId: dani,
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
