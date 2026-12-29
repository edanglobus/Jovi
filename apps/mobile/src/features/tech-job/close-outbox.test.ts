// Spec: agent-os/specs/2026-12-14-2020-tech-offline (F15: a close with no network is kept and
// sent once when the network is back). Since B94 closes live in the one action queue
// (offline-moves.test.ts has the moves). Two closes of one job: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B578).
import { type ApiResult, closeJob, type JobClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { errorMessage } from "../../i18n";
import { type CloseBody, closeBody, emptyCloseForm, pickMethod } from "./close-form";
import { sendCloseInOrder } from "./close-order";
import {
  type ActionQueue,
  type CloseStorage,
  closeOrSave,
  createActionQueue,
  createActionRounds,
  dropUnsent,
  jobCloseState,
  type NotSentReason,
  OUTBOX_KEY_PREFIX,
  QUEUE_KEY_PREFIX,
  queueSummary,
  readUnsent,
  type SavedClose,
  savedMoney,
  waitingFor,
} from "./close-outbox";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_2 = "0193b6a0-7c00-7000-8000-0000000000c2";
const JOB_3 = "0193b6a0-7c00-7000-8000-0000000000c3";

const body: CloseBody = {
  businessId: BUSINESS,
  result: "done",
  amountCents: 18500,
  parts: [],
  paymentMethod: "cash",
  paidTo: "tech",
  confirmPartsAboveAmount: false,
};
const close: JobClose = {
  result: "done",
  closedAt: "2026-12-14T16:00:00.000Z",
  closedBy: ANN,
  cancelReason: null,
  money: {
    amountCents: 18500,
    parts: [],
    partsCents: 0,
    paymentMethod: "cash",
    paidTo: "tech",
    techPercent: 35,
    techShareCents: 6475,
    businessShareCents: 12025,
    balanceChangeCents: -12025,
  },
};
type Sent = ApiResult<{ close: JobClose }>;
const closed: Sent = { ok: true, value: { close } };
const fail = (code: string, status = 409): Sent => ({
  ok: false,
  status,
  error: { code, message: code },
});
const offline = fail("service_unavailable", 503);
/** The person left before the answer came (B697): it may have landed. */
const sessionEnded: Sent = {
  ok: false,
  error: { code: "session_ended", message: "The session ended" },
};

function memoryStorage(): CloseStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
}

/** Rounds over closes only: a move here would be a bug. */
const createSendRounds = (
  outbox: Pick<ActionQueue, "list" | "remove" | "markNotSent" | "countWait">,
  send: (saved: SavedClose) => Promise<Sent>,
  isOwner?: () => boolean,
) =>
  createActionRounds(
    outbox,
    {
      move: async () => {
        throw new Error("no moves saved here");
      },
      readJob: async () => {
        throw new Error("no moves saved here");
      },
      close: send,
    },
    isOwner,
  );

const entry = (key: string, jobId = JOB, savedAt = 1) => ({
  kind: "close" as const,
  key,
  businessId: BUSINESS,
  jobId,
  body,
  savedAt,
});

describe("closeOrSave", () => {
  it("Given a close sent with no network, when the answer comes back, then the exact body and its key are saved and the screen shows saved", async () => {
    const storage = memoryStorage();
    const outbox = createActionQueue(storage, ANN, () => 5);
    const answer = await closeOrSave(
      offline,
      { key: "key-1", businessId: BUSINESS, jobId: JOB, body },
      outbox,
    );
    expect(answer).toEqual({ kind: "saved" });
    const again = await createActionQueue(storage, ANN).list();
    // Read again, a body with no `techId` gets the list owner's id (B572).
    const withId = { ...body, techId: ANN };
    expect(again).toEqual([{ ...entry("key-1", JOB, 5), body: withId, notSent: null }]);
  });

  // Spec: agent-os/specs/2026-12-26-1000-late-answers-after-log-out
  it("Given a close whose answer was dropped, then it is saved in its person's list with the same key and body", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN, () => 5);
    const sent = { key: "key-1", businessId: BUSINESS, jobId: JOB, body };

    expect(await closeOrSave(sessionEnded, sent, outbox)).toEqual({ kind: "saved" });

    const withId = { ...body, techId: ANN };
    expect(await outbox.list()).toEqual([
      { ...entry("key-1", JOB, 5), body: withId, notSent: null },
    ]);
  });

  it("Given a close that reached the API, when the answer comes back, then nothing is saved and the answer is shown", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN);
    const sent = { key: "key-1", businessId: BUSINESS, jobId: JOB, body };
    expect(await closeOrSave(closed, sent, outbox)).toEqual({ kind: "closed", close });
    expect(await closeOrSave(fail("illegal_status_change"), sent, outbox)).toEqual({
      kind: "changed",
    });
    expect(await outbox.list()).toEqual([]);
  });

  it("Given the phone can't save it, when the close had no network, then the screen says offline as before", async () => {
    const storage = memoryStorage();
    storage.setItem = async () => {
      throw new Error("keychain locked");
    };
    const outbox = createActionQueue(storage, ANN);
    const sent = { key: "key-1", businessId: BUSINESS, jobId: JOB, body };
    expect(await closeOrSave(offline, sent, outbox)).toEqual({ kind: "offline" });
    // Not on disk, so the screens must not say it is saved.
    expect(outbox.snapshot()).toEqual([]);
    expect(waitingFor(outbox.snapshot(), JOB)).toBeUndefined();
  });

  it("Given the saved list can't be read (locked keychain), when a close is saved, then nothing already saved is written over, and a later read works again", async () => {
    const storage = memoryStorage();
    await createActionQueue(storage, ANN).save(entry("key-1"));
    const getItem = storage.getItem;
    let locked = true;
    storage.getItem = async (key) => {
      if (locked) throw new Error("keychain locked");
      return getItem(key);
    };
    const outbox = createActionQueue(storage, ANN);
    await expect(outbox.save(entry("key-2", JOB_2, 2))).rejects.toThrow();
    locked = false;
    await outbox.save(entry("key-2", JOB_2, 2));
    expect((await outbox.list()).map((s) => s.key)).toEqual(["key-1", "key-2"]);
  });
});

describe("send rounds", () => {
  it("Given a saved close, when a round runs with the network back, then it is sent with the same body and key, removed, and the job is named", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN);
    await outbox.save(entry("key-1"));
    const sent: SavedClose[] = [];
    const rounds = createSendRounds(outbox, async (saved) => {
      sent.push(saved);
      return closed;
    });
    const round = await rounds.run();
    // The list is Ann's, so it adds her id (B577).
    expect(sent.map((s) => [s.key, s.body])).toEqual([["key-1", { ...body, techId: ANN }]]);
    expect(round.closed.map((s) => s.jobId)).toEqual([JOB]);
    expect(await outbox.list()).toEqual([]);
  });

  it("Given a saved close, when rounds run several times and two start at once, then every send uses the same key, rounds never overlap, and it leaves once", async () => {
    const storage = memoryStorage();
    await createActionQueue(storage, ANN).save(entry("key-1"));
    // The app was closed and opened again: a new outbox over the same storage.
    const outbox = createActionQueue(storage, ANN);
    const keys: string[] = [];
    let running = 0;
    let most = 0;
    const answers = [offline, offline, closed, closed];
    const rounds = createSendRounds(outbox, async (saved) => {
      running += 1;
      most = Math.max(most, running);
      keys.push(saved.key);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running -= 1;
      return answers.shift() ?? closed;
    });
    await rounds.run();
    await rounds.run();
    const [a, b] = await Promise.all([rounds.run(), rounds.run()]);
    await rounds.run();
    expect(keys).toEqual(["key-1", "key-1", "key-1"]);
    expect(most).toBe(1);
    expect(a).toBe(b);
    expect(a.closed.map((s) => s.key)).toEqual(["key-1"]);
    expect(await createActionQueue(storage, ANN).list()).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-26-1000-late-answers-after-log-out
  it("Given a round, when a close's answer is dropped, then the round stops, and the close waits and is not marked as refused", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN);
    await outbox.save(entry("key-1", JOB, 1));
    await outbox.save(entry("key-2", JOB_2, 2));
    const keys: string[] = [];
    const rounds = createSendRounds(outbox, async (saved) => {
      keys.push(saved.key);
      return sessionEnded;
    });

    await rounds.run();

    expect(keys).toEqual(["key-1"]);
    expect((await outbox.list()).map((s) => s.notSent)).toEqual([null, null]);
  });

  it("Given two saved closes, when the first still has no network, then the round stops and keeps both, oldest first", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN);
    await outbox.save(entry("key-2", JOB_2, 2));
    await outbox.save(entry("key-1", JOB, 1));
    const keys: string[] = [];
    const rounds = createSendRounds(outbox, async (saved) => {
      keys.push(saved.key);
      return offline;
    });
    expect((await rounds.run()).closed).toEqual([]);
    expect(keys).toEqual(["key-1"]);
    expect((await outbox.list()).map((s) => s.key)).toEqual(["key-1", "key-2"]);
  });

  it.each([
    ["401 `not_signed_in`", fail("not_signed_in", 401)],
    ["401 `token_invalid`", fail("token_invalid", 401)],
    ["429", fail("rate_limited", 429)],
    ["500", fail("internal_error", 500)],
    ["503", offline],
  ])(
    "Given a saved close, when the API answers %s, then it stays waiting for the next round",
    async (_, answer) => {
      const outbox = createActionQueue(memoryStorage(), ANN);
      await outbox.save(entry("key-1"));
      await createSendRounds(outbox, async () => answer).run();
      const withId = { ...body, techId: ANN };
      expect(await outbox.list()).toEqual([{ ...entry("key-1"), body: withId, notSent: null }]);
    },
  );

  it.each([
    ["the job changed", fail("illegal_status_change")],
    ["404", fail("not_found", 404)],
    ["the parts question", fail("parts_above_amount_not_confirmed")],
    ["a bad body", fail("validation_failed", 400)],
  ])(
    "Given a saved close, when the API answers %s, then it stays as not sent with the reason, is not sent again, and leaves when dismissed",
    async (_, answer) => {
      const outbox = createActionQueue(memoryStorage(), ANN);
      await outbox.save(entry("key-1"));
      let sends = 0;
      const rounds = createSendRounds(outbox, async () => {
        sends += 1;
        return answer;
      });
      await rounds.run();
      await rounds.run();
      expect(sends).toBe(1);
      const [saved] = await outbox.list();
      expect(saved?.notSent).toEqual(answer.ok ? null : answer.error);
      expect(waitingFor(await outbox.list(), JOB)).toBeUndefined();
      await outbox.remove("key-1");
      expect(await outbox.list()).toEqual([]);
    },
  );

  it("Given a round in flight, when the person on the phone changes, then no further close is sent", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN);
    await outbox.save(entry("key-1", JOB, 1));
    await outbox.save(entry("key-2", JOB_2, 2));
    let owner = true;
    const keys: string[] = [];
    const rounds = createSendRounds(
      outbox,
      async (saved) => {
        keys.push(saved.key);
        owner = false;
        return closed;
      },
      () => owner,
    );
    expect((await rounds.run()).closed.map((s) => s.key)).toEqual(["key-1"]);
    expect(keys).toEqual(["key-1"]);
    expect((await outbox.list()).map((s) => s.key)).toEqual(["key-2"]);
  });

  it("Given a close the server keeps failing (500 or 429), when a round runs, then it stays waiting and the closes after it are still sent", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN);
    await outbox.save(entry("key-1", JOB, 1));
    await outbox.save(entry("key-2", JOB_2, 2));
    const rounds = createSendRounds(outbox, async (saved) =>
      saved.key === "key-1" ? fail("internal_error", 500) : closed,
    );
    expect((await rounds.run()).closed.map((s) => s.key)).toEqual(["key-2"]);
    const withId = { ...body, techId: ANN };
    expect(await outbox.list()).toEqual([
      { ...entry("key-1", JOB, 1), body: withId, notSent: null },
    ]);
  });

  it("Given a send that throws, when the round runs, then the close stays waiting and the next round can run", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN);
    await outbox.save(entry("key-1"));
    let calls = 0;
    const rounds = createSendRounds(outbox, async () => {
      calls += 1;
      if (calls === 1) throw new Error("boom");
      return closed;
    });
    await expect(rounds.run()).resolves.toEqual({ moved: [], closed: [] });
    expect((await rounds.run()).closed).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
describe("a saved close as not paid", () => {
  it("Given closes as not paid with a price and without one and no network, when the app opens again with the network back, then both are sent as they were saved", async () => {
    const storage = memoryStorage();
    const notPaid = { businessId: BUSINESS, result: "not_paid" as const, parts: [] };
    const bodies: CloseBody[] = [
      { ...notPaid, amountCents: 18500, confirmPartsAboveAmount: false },
      { ...notPaid, confirmPartsAboveAmount: false },
    ];
    const before = createActionQueue(storage, ANN);
    await before.save({ ...entry("key-1", JOB, 1), body: bodies[0] as CloseBody });
    await before.save({ ...entry("key-2", JOB_2, 2), body: bodies[1] as CloseBody });

    const outbox = createActionQueue(storage, ANN);
    const sent: CloseBody[] = [];
    const rounds = createSendRounds(outbox, async (saved) => {
      sent.push(saved.body);
      return closed;
    });
    await rounds.run();

    expect(sent).toEqual(bodies.map((saved) => ({ ...saved, techId: ANN })));
    expect(await outbox.list()).toEqual([]);
  });
});

describe("close outbox storage", () => {
  it("Given a person's saved closes, when another person uses the phone, then they see and send none of them", async () => {
    const storage = memoryStorage();
    await createActionQueue(storage, ANN).save(entry("key-1"));
    const olive = createActionQueue(storage, OLIVE);
    expect(await olive.list()).toEqual([]);
    let sends = 0;
    await createSendRounds(olive, async () => {
      sends += 1;
      return closed;
    }).run();
    expect(sends).toBe(0);
    expect([...storage.values.keys()]).toEqual([`${QUEUE_KEY_PREFIX}.${ANN}`]);
  });

  it.each([
    ["not JSON", "{oops"],
    ["the wrong shape", JSON.stringify([{ key: 1 }])],
    ["a bad body", JSON.stringify([{ ...entry("key-1"), body: { result: "x" }, notSent: null }])],
  ])(
    "Given saved data that is %s, when the list loads, then it is empty and nothing crashes",
    async (_, saved) => {
      const storage = memoryStorage();
      storage.values.set(`${QUEUE_KEY_PREFIX}.${ANN}`, saved);
      expect(await createActionQueue(storage, ANN).list()).toEqual([]);
    },
  );

  it("Given saves and a listener, when the list loads and changes, then the listener gets each new list", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN);
    const seen: number[] = [];
    const stop = outbox.subscribe((items) => seen.push(items.length));
    await outbox.save(entry("key-1"));
    await outbox.save(entry("key-1"));
    await outbox.remove("key-1");
    stop();
    await outbox.save(entry("key-2"));
    expect(seen).toEqual([0, 1, 1, 0]);
    expect(outbox.snapshot().map((s) => s.key)).toEqual(["key-2"]);
  });
});

describe("what the screens show", () => {
  it("Given a close waiting for a job, when its screens ask, then they get it; another job gets none", () => {
    const items: SavedClose[] = [{ ...entry("key-1"), notSent: null }];
    expect(waitingFor(items, JOB)?.key).toBe("key-1");
    expect(waitingFor(items, JOB_2)).toBeUndefined();
  });

  it("Given the saved list not read yet, or a close waiting for the job, when the job screen shows, then the close buttons hide; the note shows only for a waiting close", () => {
    const items: SavedClose[] = [{ ...entry("key-1"), notSent: null }];
    expect(jobCloseState(null, JOB)).toEqual({ hideClose: false, showSaved: false });
    expect(jobCloseState({ ready: false, items: [] }, JOB)).toEqual({
      hideClose: true,
      showSaved: false,
    });
    expect(jobCloseState({ ready: true, items }, JOB)).toEqual({
      hideClose: true,
      showSaved: true,
    });
    expect(jobCloseState({ ready: true, items }, JOB_2)).toEqual({
      hideClose: false,
      showSaved: false,
    });
  });

  it("Given waiting and not sent closes, when Today shows, then it counts the waiting ones and lists the not sent ones with their amount and method", () => {
    const error = { code: "illegal_status_change", message: "changed" };
    const items: SavedClose[] = [
      { ...entry("key-1"), notSent: null },
      { ...entry("key-2", JOB_2), notSent: null },
      { ...entry("key-3"), notSent: error },
    ];
    const summary = queueSummary(items);
    expect(savedMoney(body)).toEqual({ amountCents: 18500, method: "cash" });
    // With tax (B720): what the customer paid, not the price.
    expect(savedMoney({ ...body, taxBasisPoints: 825 } as typeof body)).toEqual({
      amountCents: 20026,
      method: "cash",
    });
    expect(
      savedMoney({ businessId: BUSINESS, result: "customer_canceled", cancelReason: "No show" }),
    ).toBeNull();
    expect(summary.waiting).toBe(2);
    expect(summary.notSent.map((s) => [s.key, s.notSent])).toEqual([["key-3", error]]);
  });
});

// Spec: agent-os/specs/2026-12-18-2000-sign-out-warning (B243: sign out warns with the count of
// changes still waiting, and "Sign out and drop them" removes them)
describe("unsent changes at sign out", () => {
  const move = (key: string, savedAt: number) => ({
    kind: "move" as const,
    key,
    businessId: BUSINESS,
    jobId: JOB,
    body: { businessId: BUSINESS, status: "on_the_way" as const },
    savedAt,
  });
  const saveClose = (key: string, savedAt: number) => ({
    kind: "close" as const,
    key,
    businessId: BUSINESS,
    jobId: JOB_2,
    body,
    savedAt,
  });

  it("Given 2 status moves and 1 close waiting, when the person taps Sign out, then they are counted by kind", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    await queue.save(move("m-1", 1));
    await queue.save(move("m-2", 2));
    await queue.save(saveClose("c-1", 3));

    const unsent = await readUnsent(queue);

    expect(unsent).toEqual({ moves: 2, closes: 1, photos: 0 });
  });

  it('Given only refused ("not sent") rows, when the person taps Sign out, then no warning shows and those rows stay', async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    await queue.save(saveClose("c-1", 1));
    await queue.markNotSent("c-1", { code: "illegal_status_change", message: "no" });

    const unsent = await readUnsent(queue);
    await dropUnsent(queue, null);

    expect(unsent).toEqual({ moves: 0, closes: 0, photos: 0 });
    expect((await queue.list()).map((s) => s.key)).toEqual(["c-1"]);
  });

  it("Given a saved list not loaded yet, when the person taps Sign out, then the list is read first and its waiting changes are counted", async () => {
    const storage = memoryStorage();
    await createActionQueue(storage, ANN).save(saveClose("c-1", 1));
    const fresh = createActionQueue(storage, ANN);

    const unsent = await readUnsent(fresh);

    expect(fresh.snapshot()).toHaveLength(1);
    expect(unsent).toEqual({ moves: 0, closes: 1, photos: 0 });
  });

  it("Given the saved list cannot be read, when the person taps Sign out, then the list as last loaded is counted", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    await queue.save(move("m-1", 1));
    const locked = {
      list: async () => {
        throw new Error("keychain locked");
      },
      snapshot: queue.snapshot,
      brokenCount: queue.brokenCount,
    };

    const unsent = await readUnsent(locked);

    expect(unsent).toEqual({ moves: 1, closes: 0, photos: 0 });
  });

  it('Given the warning, when the person taps "Sign out and drop them", then the waiting changes leave the phone and refused rows stay', async () => {
    const storage = memoryStorage();
    const queue = createActionQueue(storage, ANN);
    await queue.save(move("m-1", 1));
    await queue.save(saveClose("c-1", 2));
    await queue.save(saveClose("c-2", 3));
    await queue.markNotSent("c-2", { code: "not_found", message: "gone" });

    await dropUnsent(queue, null);

    expect((await queue.list()).map((s) => s.key)).toEqual(["c-2"]);
    expect(await createActionQueue(storage, ANN).list()).toHaveLength(1);
  });

  it("Given Ann's and Olive's saved lists on one phone, when Ann signs out and drops hers, then Olive's list stays", async () => {
    const storage = memoryStorage();
    const ann = createActionQueue(storage, ANN);
    const olive = createActionQueue(storage, OLIVE);
    await ann.save(saveClose("ann-1", 1));
    await olive.save(saveClose("olive-1", 2));

    await dropUnsent(ann, null);

    expect(await createActionQueue(storage, ANN).list()).toEqual([]);
    expect((await createActionQueue(storage, OLIVE).list()).map((s) => s.key)).toEqual(["olive-1"]);
  });
});

// Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close (B433), "Phone". `jobLeft` is what
// takes the job out of the phone's saved copy.
describe("a taken close leaves the saved copy", () => {
  it("Given a saved job, when the API takes its close, then its schedule row and saved job leave the phone, and with no network neither shows (sent at once)", async () => {
    const left: string[][] = [];
    const outbox = createActionQueue(memoryStorage(), ANN);

    const outcome = await sendCloseInOrder(
      { key: "key-1", businessId: BUSINESS, jobId: JOB, body, photo: null },
      {
        queue: outbox,
        rounds: createSendRounds(outbox, async () => closed),
        send: async () => closed,
        device: null,
        jobLeft: async (businessId: string, jobId: string) => {
          left.push([businessId, jobId]);
        },
      },
    );

    expect(outcome.kind).toBe("closed");
    expect(left).toEqual([[BUSINESS, JOB]]);
  });

  it("Given a close saved offline, when it waits, then the copy stays; when a later round sends it, then the job leaves the copy", async () => {
    const left: string[][] = [];
    const outbox = createActionQueue(memoryStorage(), ANN);
    await outbox.save(entry("key-1"));
    const answers = [offline, closed];
    const rounds = createActionRounds(outbox, {
      move: async () => {
        throw new Error("no moves saved here");
      },
      readJob: async () => {
        throw new Error("no moves saved here");
      },
      close: async () => answers.shift() ?? closed,
      jobLeft: async (businessId: string, jobId: string) => {
        left.push([businessId, jobId]);
      },
    });

    await rounds.run();
    const whileWaiting = [...left];
    await rounds.run();

    expect(whileWaiting).toEqual([]);
    expect(left).toEqual([[BUSINESS, JOB]]);
  });
});

// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552)
describe("closes saved offline by an older build", () => {
  const part = (name: string) => ({ name, quantity: 1, costCents: 500, paidBy: "tech" as const });
  // Each close has its own job: closes of one job go newest first (B578).
  const jobOf: Record<string, string> = { "key-1": JOB, "key-2": JOB_2, "key-3": JOB_3 };
  const savedAs = (key: string, savedAt: number, itsBody: CloseBody, jobId = jobOf[key]) => ({
    ...entry(key, jobId, savedAt),
    body: itsBody,
    notSent: null as NotSentReason | null,
  });
  const left = (cancelReason: string): CloseBody => ({
    businessId: BUSINESS,
    result: "customer_canceled",
    cancelReason,
  });
  /** As the phone sends it: the list is Ann's, so the read adds her id (B572). */
  const byAnn = (itsBody: CloseBody): CloseBody => ({ ...itsBody, techId: ANN });
  const lists = [
    ["today's list", QUEUE_KEY_PREFIX],
    ["the B28 list", OUTBOX_KEY_PREFIX],
  ] as const;
  /** The saved text as that build wrote it: B28 saved closes with no kind. */
  const storageWith = (prefix: string, saved: ReturnType<typeof savedAs>[]) => {
    const storage = memoryStorage();
    const old = prefix === OUTBOX_KEY_PREFIX;
    const rows = saved.map(({ kind, ...rest }) => (old ? rest : { kind, ...rest }));
    storage.values.set(`${prefix}.${ANN}`, JSON.stringify(rows));
    return storage;
  };

  it.each(lists)(
    "Given closes saved offline by an older build, one with a tab in a part name, when the phone reads them, then all are kept and that one is sent clean with its same key (%s)",
    async (_, prefix) => {
      const storage = storageWith(prefix, [
        savedAs("key-1", 1, { ...body, parts: [part("Deadbolt")] }),
        savedAs("key-2", 2, { ...body, parts: [part("Pins"), part("Dead\tbolt \ud83d")] }),
        savedAs("key-3", 3, left("Gate\u000042\r\nBye")),
      ]);
      const outbox = createActionQueue(storage, ANN);
      const sent: SavedClose[] = [];

      const kept = await outbox.list();
      await createSendRounds(outbox, async (saved) => {
        sent.push(saved);
        return closed;
      }).run();

      expect(kept.map((saved) => saved.key)).toEqual(["key-1", "key-2", "key-3"]);
      expect(outbox.isBroken()).toBe(false);
      expect(sent.map((saved) => [saved.key, saved.body])).toEqual([
        ["key-1", byAnn({ ...body, parts: [part("Deadbolt")] })],
        ["key-2", byAnn({ ...body, parts: [part("Pins"), part("Dead bolt")] })],
        ["key-3", byAnn(left("Gate 42\nBye"))],
      ]);
      for (const saved of sent) expect(closeJob.body.safeParse(saved.body).success).toBe(true);
    },
  );

  // Cleaned, such a text is empty, and the contract refuses an empty one: the list must not break.
  it.each(lists)(
    "Given a saved close whose part name or reason is control characters only, when the phone reads the list, then all are kept (%s)",
    async (_, prefix) => {
      const storage = storageWith(prefix, [
        savedAs("key-1", 1, body),
        savedAs("key-2", 2, { ...body, parts: [part("\u0000")] }),
        savedAs("key-3", 3, left("\u0007")),
      ]);
      const outbox = createActionQueue(storage, ANN);

      const kept = await outbox.list();

      expect(kept.map((saved) => saved.key)).toEqual(["key-1", "key-2", "key-3"]);
      expect(outbox.isBroken()).toBe(false);
      // The part keeps its cost under a plain word.
      expect(kept.map((saved) => saved.body)).toEqual([
        byAnn(body),
        byAnn({ ...body, parts: [part("Part")] }),
        byAnn(left("Customer canceled")),
      ]);
    },
  );

  const refusedAs = (code: string, saved: ReturnType<typeof savedAs>) => ({
    ...saved,
    notSent: { code, message: code },
  });
  const tabbed = { ...body, parts: [part("Dead\tbolt")] };

  it.each(lists)(
    "Given a close refused as validation_failed for a tab, when the updated app reads it, then it is sent once more with its same key (%s)",
    async (_, prefix) => {
      const storage = storageWith(prefix, [
        refusedAs("validation_failed", savedAs("key-1", 1, tabbed)),
      ]);
      const sent: SavedClose[] = [];
      const start = () => {
        const outbox = createActionQueue(storage, ANN);
        const rounds = createSendRounds(outbox, async (saved) => {
          sent.push(saved);
          return fail("validation_failed", 400);
        });
        return { outbox, rounds };
      };

      await start().rounds.run();
      const restarted = start();
      await restarted.rounds.run();

      expect(sent.map((saved) => [saved.key, saved.body])).toEqual([
        ["key-1", byAnn({ ...body, parts: [part("Dead bolt")] })],
      ]);
      expect((await restarted.outbox.list())[0]?.notSent?.code).toBe("validation_failed");
    },
  );

  it.each([
    ["cleaning changes nothing", [refusedAs("validation_failed", savedAs("key-1", 1, body))]],
    ["the reason is another", [refusedAs("illegal_status_change", savedAs("key-1", 1, tabbed))]],
    [
      "the job has a newer close saved",
      [refusedAs("validation_failed", savedAs("key-1", 1, tabbed)), savedAs("key-2", 2, body, JOB)],
    ],
  ])(
    "Given a refused close, when the updated app reads it and %s, then it stays not sent",
    async (_, saved) => {
      const outbox = createActionQueue(storageWith(QUEUE_KEY_PREFIX, saved), ANN);

      const refused = (await outbox.list()).find((one) => one.key === "key-1");

      expect(refused?.key).toBe("key-1");
      expect(refused?.notSent).toEqual(saved[0]?.notSent);
    },
  );

  // Spec: agent-os/specs/2026-12-24-0040-phone-close-own-id (B572)
  it.each(lists)(
    "Given closes saved by an older build with no `techId`, done and customer canceled, when the phone reads them, then each is sent with the list owner's id and its same key (%s)",
    async (_, prefix) => {
      const storage = storageWith(prefix, [
        savedAs("key-1", 1, body),
        savedAs("key-2", 2, left("No show")),
      ]);
      const sent: SavedClose[] = [];

      await createSendRounds(createActionQueue(storage, ANN), async (saved) => {
        sent.push(saved);
        return closed;
      }).run();

      expect(sent.map((saved) => [saved.key, saved.body])).toEqual([
        ["key-1", byAnn(body)],
        ["key-2", byAnn(left("No show"))],
      ]);
      for (const saved of sent) expect(closeJob.body.safeParse(saved.body).success).toBe(true);
    },
  );

  it.each(lists)(
    "Given a saved close that has a `techId`, when the phone reads it, then that id stays (%s)",
    async (_, prefix) => {
      const storage = storageWith(prefix, [
        savedAs("key-1", 1, { ...body, techId: OLIVE }),
        savedAs("key-2", 2, body),
      ]);

      const kept = await createActionQueue(storage, ANN).list();

      expect(kept.map((saved) => saved.body)).toEqual([{ ...body, techId: OLIVE }, byAnn(body)]);
    },
  );

  it.each(lists)(
    "Given a close refused as `validation_failed` whose text needs no cleaning and with no `techId`, when the updated app reads it, then it stays not sent; when a round runs, then it is not sent again (%s)",
    async (_, prefix) => {
      const storage = storageWith(prefix, [
        refusedAs("validation_failed", savedAs("key-1", 1, body)),
      ]);
      const outbox = createActionQueue(storage, ANN);
      const sent: string[] = [];

      const kept = await outbox.list();
      await createSendRounds(outbox, async (saved) => {
        sent.push(saved.key);
        return closed;
      }).run();

      // The id is on it, and that did not count as a cleaned text.
      expect(kept.map((saved) => [saved.body, saved.notSent?.code])).toEqual([
        [byAnn(body), "validation_failed"],
      ]);
      expect(sent).toEqual([]);
      expect(await outbox.list()).toHaveLength(1);
    },
  );
});

// Spec: agent-os/specs/2026-12-24-0040-phone-close-own-id (B572)
describe("a saved close with the caller's own id", () => {
  const twoCloses = async () => {
    const storage = memoryStorage();
    const outbox = createActionQueue(storage, OLIVE);
    await outbox.save({ ...entry("key-1", JOB, 1), body: { ...body, techId: OLIVE } });
    await outbox.save({ ...entry("key-2", JOB_2, 2), body: { ...body, techId: OLIVE } });
    return outbox;
  };
  /** The API as Olive's rounds see it: her first job is Mike's now. */
  const roundsOf = (outbox: ActionQueue, code: string) => {
    const sent: string[] = [];
    const jobsLeft: string[] = [];
    const unused = async () => {
      throw new Error("no moves saved here");
    };
    const rounds = createActionRounds(outbox, {
      move: unused,
      readJob: unused,
      close: async (saved) => {
        sent.push(saved.key);
        return saved.key === "key-1" ? fail(code) : closed;
      },
      jobLeft: async (_, jobId) => {
        jobsLeft.push(jobId);
      },
    });
    return { rounds, sent, jobsLeft };
  };

  it("Given a close with the caller's id and no network, when it is saved and sent later, then the body, with its `techId`, and the key are the same", async () => {
    const storage = memoryStorage();
    const form = { ...pickMethod(emptyCloseForm(), "cash"), amountText: "185" };
    const typed = closeBody(BUSINESS, { kind: "done", form }, false, OLIVE);
    if (!typed) throw new Error("no body");
    const sentNow = { key: "key-1", businessId: BUSINESS, jobId: JOB, body: typed };
    const sent: SavedClose[] = [];

    await closeOrSave(offline, sentNow, createActionQueue(storage, OLIVE));
    await createSendRounds(createActionQueue(storage, OLIVE), async (saved) => {
      sent.push(saved);
      return closed;
    }).run();

    expect(typed).toEqual({ ...body, techId: OLIVE });
    expect(sent.map((saved) => [saved.key, saved.body])).toEqual([["key-1", typed]]);
  });

  it("Given a saved close, when the API answers 409 `job_tech_changed`, then it stays in the list as not sent, later rounds do not send it, and the next saved close is sent", async () => {
    const outbox = await twoCloses();
    const { rounds, sent } = roundsOf(outbox, "job_tech_changed");

    const first = await rounds.run();
    await rounds.run();

    expect(sent).toEqual(["key-1", "key-2"]);
    expect(first.closed.map((saved) => saved.key)).toEqual(["key-2"]);
    expect((await outbox.list()).map((saved) => [saved.key, saved.notSent?.code])).toEqual([
      ["key-1", "job_tech_changed"],
    ]);
  });

  it('Given that refused close, when Today shows its reason, then it says "This job is no longer yours."', async () => {
    const outbox = await twoCloses();
    await roundsOf(outbox, "job_tech_changed").rounds.run();

    const [refused] = queueSummary(await outbox.list()).notSent;

    expect(refused?.notSent && errorMessage(refused.notSent)).toBe("This job is no longer yours.");
  });

  it("Given that refused close, when the job screen asks, then no close waits for the job", async () => {
    const outbox = await twoCloses();
    await roundsOf(outbox, "job_tech_changed").rounds.run();

    const items = await outbox.list();

    expect(items).toHaveLength(1);
    expect(waitingFor(items, JOB)).toBeUndefined();
    expect(jobCloseState({ ready: true, items }, JOB)).toEqual({
      hideClose: false,
      showSaved: false,
    });
  });

  it("Given a saved close that had landed without its answer, when it is sent again and the API answers 409 `idempotency_key_reused`, then it leaves the list, counts as closed in the round and the job leaves the saved copy", async () => {
    const outbox = await twoCloses();
    const { rounds, jobsLeft } = roundsOf(outbox, "idempotency_key_reused");

    const round = await rounds.run();

    expect(await outbox.list()).toEqual([]);
    expect(round.closed.map((saved) => saved.key)).toEqual(["key-1", "key-2"]);
    expect(jobsLeft).toEqual([JOB, JOB_2]);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B578)
describe("two closes of one job", () => {
  const OLDER_CENTS = 10_000;
  const older = { ...entry("older", JOB, 1), body: { ...body, amountCents: OLDER_CENTS } };
  const newer = entry("newer", JOB, 3);
  const moveBetween = {
    ...entry("move", JOB, 2),
    kind: "move" as const,
    body: { businessId: BUSINESS, status: "arrived" as const },
  };
  /** The list as the phone wrote it: the older close was broken, so it is behind the good ones. */
  const savedPair = (...between: object[]) => {
    const storage = memoryStorage();
    const rows = [...between, newer, older].map((row) => ({ ...row, notSent: null }));
    storage.values.set(`${QUEUE_KEY_PREFIX}.${ANN}`, JSON.stringify(rows));
    return createActionQueue(storage, ANN);
  };
  /** Rounds that record each key sent; `answers` says what the API answers a close. */
  const roundsOver = (outbox: ActionQueue, answers: Record<string, Sent> = {}) => {
    const sent: string[] = [];
    const rounds = createActionRounds(outbox, {
      move: async (saved) => {
        sent.push(saved.key);
        return { ok: true, value: {} } as never;
      },
      readJob: async () => {
        throw new Error("no move is refused here");
      },
      close: async (saved) => {
        sent.push(saved.key);
        return answers[saved.key] ?? closed;
      },
    });
    return { rounds, sent };
  };

  it("Given a broken close that can be read again and a newer waiting close of the same job, when a round runs, then the newer one is sent first", async () => {
    const { rounds, sent } = roundsOver(savedPair());

    await rounds.run();

    expect(sent[0]).toBe("newer");
  });

  it("Given that pair, when the newer one lands and the API refuses the older with `illegal_status_change`, then the older stays as not sent with its amount", async () => {
    const outbox = savedPair();
    const { rounds, sent } = roundsOver(outbox, { older: fail("illegal_status_change") });

    await rounds.run();
    await rounds.run();

    expect(sent).toEqual(["newer", "older"]);
    const { notSent } = queueSummary(await outbox.list());
    expect(notSent.map((saved) => [saved.key, saved.notSent?.code])).toEqual([
      ["older", "illegal_status_change"],
    ]);
    expect(notSent[0]?.kind === "close" && savedMoney(notSent[0].body)?.amountCents).toBe(
      OLDER_CENTS,
    );
  });

  it.each([
    ["waits (`internal_error`)", fail("internal_error", 500), ["newer", "newer"]],
    ["is refused", fail("parts_above_amount_not_confirmed"), ["newer"]],
  ])(
    "Given that pair, when the newer one %s, then the older one is not sent",
    async (_, answer, sends) => {
      const outbox = savedPair();
      const { rounds, sent } = roundsOver(outbox, { newer: answer });

      await rounds.run();
      await rounds.run();

      expect(sent).toEqual(sends);
      const kept = await outbox.list();
      expect(kept.find((saved) => saved.key === "older")?.notSent).toBeNull();
      expect(kept).toHaveLength(2);
    },
  );

  it("Given that pair, when the job screen asks which close waits, then it is the newer one", async () => {
    const items = await savedPair().list();

    expect(waitingFor(items, JOB)?.key).toBe("newer");
  });

  it("Given that pair and a move of the job saved between them, when a round runs, then the move goes first, then the newer close", async () => {
    const { rounds, sent } = roundsOver(savedPair(moveBetween));

    await rounds.run();

    expect(sent.slice(0, 2)).toEqual(["move", "newer"]);
  });

  it("Given closes of two jobs, when a round runs, then they go oldest first, as today", async () => {
    const outbox = createActionQueue(memoryStorage(), ANN);
    await outbox.save(entry("key-2", JOB_2, 2));
    await outbox.save(entry("key-1", JOB, 1));
    const { rounds, sent } = roundsOver(outbox);

    await rounds.run();

    expect(sent).toEqual(["key-1", "key-2"]);
  });
});
