// Spec: agent-os/specs/2026-12-15-0630-owner-balances (B89: Confirm settlement dialog and Close week)
import {
  type ApiResult,
  closeSettlement,
  type SessionState,
  type Settlement,
  settleSide,
} from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { type Desk, settleDesk, settleDialog, settleFlow } from "./settle";
import { settleDesks } from "./settle-desks";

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
  it('Given Dani owes $416.50, when the owner opens Close week, then the dialog reads "Dani gives you $416.50" and "Confirm when the money is in your hand. This closes Dani\'s week and starts a new balance at $0."', () => {
    const tech = { techName: "Dani", balanceCents: -41650 };

    const dialog = settleDialog(tech);

    expect(dialog).toEqual({
      title: "Dani gives you $416.50",
      body: "Confirm when the money is in your hand. This closes Dani's week and starts a new balance at $0.",
      confirm: "Dani paid me $416.50",
      shortConfirm: "Dani paid me",
      first: "Dani",
      cancel: "Cancel",
      square: "You and Dani are square",
      lead: "Dani gives you",
      amount: "$416.50",
      name: "Dani",
    });
  });

  it('Given the business owes Carlos $63.00, when the owner opens Close week, then the dialog reads "You give Carlos $63.00" and "Confirm when Carlos has the money. This closes Carlos\'s week and starts a new balance at $0."', () => {
    const tech = { techName: "Carlos", balanceCents: 6300 };

    const dialog = settleDialog(tech);

    expect(dialog).toEqual({
      title: "You give Carlos $63.00",
      body: "Confirm when Carlos has the money. This closes Carlos's week and starts a new balance at $0.",
      confirm: "I paid Carlos $63.00",
      shortConfirm: "I paid Carlos",
      first: "Carlos",
      cancel: "Cancel",
      square: "You and Carlos are square",
      lead: "You give Carlos",
      amount: "$63.00",
      name: "Carlos",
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

    expect(first).toEqual({ kind: "failed", text: "The settle-up didn't go through" });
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

    expect(first).toEqual({
      kind: "unsure",
      text: "We can't tell if this worked. Check your connection and try again.",
    });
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
    expect(owes.title).toBe("Dani gives you $416.50");
    expect(owed.title).toBe("You give Carlos $63.00");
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

    expect(again.words.title).toBe("Dani gives you $470.00");
    expect(sent.map((one) => [one.idempotencyKey, one.body.seenBalanceCents])).toEqual([
      ["key-1", -41650],
      ["key-2", -47000],
    ]);
  });
});

// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381, Settling). Assumed: settle.ts exports
//   settleDesk({ businessId, call, newKey, reload(techId), haptic, onChange }), what the page holds:
//     state(): { dialog: { techId, words, sending, failed: string | null } | null, note: string | null }
//       (note: the line over the rows)
//     open({ techId, techName, balanceCents }), cancel(), confirm(): Promise<void>
//   noteFor(techId): the same line, only when it is about that tech (their balance screen)
//   settle-desks.ts keeps one desk per person and business, above every screen (use-settle.ts).
describe("settling from the Money page", () => {
  const mike = "0193b6a0-7c00-7000-8000-0000000000a2";
  const carlos = "0193b6a0-7c00-7000-8000-0000000000a3";
  const daniOwes = { techId: dani, techName: "Dani", balanceCents: -31000 };
  const mikeOwes = { techId: mike, techName: "Mike", balanceCents: -10650 };
  type Sent = {
    body: { businessId: string; techId: string; seenBalanceCents: number };
    idempotencyKey: string;
    answer: (value: Answer) => void;
    /** No answer comes, e.g. no network. */
    lose: () => void;
  };

  /** A desk whose calls wait until the test answers them. */
  function desk(read?: () => Promise<void>) {
    const sent: Sent[] = [];
    const reloaded: string[] = [];
    const haptics: string[] = [];
    let keys = 0;
    const page = settleDesk({
      businessId: shopA,
      call: (_route, input) =>
        new Promise<Answer>((answer, reject) => {
          sent.push({ ...input, answer, lose: () => reject(new Error("no network")) });
        }),
      newKey: () => {
        keys += 1;
        return `key-${keys}`;
      },
      reload: async (techId) => {
        reloaded.push(techId);
        await read?.();
      },
      haptic: (kind) => {
        haptics.push(kind);
      },
      onChange: () => undefined,
    });
    /** Confirms the open dialog and answers its call. */
    const confirmWith = async (answer: Answer) => {
      const done = page.confirm();
      sent.at(-1)?.answer(answer);
      await done;
    };
    return { page, sent, reloaded, haptics, confirmWith };
  }

  it('Given Dani\'s Settle up, then the dialog asks "Dani gives you $310.00" and nothing is sent; given Carlos\'s, "You give Carlos $63.00"', () => {
    const { page, sent } = desk();

    page.open(daniOwes);
    const danis = page.state().dialog?.words.title;
    page.cancel();
    page.open({ techId: carlos, techName: "Carlos", balanceCents: 6300 });
    const carlosTitle = page.state().dialog?.words.title;

    expect(danis).toBe("Dani gives you $310.00");
    expect(carlosTitle).toBe("You give Carlos $63.00");
    expect(sent).toEqual([]);
  });

  it("Given the main button, then `closeSettlement` is sent with that business, that tech and the balance seen, and balances and that tech's lines are read again", async () => {
    const { page, sent, reloaded, confirmWith } = desk();
    page.open(daniOwes);

    await confirmWith(settled);

    expect(sent.map((one) => one.body)).toEqual([
      { businessId: shopA, techId: dani, seenBalanceCents: -31000 },
    ]);
    expect(reloaded).toEqual([dani]);
  });

  it("Given the answer is settled, then the dialog closes, it says you are square and the success haptic plays", async () => {
    const { page, haptics, confirmWith } = desk();
    page.open(daniOwes);

    await confirmWith(settled);

    expect(page.state()).toMatchObject({
      dialog: null,
      square: { square: "You and Dani are square" },
      note: null,
    });
    expect(haptics).toEqual(["success"]);
  });

  it.each(["cancel", "drop", "close"] as const)(
    "Given it says you are square, when %s, then it goes",
    async (leave) => {
      const { page, confirmWith } = desk();
      page.open(daniOwes);
      await confirmWith(settled);

      page[leave]();

      expect(page.state().square).toBeNull();
    },
  );

  it("Given a failure and Try again, then the same Idempotency-Key is sent", async () => {
    const { page, sent, haptics, confirmWith } = desk();
    page.open(daniOwes);

    await confirmWith(failure("internal_error", 500));
    const failed = page.state();
    await confirmWith(settled);

    expect(failed.dialog).toMatchObject({
      techId: dani,
      sending: false,
      failed: "The settle-up didn't go through",
    });
    expect(failed.note).toBeNull();
    expect(sent.map((one) => one.idempotencyKey)).toEqual(["key-1", "key-1"]);
    expect(haptics).toEqual(["success"]);
  });

  it.each([
    [
      "balance_changed",
      "The balance changed, so this didn't go through. Check the amount and try again.",
    ],
    ["nothing_to_settle", "Already settled"],
  ])(
    "Given `%s`, then the dialog closes, balances are read again and the line over the rows says why",
    async (code, why) => {
      const { page, reloaded, haptics, confirmWith } = desk();
      page.open(daniOwes);

      await confirmWith(failure(code, 409));

      expect(page.state()).toEqual({ dialog: null, square: null, note: why });
      expect(reloaded).toEqual([dani]);
      expect(haptics).toEqual([]);
    },
  );

  it.each([
    ["settled", settled],
    ["failed", failure("internal_error", 500)],
    ["balance_changed", failure("balance_changed", 409)],
  ])(
    "Given Dani's dialog was closed while it sent and Mike's is open, when Dani's answer comes (%s), then Mike's dialog stays as it was and can be confirmed",
    async (_name, danisAnswer) => {
      const { page, sent } = desk();
      page.open(daniOwes);
      const danis = page.confirm();
      page.cancel();
      page.open(mikeOwes);
      const before = page.state().dialog;

      sent[0]?.answer(danisAnswer);
      await danis;
      const after = page.state().dialog;
      void page.confirm();

      expect(before).toMatchObject({ techId: mike, sending: false, failed: null });
      expect(after).toEqual(before);
      expect(sent.map((one) => [one.body.techId, one.body.seenBalanceCents])).toEqual([
        [dani, -31000],
        [mike, -10650],
      ]);
    },
  );

  it("Given Dani's dialog was closed while it sent, when it fails, then the line over the rows reads \"The settle-up with Dani didn't go through\"; the next Settle up clears it", async () => {
    const { page, sent } = desk();
    page.open(daniOwes);
    const danis = page.confirm();
    page.cancel();

    sent[0]?.answer(failure("internal_error", 500));
    await danis;
    const failed = page.state();
    page.open(mikeOwes);

    expect(failed).toEqual({
      dialog: null,
      square: null,
      note: "The settle-up with Dani didn't go through",
    });
    expect(page.state().note).toBeNull();
  });

  // Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
  it("Given a settle up on the phone with no answer, then the dialog stays and says we can't tell, and balances are read again; closed while it sent, the line over the rows names Dani", async () => {
    const { page, sent, reloaded, confirmWith } = desk();
    page.open(daniOwes);

    await confirmWith(failure("service_unavailable", 503));
    const open = page.state();
    const again = page.confirm();
    page.cancel();
    sent[1]?.answer(failure("service_unavailable", 503));
    await again;

    expect(open.dialog).toMatchObject({
      sending: false,
      failed: "We can't tell if this worked. Check your connection and try again.",
    });
    expect(page.state()).toEqual({
      dialog: null,
      square: null,
      note: "We can't tell if the settle-up with Dani went through",
    });
    expect(reloaded).toEqual([dani, dani]);
  });

  it("Given Dani's dialog was closed while it sent, when `balance_changed` comes, then the line over the rows reads \"The settle-up with Dani didn't go through\", balances are read again and no dialog opens", async () => {
    const { page, sent, reloaded, haptics } = desk();
    page.open(daniOwes);
    const danis = page.confirm();
    page.cancel();

    sent[0]?.answer(failure("balance_changed", 409));
    await danis;

    expect(page.state()).toEqual({
      dialog: null,
      square: null,
      note: "The settle-up with Dani didn't go through",
    });
    expect(reloaded).toEqual([dani]);
    expect(haptics).toEqual([]);
  });

  it.each([
    ["settled", settled],
    ["nothing_to_settle", failure("nothing_to_settle", 409)],
  ])(
    "Given Dani's dialog was closed while it sent, when the answer is %s, then the page says nothing: the money is settled",
    async (_name, answer) => {
      const { page, sent, reloaded } = desk();
      page.open(daniOwes);
      const danis = page.confirm();
      page.cancel();

      sent[0]?.answer(answer);
      await danis;

      expect(page.state()).toEqual({ dialog: null, square: null, note: null });
      expect(reloaded).toEqual([dani]);
    },
  );

  it("Given Dani's dialog was closed while it sent, when Settle up with Dani is tapped again, then the same dialog shows, still sending, and nothing more is sent", async () => {
    const { page, sent } = desk();
    page.open(daniOwes);
    const danis = page.confirm();
    page.cancel();

    page.open(daniOwes);
    const again = page.state().dialog;
    await page.confirm();
    sent[0]?.answer(settled);
    await danis;

    expect(again).toMatchObject({ techId: dani, sending: true });
    expect(sent).toHaveLength(1);
    expect(page.state().dialog).toBeNull();
  });

  it("Given a dialog that is sending, when the main button is tapped again, then nothing more is sent", async () => {
    const { page, sent } = desk();
    page.open(daniOwes);

    const first = page.confirm();
    const second = page.confirm();
    const sending = page.state().dialog?.sending;
    sent[0]?.answer(settled);
    await Promise.all([first, second]);

    expect(sending).toBe(true);
    expect(sent).toHaveLength(1);
  });

  it.each([
    [
      "fails",
      (one: Sent) => one.answer(failure("internal_error", 500)),
      "The settle-up didn't go through",
    ],
    [
      "is lost",
      (one: Sent) => one.lose(),
      "We can't tell if this worked. Check your connection and try again.",
    ],
  ])(
    "Given an answer that %s, then balances are read again without waiting, and Try again keeps the key",
    async (_name, end, words) => {
      let reads = 0;
      // A read that never ends must not hold the dialog on sending.
      const { page, sent } = desk(() => {
        reads += 1;
        return new Promise(() => undefined);
      });
      page.open(daniOwes);
      const danis = page.confirm();

      const [first] = sent;
      if (first) end(first);
      await danis;
      const failed = page.state().dialog;
      void page.confirm();

      expect(reads).toBe(1);
      expect(failed).toMatchObject({ sending: false, failed: words });
      expect(sent.map((one) => one.idempotencyKey)).toEqual(["key-1", "key-1"]);
    },
  );

  it("Given a failure and a read that fails too, then the dialog still offers Try again", async () => {
    const { page, confirmWith } = desk(() => Promise.reject(new Error("no network")));
    page.open(daniOwes);

    await confirmWith(failure("internal_error", 500));

    expect(page.state().dialog).toMatchObject({ sending: false, failed: expect.any(String) });
  });

  it("Given a line about Dani, then Dani's balance screen shows it and Mike's does not", async () => {
    const { page, confirmWith } = desk();
    page.open(daniOwes);

    await confirmWith(failure("nothing_to_settle", 409));

    expect(page.noteFor(dani)).toBe("Already settled");
    expect(page.noteFor(mike)).toBeNull();
  });

  describe("one desk above Money and the tech's balance screen", () => {
    const owner = "0193b6a0-7c00-7000-8000-0000000000c1";
    const other = "0193b6a0-7c00-7000-8000-0000000000c2";
    const shopB = "0193b6a0-7c00-7000-8000-0000000000b2";
    const signedIn = (userId: string, accessToken = "token"): SessionState => ({
      status: "signed_in",
      session: { userId, accessToken },
    });

    /** The app: a session that can change, and each screen asking for its desk. */
    function app() {
      let state = signedIn(owner);
      const listeners = new Set<() => void>();
      const desks = settleDesks({
        state: () => state,
        subscribe: (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      });
      const sent: Sent[] = [];
      const reloaded: string[] = [];
      const haptics: string[] = [];
      const make =
        (businessId: string) =>
        (onChange: () => void): Desk =>
          settleDesk({
            businessId,
            call: (_route, input) =>
              new Promise<Answer>((answer, reject) => {
                sent.push({ ...input, answer, lose: () => reject(new Error("no network")) });
              }),
            newKey: () => `key-${sent.length + 1}`,
            reload: async (techId) => {
              reloaded.push(techId);
            },
            haptic: (kind) => {
              haptics.push(kind);
            },
            onChange,
          });
      const screen = (userId = owner, businessId = shopA) =>
        desks.find({ userId, businessId }, make(businessId));
      const session = (next: SessionState) => {
        state = next;
        for (const listener of listeners) listener();
      };
      return { screen, session, sent, reloaded, haptics };
    }

    it("Given Dani's dialog was closed on Money while it sent, when Close week is tapped on Dani's balance screen, then the same dialog shows, still sending, and nothing more is sent", async () => {
      const { screen, sent } = app();
      const money = screen();
      money.open(daniOwes);
      void money.confirm();
      money.cancel();

      const techScreen = screen();
      techScreen.open(daniOwes);
      await techScreen.confirm();

      expect(techScreen.state().dialog).toMatchObject({ techId: dani, sending: true });
      expect(sent).toHaveLength(1);
    });

    it("Given Dani's balance screen was left while it sent, when it fails, then Money's line reads \"The settle-up with Dani didn't go through\"", async () => {
      const { screen, sent } = app();
      const money = screen();
      let changes = 0;
      money.subscribe(() => {
        changes += 1;
      });
      const techScreen = screen();
      techScreen.open(daniOwes);
      const danis = techScreen.confirm();
      techScreen.cancel();
      const before = changes;

      sent[0]?.answer(failure("internal_error", 500));
      await danis;

      expect(money.state().note).toBe("The settle-up with Dani didn't go through");
      expect(changes).toBeGreaterThan(before);
      // React reads the state again and again: the same object until it changes.
      expect(money.state()).toBe(money.state());
    });

    it("Given two businesses, then each has its own desk", () => {
      const { screen } = app();
      screen().open(daniOwes);

      expect(screen(owner, shopB).state().dialog).toBeNull();
    });

    it("Given a refreshed session of the same person, then the desk stays", () => {
      const { screen, session } = app();
      screen().open(daniOwes);

      session(signedIn(owner, "token-2"));

      expect(screen().state().dialog).toMatchObject({ techId: dani });
    });

    it.each<[string, SessionState, string]>([
      ["signs out and in again", { status: "signed_out" }, owner],
      ["is replaced by another person", signedIn(other), other],
    ])(
      "Given a settle-up on its way, when the person %s, then the next desk is empty and the late answer does nothing",
      async (_name, next, nextUser) => {
        const { screen, session, sent, reloaded, haptics } = app();
        const money = screen();
        money.open(daniOwes);
        const danis = money.confirm();

        session(next);
        session(signedIn(nextUser));
        sent[0]?.answer(settled);
        await danis;

        expect(screen(nextUser).state()).toEqual({ dialog: null, square: null, note: null });
        expect(haptics).toEqual([]);
        expect(reloaded).toEqual([]);
      },
    );
  });
});
