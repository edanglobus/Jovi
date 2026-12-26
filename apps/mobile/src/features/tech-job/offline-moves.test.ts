// Spec: agent-os/specs/2026-12-15-0715-offline-moves (F15: a status move with no network is kept
// with its key and sent later, in order, in one list with the B28 closes) and
// agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577: with the list owner's id)
import type { ApiResult, Job, JobClose, JobStatus, MovableStatus } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import type { CloseBody } from "./close-form";
import {
  type CloseStorage,
  createActionQueue,
  createActionRounds,
  moveOrSave,
  OUTBOX_KEY_PREFIX,
  pendingMove,
  QUEUE_KEY_PREFIX,
  queueSummary,
  type SavedAction,
} from "./close-outbox";
import { jobButtons } from "./work";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_2 = "0193b6a0-7c00-7000-8000-0000000000c2";

const onTheWay = { businessId: BUSINESS, status: "on_the_way" as MovableStatus };
const onTheWayAt = { ...onTheWay, location: { lat: 40.7, lng: -74, accuracyMeters: 12 } };
const arrived = { businessId: BUSINESS, status: "arrived" as MovableStatus };
const closeBody: CloseBody = {
  businessId: BUSINESS,
  result: "done",
  amountCents: 18500,
  parts: [],
  paymentMethod: "cash",
  paidTo: "tech",
  confirmPartsAboveAmount: false,
};

const job: Job = {
  id: JOB,
  businessId: BUSINESS,
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "on_the_way",
  techId: ANN,
  address: "1 Main St",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: {},
  createdAt: "2026-12-14T03:00:00.000Z",
  number: 1001,
  stuck: false,
  durationMinutes: 60,
};
const close: JobClose = {
  result: "done",
  closedAt: "2026-12-15T16:00:00.000Z",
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

type Moved = ApiResult<{ job: Job }>;
type Closed = ApiResult<{ close: JobClose }>;
const moved: Moved = { ok: true, value: { job } };
const closed: Closed = { ok: true, value: { close } };
const fail = (code: string, status = 409) => ({
  ok: false as const,
  status,
  error: { code, message: code },
});
const offline = fail("service_unavailable", 503);
const jobAt = (status: JobStatus): Moved => ({ ok: true, value: { job: { ...job, status } } });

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

const move = (key: string, body = onTheWay, jobId = JOB, savedAt = 1) => ({
  kind: "move" as const,
  key,
  businessId: BUSINESS,
  jobId,
  body,
  savedAt,
});
/** As the phone keeps and sends it: the list is Ann's, so it adds her id (B577). */
const byAnn = <T extends { body: object }>(entry: T) => ({
  ...entry,
  body: { ...entry.body, techId: ANN },
});
const closeEntry = (key: string, jobId = JOB, savedAt = 1) => ({
  kind: "close" as const,
  key,
  businessId: BUSINESS,
  jobId,
  body: closeBody,
  savedAt,
});

/** A sender that records each send as `kind:key` and answers from the given rules. */
function recorder(answers: {
  move?: (s: SavedAction) => Moved;
  close?: (s: SavedAction) => Closed;
  /** The job as read again after a 409; by default it is still accepted. */
  readJob?: () => Moved;
}) {
  const sent: SavedAction[] = [];
  const reads: string[] = [];
  const senders = {
    readJob: async (saved: SavedAction) => {
      reads.push(saved.key);
      return answers.readJob?.() ?? jobAt("accepted");
    },
    move: async (saved: SavedAction) => {
      sent.push(saved);
      return answers.move?.(saved) ?? moved;
    },
    close: async (saved: SavedAction) => {
      sent.push(saved);
      return answers.close?.(saved) ?? closed;
    },
  };
  return { sent, reads, senders, order: () => sent.map((s) => `${s.kind}:${s.key}`) };
}

describe("queued moves", () => {
  it('Given a status move sent with no network, when the answer comes back, then the move body and a key made on the phone are saved and the job screen shows "Status update pending" with the status', async () => {
    const storage = memoryStorage();
    const queue = createActionQueue(storage, ANN, () => 5);

    const answer = await moveOrSave(
      offline,
      { key: "move-1", businessId: BUSINESS, jobId: JOB, body: onTheWayAt },
      queue,
    );

    expect(answer).toEqual({ kind: "saved" });
    const again = await createActionQueue(storage, ANN).list();
    expect(again).toEqual([{ ...byAnn(move("move-1", onTheWayAt, JOB, 5)), notSent: null }]);
    const pending = pendingMove(again, JOB);
    expect(pending?.status).toBe("on_the_way");
    expect(pending?.title).toBe("Status update pending");
    expect(pending?.body).toContain("On the way");
    expect(pendingMove(again, JOB_2)).toBeNull();
  });

  it("Given a status move that reached the API, when the answer comes back, then nothing is saved and the answer is shown", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    const sent = { key: "move-1", businessId: BUSINESS, jobId: JOB, body: onTheWay };

    const ok = await moveOrSave(moved, sent, queue);
    const refused = await moveOrSave(fail("illegal_status_change"), sent, queue);

    expect(ok).toEqual({ kind: "moved" });
    expect(refused).toEqual({ kind: "reload" });
    expect(await queue.list()).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-26-1000-late-answers-after-log-out
  it("Given a move whose answer was dropped, then it is saved in its person's list with the same key and body", async () => {
    const queue = createActionQueue(memoryStorage(), ANN, () => 5);
    const dropped = {
      ok: false as const,
      error: { code: "session_ended", message: "The session ended" },
    };

    const answer = await moveOrSave(
      dropped,
      { key: "move-1", businessId: BUSINESS, jobId: JOB, body: onTheWay },
      queue,
    );

    expect(answer).toEqual({ kind: "saved" });
    expect(await queue.list()).toEqual([
      { ...byAnn(move("move-1", onTheWay, JOB, 5)), notSent: null },
    ]);
  });

  it("Given a move the phone can't save, when it had no network, then the screen says offline and shows nothing pending", async () => {
    const storage = memoryStorage();
    storage.setItem = async () => {
      throw new Error("keychain locked");
    };
    const queue = createActionQueue(storage, ANN);

    const answer = await moveOrSave(
      offline,
      { key: "move-1", businessId: BUSINESS, jobId: JOB, body: onTheWay },
      queue,
    );

    expect(answer).toEqual({ kind: "offline" });
    expect(pendingMove(queue.snapshot(), JOB)).toBeNull();
  });

  it("Given a saved On the way, when the job screen shows, then its next step comes from the saved status", async () => {
    const items: SavedAction[] = [{ ...move("move-1"), notSent: null }];

    const pending = pendingMove(items, JOB);
    const buttons = jobButtons(pending?.status ?? "accepted", true);

    expect(buttons.step).toEqual({ label: "techJob.arrived", to: "arrived" });
  });

  it("Given a saved move, when a send round runs with the network back, then it is sent with the same body and key, removed once moved, and its job is read again", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    await queue.save(move("move-1", onTheWayAt));
    const { sent, senders } = recorder({});

    const round = await createActionRounds(queue, senders).run();

    expect(sent.map((s) => [s.kind, s.key, s.body])).toEqual([
      ["move", "move-1", { ...onTheWayAt, techId: ANN }],
    ]);
    expect(round.moved.map((s) => s.jobId)).toEqual([JOB]);
    expect(await queue.list()).toEqual([]);
  });

  it("Given a saved move, when send rounds run several times (no network, app reopened, two rounds at once), then every send uses the same key and the entry leaves only once", async () => {
    const storage = memoryStorage();
    await createActionQueue(storage, ANN).save(move("move-1"));
    // The app was closed and opened again: a new queue over the same storage.
    const queue = createActionQueue(storage, ANN);
    const keys: string[] = [];
    let running = 0;
    let most = 0;
    const answers: Moved[] = [offline, offline, moved, moved];
    const rounds = createActionRounds(queue, {
      move: async (saved) => {
        running += 1;
        most = Math.max(most, running);
        keys.push(saved.key);
        await new Promise((resolve) => setTimeout(resolve, 1));
        running -= 1;
        return answers.shift() ?? moved;
      },
      close: async () => closed,
      readJob: async () => moved,
    });

    await rounds.run();
    await rounds.run();
    const [a, b] = await Promise.all([rounds.run(), rounds.run()]);
    await rounds.run();

    expect(keys).toEqual(["move-1", "move-1", "move-1"]);
    expect(most).toBe(1);
    expect(a).toBe(b);
    expect(a.moved.map((s) => s.key)).toEqual(["move-1"]);
    expect(await createActionQueue(storage, ANN).list()).toEqual([]);
  });

  it("Given a saved On the way, when the tech marks Arrived offline, then both are saved and sent in that order", async () => {
    const storage = memoryStorage();
    let clock = 1;
    const queue = createActionQueue(storage, ANN, () => clock++);
    await moveOrSave(
      offline,
      { key: "move-1", businessId: BUSINESS, jobId: JOB, body: onTheWay },
      queue,
    );
    await moveOrSave(
      offline,
      { key: "move-2", businessId: BUSINESS, jobId: JOB, body: arrived },
      queue,
    );
    const { senders, sent } = recorder({});

    const savedBefore = await queue.list();
    await createActionRounds(queue, senders).run();

    expect(savedBefore.map((s) => s.key)).toEqual(["move-1", "move-2"]);
    expect(pendingMove(savedBefore, JOB)?.status).toBe("arrived");
    expect(sent.map((s) => (s.body as { status: string }).status)).toEqual([
      "on_the_way",
      "arrived",
    ]);
    expect(await queue.list()).toEqual([]);
  });

  it("Given a saved move and a saved close for the same job, when a round runs, then the move is sent before the close", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    await queue.save(move("move-1", arrived, JOB, 1));
    await queue.save(closeEntry("close-1", JOB, 2));
    const { senders, order } = recorder({});

    const round = await createActionRounds(queue, senders).run();

    expect(order()).toEqual(["move:move-1", "close:close-1"]);
    expect(round.closed.map((s) => s.key)).toEqual(["close-1"]);
    expect(await queue.list()).toEqual([]);
  });

  it.each([
    ["still waits (500)", fail("internal_error", 500)],
    ["still waits (429)", fail("rate_limited", 429)],
    ["was not sent (409)", fail("illegal_status_change")],
    ["was not sent (404)", fail("not_found", 404)],
  ])(
    "Given a saved move and a saved close for the same job, when the move %s, then the close is not sent, and another job's close still is",
    async (_, answer) => {
      const queue = createActionQueue(memoryStorage(), ANN);
      await queue.save(move("move-1", arrived, JOB, 1));
      await queue.save(closeEntry("close-1", JOB, 2));
      await queue.save(closeEntry("close-2", JOB_2, 3));
      const { senders, order } = recorder({ move: () => answer });

      await createActionRounds(queue, senders).run();
      await createActionRounds(queue, senders).run();

      expect(order().filter((s) => s === "close:close-1")).toEqual([]);
      expect(order()).toContain("close:close-2");
      expect((await queue.list()).map((s) => s.key)).toEqual(["move-1", "close-1"]);
    },
  );

  it.each([
    [
      "409 illegal_status_change and the job read again is not at or past the saved status",
      fail("illegal_status_change"),
    ],
    ["404", fail("not_found", 404)],
  ])(
    'Given a saved move, when the API answers %s, then it stays as "not sent" with that reason, is not sent again, and leaves only when the tech dismisses it',
    async (_, answer) => {
      const queue = createActionQueue(memoryStorage(), ANN);
      await queue.save(move("move-1"));
      const { senders, sent } = recorder({ move: () => answer });
      const rounds = createActionRounds(queue, senders);

      await rounds.run();
      await rounds.run();

      expect(sent).toHaveLength(1);
      const [saved] = await queue.list();
      expect(saved?.notSent).toEqual(answer.error);
      expect(pendingMove(await queue.list(), JOB)).toBeNull();
      expect(queueSummary(await queue.list()).notSent.map((s) => s.key)).toEqual(["move-1"]);
      await queue.remove("move-1");
      expect(await queue.list()).toEqual([]);
    },
  );

  it.each([
    ["On the way, job now on the way", onTheWay, "on_the_way" as JobStatus],
    ["On the way, job now arrived", onTheWay, "arrived" as JobStatus],
    ["Arrived, job now arrived", arrived, "arrived" as JobStatus],
  ])(
    "Given a saved move that landed but lost its answer (%s), when it is sent again and the API answers 409 illegal_status_change, then the job is read again, the move counts as sent and the job's saved close is sent",
    async (_, body, status) => {
      const queue = createActionQueue(memoryStorage(), ANN);
      await queue.save(move("move-1", body, JOB, 1));
      await queue.save(closeEntry("close-1", JOB, 2));
      const { senders, order, reads } = recorder({
        move: () => fail("illegal_status_change"),
        readJob: () => jobAt(status),
      });

      const round = await createActionRounds(queue, senders).run();

      expect(reads).toEqual(["move-1"]);
      expect(round.moved.map((s) => s.key)).toEqual(["move-1"]);
      expect(order()).toEqual(["move:move-1", "close:close-1"]);
      expect(await queue.list()).toEqual([]);
    },
  );

  it.each([
    ["not yet at the saved status", jobAt("on_the_way")],
    ["canceled", jobAt("canceled")],
    ["gone (404)", fail("not_found", 404)],
  ])(
    'Given a saved Arrived refused with 409, when the job read again is %s, then the move stays "not sent" with the 409 reason and the close is held',
    async (_, read) => {
      const queue = createActionQueue(memoryStorage(), ANN);
      await queue.save(move("move-1", arrived, JOB, 1));
      await queue.save(closeEntry("close-1", JOB, 2));
      const refused = fail("illegal_status_change");
      const { senders, order } = recorder({ move: () => refused, readJob: () => read });

      await createActionRounds(queue, senders).run();

      expect(order()).toEqual(["move:move-1"]);
      const [saved] = await queue.list();
      expect(saved?.notSent).toEqual(refused.error);
    },
  );

  it.each([
    ["finds no network", offline],
    ["fails on the server", fail("internal_error", 500)],
  ])(
    "Given a saved move refused with 409, when reading the job again %s, then the move stays waiting for the next round",
    async (_, read) => {
      const queue = createActionQueue(memoryStorage(), ANN);
      await queue.save(move("move-1", arrived));
      const { senders } = recorder({
        move: () => fail("illegal_status_change"),
        readJob: () => read,
      });

      await createActionRounds(queue, senders).run();

      expect(await queue.list()).toEqual([{ ...byAnn(move("move-1", arrived)), notSent: null }]);
    },
  );

  // Spec: agent-os/specs/2026-12-24-0040-phone-close-own-id (B572)
  it("Given a saved move, when the API answers `idempotency_key_reused`, then it is not counted as sent", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    await queue.save(move("move-1"));
    const { senders } = recorder({ move: () => fail("idempotency_key_reused") });

    const round = await createActionRounds(queue, senders).run();

    expect(round).toEqual({ moved: [], closed: [] });
    expect((await queue.list()).map((s) => [s.key, s.notSent?.code])).toEqual([
      ["move-1", "idempotency_key_reused"],
    ]);
  });

  it.each([
    ["401 `not_signed_in`", fail("not_signed_in", 401)],
    ["401 `token_invalid`", fail("token_invalid", 401)],
    ["429", fail("rate_limited", 429)],
    ["500", fail("internal_error", 500)],
    ["503", offline],
  ])(
    "Given a saved move, when the API answers %s, then it stays waiting for the next round",
    async (_, answer) => {
      const queue = createActionQueue(memoryStorage(), ANN);
      await queue.save(move("move-1"));
      const { senders } = recorder({ move: () => answer });

      await createActionRounds(queue, senders).run();

      expect(await queue.list()).toEqual([{ ...byAnn(move("move-1")), notSent: null }]);
      expect(pendingMove(await queue.list(), JOB)?.status).toBe("on_the_way");
    },
  );

  it("Given closes saved by B28 on the phone, when the app updates, then they are in the one list and are still sent", async () => {
    const storage = memoryStorage();
    // The B28 shape: no kind, under the old close list key.
    const { kind: _, ...oldClose } = closeEntry("close-1");
    storage.values.set(
      `${OUTBOX_KEY_PREFIX}.${ANN}`,
      JSON.stringify([{ ...oldClose, notSent: null }]),
    );
    const queue = createActionQueue(storage, ANN);

    const listed = await queue.list();
    const { senders, order } = recorder({});
    const round = await createActionRounds(queue, senders).run();

    // The list is Ann's, so the read adds her id (B572).
    const withId = { ...closeBody, techId: ANN };
    expect(listed).toEqual([{ ...closeEntry("close-1"), body: withId, notSent: null }]);
    expect(order()).toEqual(["close:close-1"]);
    expect(round.closed.map((s) => s.key)).toEqual(["close-1"]);
    expect(await createActionQueue(storage, ANN).list()).toEqual([]);
  });

  it("Given a person's saved moves, when another person uses the phone, then they see and send none of them", async () => {
    const storage = memoryStorage();
    await createActionQueue(storage, ANN).save(move("move-1"));
    const olive = createActionQueue(storage, OLIVE);
    const { senders, sent } = recorder({});

    const seen = await olive.list();
    await createActionRounds(olive, senders).run();

    expect(seen).toEqual([]);
    expect(sent).toEqual([]);
    expect([...storage.values.keys()]).toEqual([`${QUEUE_KEY_PREFIX}.${ANN}`]);
  });

  it.each([
    ["not JSON", "{oops"],
    ["the wrong shape", JSON.stringify([{ key: 1 }])],
    [
      "a bad move body",
      JSON.stringify([{ ...move("move-1"), body: { status: "x" }, notSent: null }]),
    ],
    ["an unknown kind", JSON.stringify([{ ...move("move-1"), kind: "photo", notSent: null }])],
  ])(
    "Given broken or missing saved data (%s), when the list loads, then it is empty and nothing crashes",
    async (_, saved) => {
      const storage = memoryStorage();
      storage.values.set(`${QUEUE_KEY_PREFIX}.${ANN}`, saved);

      const listed = await createActionQueue(storage, ANN).list();

      expect(listed).toEqual([]);
    },
  );

  it("Given broken or missing saved data (nothing saved), when the list loads, then it is empty and nothing crashes", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);

    const listed = await queue.list();

    expect(listed).toEqual([]);
  });
});

describe("waiting count", () => {
  it("Given 2 moves or closes waiting, when the bar shows, then it counts 2 waiting", () => {
    const error = { code: "not_found", message: "gone" };
    const items: SavedAction[] = [
      { ...move("move-1"), notSent: null },
      { ...closeEntry("close-1", JOB_2), notSent: null },
      { ...move("move-2", onTheWay, JOB_2), notSent: error },
    ];

    const summary = queueSummary(items);

    expect(summary.waiting).toBe(2);
    expect(summary.notSent.map((s) => s.key)).toEqual(["move-2"]);
  });
});

describe("permissions", () => {
  it("Given a tech's saved moves, when a different user signs in on the phone mid round, then no further move is sent", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    await queue.save(move("move-1", onTheWay, JOB, 1));
    await queue.save(move("move-2", onTheWay, JOB_2, 2));
    let owner = true;
    const { senders, order } = recorder({
      move: () => {
        owner = false;
        return moved;
      },
    });

    await createActionRounds(queue, senders, () => owner).run();

    expect(order()).toEqual(["move:move-1"]);
    expect((await queue.list()).map((s) => s.key)).toEqual(["move-2"]);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577)
describe("a saved move is only for the list owner's own job", () => {
  /** The list as an older build left it on the phone. */
  const savedByOldBuild = (...rows: unknown[]) => {
    const storage = memoryStorage();
    storage.values.set(`${QUEUE_KEY_PREFIX}.${OLIVE}`, JSON.stringify(rows));
    return createActionQueue(storage, OLIVE);
  };

  it("Given a move and a close saved with no network, when they are sent later, then each body has the list owner's id as `techId`", async () => {
    const queue = createActionQueue(memoryStorage(), OLIVE);
    await moveOrSave(
      offline,
      { key: "move-1", businessId: BUSINESS, jobId: JOB, body: onTheWayAt },
      queue,
    );
    await queue.save(closeEntry("close-1", JOB_2, 2));
    const { senders, sent } = recorder({});

    await createActionRounds(queue, senders).run();

    expect(sent.map((saved) => saved.body)).toEqual(
      expect.arrayContaining([
        { ...onTheWayAt, techId: OLIVE },
        { ...closeBody, techId: OLIVE },
      ]),
    );
    expect(sent).toHaveLength(2);
  });

  it("Given a move saved by an older build with no `techId`, when the phone reads it, then it is sent with the list owner's id", async () => {
    const queue = savedByOldBuild({ ...move("move-1", onTheWayAt), notSent: null });
    const { senders, sent } = recorder({});

    await createActionRounds(queue, senders).run();

    expect(sent.map((saved) => [saved.key, saved.body])).toEqual([
      ["move-1", { ...onTheWayAt, techId: OLIVE }],
    ]);
  });

  it("Given a saved move that has a `techId`, when the phone reads it, then that id stays", async () => {
    const queue = savedByOldBuild({
      ...move("move-1"),
      body: { ...onTheWay, techId: ANN },
      notSent: null,
    });

    const [saved] = await queue.list();

    expect(saved?.body).toEqual({ ...onTheWay, techId: ANN });
  });

  it("Given a refused move with no `techId`, when a round runs, then it is not sent again", async () => {
    const queue = savedByOldBuild({
      ...move("move-1"),
      notSent: { code: "not_found", message: "gone" },
    });
    const { senders, sent } = recorder({});

    await createActionRounds(queue, senders).run();

    expect(sent).toEqual([]);
    expect((await queue.list()).map((saved) => [saved.key, saved.notSent?.code])).toEqual([
      ["move-1", "not_found"],
    ]);
  });

  it("Given a direct move, when the API answers 409 `job_tech_changed`, then the job is read again and nothing is saved", async () => {
    const queue = createActionQueue(memoryStorage(), OLIVE);
    const sent = { key: "move-1", businessId: BUSINESS, jobId: JOB, body: onTheWay };

    const answer = await moveOrSave(fail("job_tech_changed"), sent, queue);

    expect(answer).toEqual({ kind: "reload" });
    expect(await queue.list()).toEqual([]);
  });

  it("Given a saved move, when the API answers 409 `job_tech_changed`, then it stays as not sent, later rounds do not send it, and the next job's action is sent", async () => {
    const queue = createActionQueue(memoryStorage(), OLIVE);
    await queue.save(move("move-1", onTheWay, JOB, 1));
    await queue.save(closeEntry("close-2", JOB_2, 2));
    const { senders, order, reads } = recorder({ move: () => fail("job_tech_changed") });
    const rounds = createActionRounds(queue, senders);

    await rounds.run();
    await rounds.run();

    expect(order()).toEqual(["move:move-1", "close:close-2"]);
    expect(reads).toEqual([]);
    expect((await queue.list()).map((saved) => [saved.key, saved.notSent?.code])).toEqual([
      ["move-1", "job_tech_changed"],
    ]);
  });
});
