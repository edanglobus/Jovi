// Spec: agent-os/specs/2026-12-24-0040-phone-close-own-id (B573: the saved list is read entry by
// entry, so one the phone can't read never drops the others; it is kept aside as it was read).
// Assumed in close-outbox.ts: `brokenCount()` and `dropBroken()` on the queue, and `MAX_BROKEN`.
import { type ApiResult, closeJob, type Job, type JobClose } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../../i18n";
import type { PhotoDevice } from "../photos";
import {
  type ActionQueue,
  type CloseStorage,
  createActionQueue,
  createActionRounds,
  dropUnsent,
  jobCloseState,
  MAX_BROKEN,
  OUTBOX_KEY_PREFIX,
  QUEUE_KEY_PREFIX,
  queueSummary,
  readUnsent,
  tidyPhotos,
} from "./close-outbox";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_2 = "0193b6a0-7c00-7000-8000-0000000000c2";
const PHOTO = "0193b6a0-7c00-7000-8000-0000000000d1";
const EMAIL = "dana@example.com";

const LIST = `${QUEUE_KEY_PREFIX}.${ANN}`;
const OLD_LIST = `${OUTBOX_KEY_PREFIX}.${ANN}`;
const lists = [
  ["today's list", LIST],
  ["the B28 list", OLD_LIST],
] as const;

const body = {
  businessId: BUSINESS,
  result: "done" as const,
  amountCents: 45000,
  parts: [],
  paymentMethod: "cash" as const,
  paidTo: "tech" as const,
  confirmPartsAboveAmount: false,
  techId: ANN,
};
const close = (key: string, savedAt: number, jobId = JOB) => ({
  kind: "close" as const,
  key,
  businessId: BUSINESS,
  jobId,
  body,
  savedAt,
  notSent: null,
});
const move = (key: string, savedAt: number, jobId = JOB) => ({
  ...close(key, savedAt, jobId),
  kind: "move" as const,
  body: { businessId: BUSINESS, status: "on_the_way" as const },
});
/** No amount, and a text the reader would clean: kept aside, it must stay as it is. */
const brokenClose = (key: string, savedAt: number, jobId = JOB) => ({
  ...close(key, savedAt, jobId),
  body: {
    businessId: BUSINESS,
    result: "done",
    parts: [{ name: "Dead\tbolt" }],
    customerEmail: EMAIL,
  },
});
const brokenMove = { ...move("move-x", 1), body: { businessId: BUSINESS, status: "flying" } };
const brokenPhoto = {
  ...close(PHOTO, 1),
  kind: "photo",
  body: { businessId: BUSINESS, jobId: JOB, attachmentId: PHOTO, kind: "photo" },
};

function memoryStorage(saved: Record<string, unknown> = {}) {
  const values = new Map(
    Object.entries(saved).map(([key, value]) => [
      key,
      typeof value === "string" ? value : JSON.stringify(value),
    ]),
  );
  const storage: CloseStorage = {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
  /** What is on the phone under a key, parsed. */
  const onPhone = (key: string = LIST) => JSON.parse(values.get(key) ?? "[]") as unknown[];
  return { storage, values, onPhone };
}

const refuseWrites = (storage: CloseStorage) => {
  const locked = async () => {
    throw new Error("keychain locked");
  };
  storage.setItem = locked;
  storage.removeItem = locked;
};

/** Runs one round where the API takes everything; answers what was sent, as `kind:key`. */
async function sendAll(queue: ActionQueue): Promise<string[]> {
  const sent: string[] = [];
  const moved = { ok: true, value: {} } as ApiResult<{ job: Job }>;
  const closed = { ok: true, value: {} } as ApiResult<{ close: JobClose }>;
  await createActionRounds(queue, {
    readJob: async () => moved,
    move: async (saved) => {
      sent.push(`move:${saved.key}`);
      return moved;
    },
    close: async (saved) => {
      sent.push(`close:${saved.key}`);
      return closed;
    },
  }).run();
  return sent;
}

const keysOf = async (queue: ActionQueue) => (await queue.list()).map((saved) => saved.key);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("entry by entry", () => {
  it.each(lists)(
    "Given three saved closes, the middle one broken, when the phone reads the list, then the other two are kept in order and sent with their keys (%s)",
    async (_, listKey) => {
      const saved = [close("key-1", 1), brokenClose("key-2", 2), close("key-3", 3, JOB_2)];
      // B28 saved closes with no kind.
      const rows = listKey === LIST ? saved : saved.map(({ kind: _kind, ...rest }) => rest);
      const queue = createActionQueue(memoryStorage({ [listKey]: rows }).storage, ANN);

      const kept = await keysOf(queue);
      const sent = await sendAll(queue);

      expect(kept).toEqual(["key-1", "key-3"]);
      expect(sent).toEqual(["close:key-1", "close:key-3"]);
      expect(queue.brokenCount()).toBe(1);
    },
  );

  it.each([
    ["move", brokenMove],
    ["photo", brokenPhoto],
  ])(
    "Given a broken %s and a good close, when the phone reads the list, then the close is kept and sent",
    async (_, broken) => {
      const { storage } = memoryStorage({ [LIST]: [broken, close("key-1", 2)] });
      const queue = createActionQueue(storage, ANN);

      const kept = await keysOf(queue);
      const sent = await sendAll(queue);

      expect(kept).toEqual(["key-1"]);
      expect(sent).toEqual(["close:key-1"]);
    },
  );

  it.each([
    ["null", null],
    ["a text", "hello"],
    ["a number", 7],
    ["one with no body", { ...close("key-x", 1), body: null }],
    ["of an unknown kind", { ...close("key-x", 1), kind: "refund" }],
    [
      "one whose body names another business",
      { ...close("key-x", 1), body: { ...body, businessId: OTHER_BUSINESS } },
    ],
  ])(
    "Given an entry that is %s, when the phone reads the list, then it is kept aside and the good ones stay",
    async (_, broken) => {
      const { storage, onPhone } = memoryStorage({
        [LIST]: [close("key-1", 1), broken, close("key-2", 2, JOB_2)],
      });
      const queue = createActionQueue(storage, ANN);

      const kept = await keysOf(queue);
      await queue.remove("key-1");

      expect(kept).toEqual(["key-1", "key-2"]);
      expect(queue.brokenCount()).toBe(1);
      expect(onPhone()).toEqual([close("key-2", 2, JOB_2), broken]);
    },
  );

  it("Given a broken entry, when another action is saved, sent and removed, then the broken one is still on the phone exactly as it was read, also after the last good one left and after a restart", async () => {
    const broken = brokenClose("key-x", 1);
    const { storage, onPhone } = memoryStorage({ [LIST]: [broken] });
    const queue = createActionQueue(storage, ANN);

    await queue.save(close("key-1", 2, JOB_2));
    const afterSave = onPhone();
    const sent = await sendAll(queue);
    const afterSend = onPhone();
    const restarted = createActionQueue(storage, ANN);
    const kept = await keysOf(restarted);
    await restarted.save(close("key-2", 3, JOB_2));
    await restarted.remove("key-2");

    expect(afterSave).toEqual([close("key-1", 2, JOB_2), broken]);
    expect(sent).toEqual(["close:key-1"]);
    expect(afterSend).toEqual([broken]);
    expect(kept).toEqual([]);
    expect(restarted.brokenCount()).toBe(1);
    expect(onPhone()).toEqual([broken]);
  });

  it.each([
    ["cut short", '[{"kind":"close","key":"clo'],
    ["that is no list", '{"kind":"close","key":"key-x"}'],
  ])(
    "Given a saved text %s, when the phone reads it and a new close is saved, then the new close is kept and the old text is still on the phone as one broken entry",
    async (_, text) => {
      const { storage, onPhone } = memoryStorage({ [LIST]: text });

      await createActionQueue(storage, ANN).save(close("key-1", 1));
      const restarted = createActionQueue(storage, ANN);
      const kept = await keysOf(restarted);

      const [first, old, ...more] = onPhone();
      expect(kept).toEqual(["key-1"]);
      expect(first).toEqual(close("key-1", 1));
      // Kept as its text, or as the value it holds: either way nothing of it is lost.
      expect(typeof old === "string" ? old : JSON.stringify(old)).toBe(text);
      expect(more).toEqual([]);
      expect(restarted.brokenCount()).toBe(1);
    },
  );

  it("Given an entry kept aside that a later read can read, when the app starts again, then it is back in the list with its key", async () => {
    const venmo = { ...close("key-1", 1), body: { ...body, paymentMethod: "venmo" as const } };
    const { storage } = memoryStorage({ [LIST]: [venmo] });
    // This build knows no Venmo; the next one does.
    const parse = closeJob.body.safeParse.bind(closeJob.body);
    const oldBuild = vi.spyOn(closeJob.body, "safeParse").mockImplementation((value, params) => {
      const isVenmo = (value as { paymentMethod?: string }).paymentMethod === "venmo";
      return parse(isVenmo ? null : value, params);
    });
    const before = createActionQueue(storage, ANN);

    await before.save(close("key-2", 2, JOB_2));
    const keptBefore = await keysOf(before);
    const brokenBefore = before.brokenCount();
    oldBuild.mockRestore();
    const updated = createActionQueue(storage, ANN);
    const keptAfter = await updated.list();

    expect(keptBefore).toEqual(["key-2"]);
    expect(brokenBefore).toBe(1);
    expect(keptAfter).toEqual([venmo, close("key-2", 2, JOB_2)]);
    expect(updated.brokenCount()).toBe(0);
  });

  it.each([
    ["an entry", [brokenClose("key-x", 1), close("key-1", 2)], ["key-1"]],
    ["a text cut short", '[{"key":"clo', []],
  ])(
    "Given a B28 list with a broken entry (%s), when it moves into the one list, then the broken one moves too; when the app was killed before the old list went, then it is there only once",
    async (_, old, good) => {
      const { storage, values, onPhone } = memoryStorage({ [OLD_LIST]: old });
      const { removeItem } = storage;
      // Killed after the write, before the old list goes.
      storage.removeItem = async () => {
        throw new Error("killed");
      };
      await createActionQueue(storage, ANN)
        .list()
        .catch(() => undefined);
      const afterKill = onPhone();
      storage.removeItem = removeItem;

      const queue = createActionQueue(storage, ANN);
      const kept = await keysOf(queue);

      expect(afterKill).toHaveLength(good.length + 1);
      expect(kept).toEqual(good);
      expect(queue.brokenCount()).toBe(1);
      expect(onPhone()).toEqual(afterKill);
      expect(values.has(OLD_LIST)).toBe(false);
    },
  );

  it("Given the move of the B28 list can't be written, when the phone reads it, then the old list stays", async () => {
    const { storage, values } = memoryStorage({ [OLD_LIST]: [brokenClose("key-x", 1)] });
    const before = values.get(OLD_LIST);
    storage.setItem = async () => {
      throw new Error("keychain locked");
    };

    await createActionQueue(storage, ANN)
      .list()
      .catch(() => undefined);

    expect(values.get(OLD_LIST)).toBe(before);
  });

  it("Given a broken entry, when rounds run, then it is never sent and holds no other action of its job", async () => {
    const { storage, onPhone } = memoryStorage({
      [LIST]: [brokenMove, brokenPhoto, close("key-1", 2)],
    });
    const queue = createActionQueue(storage, ANN);

    const first = await sendAll(queue);
    const second = await sendAll(queue);

    expect(first).toEqual(["close:key-1"]);
    expect(second).toEqual([]);
    expect(onPhone()).toEqual([brokenMove, brokenPhoto]);
  });

  it("Given a broken close of a job, when the job screen asks, then Close shows", async () => {
    const { storage } = memoryStorage({
      [LIST]: [brokenClose("key-x", 1, JOB), close("key-1", 2, JOB_2)],
    });
    const queue = createActionQueue(storage, ANN);

    const items = await queue.list();
    const state = { ready: queue.isReady(), items };

    expect(jobCloseState(state, JOB)).toEqual({ hideClose: false, showSaved: false });
    // The good close beside it still hides Close on its own job.
    expect(jobCloseState(state, JOB_2)).toEqual({ hideClose: true, showSaved: true });
  });

  it("Given 51 broken entries, when the list is written, then the newest 50 are kept, and every good entry", async () => {
    const broken = Array.from({ length: 51 }, (_, n) => ({ kind: "refund", n }));
    const { storage, onPhone } = memoryStorage({ [LIST]: [close("key-1", 1), ...broken] });
    const queue = createActionQueue(storage, ANN);

    await queue.save(close("key-2", 2, JOB_2));

    expect(MAX_BROKEN).toBe(50);
    expect(onPhone()).toEqual([close("key-1", 1), close("key-2", 2, JOB_2), ...broken.slice(1)]);
    expect(queue.brokenCount()).toBe(50);
  });

  it("Given a list that can't be read (locked keychain), when the phone reads it, then nothing counts as broken and a later read works", async () => {
    const { storage } = memoryStorage({ [LIST]: [close("key-1", 1), brokenClose("key-x", 2)] });
    const { getItem } = storage;
    storage.getItem = async () => {
      throw new Error("keychain locked");
    };
    const queue = createActionQueue(storage, ANN);

    const locked = await queue.list().then(
      () => "read",
      () => "failed",
    );
    const brokenWhileLocked = queue.brokenCount();
    storage.getItem = getItem;
    const kept = await keysOf(queue);

    expect(locked).toBe("failed");
    expect(brokenWhileLocked).toBe(0);
    expect(kept).toEqual(["key-1"]);
    expect(queue.brokenCount()).toBe(1);
  });

  it("Given a broken entry with a customer email, when it is read, kept, dismissed and dropped, then nothing is logged", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => undefined),
    );
    const saved = { [LIST]: [brokenClose("key-x", 1)], [OLD_LIST]: `[{"email":"${EMAIL}` };
    const dismissing = memoryStorage(saved);
    const dropping = memoryStorage(saved);

    const first = createActionQueue(dismissing.storage, ANN);
    await first.save(close("key-1", 2));
    const heldEmail = JSON.stringify(dismissing.onPhone()).includes(EMAIL);
    await first.dropBroken();
    await dropUnsent(createActionQueue(dropping.storage, ANN), null);

    expect(heldEmail).toBe(true);
    expect([...dismissing.values.values()].join()).not.toContain(EMAIL);
    expect(dropping.values.size).toBe(0);
    expect(logs.flatMap((log) => log.mock.calls)).toEqual([]);
  });
});

describe("what the person sees", () => {
  it.each([
    [1, "1 saved change on this phone can't be read, so it was not sent. Check your open jobs."],
    [
      3,
      "3 saved changes on this phone can't be read, so they were not sent. Check your open jobs.",
    ],
  ])("Given %i broken entries, when Today shows, then one row says so", async (count, words) => {
    const broken = Array.from({ length: count }, (_, n) => brokenClose(`key-${n}`, n));
    const queue = createActionQueue(memoryStorage({ [LIST]: broken }).storage, ANN);
    await queue.list();

    const row = t("outbox.broken", { count: queue.brokenCount() });

    expect(row).toBe(words);
    // Not listed one by one beside that row.
    expect(queueSummary(queue.snapshot()).notSent).toEqual([]);
  });

  it("Given that row, when the person taps Dismiss, then the broken entries leave the phone, waiting and refused ones stay, and the screens are told", async () => {
    const refused = { ...close("key-2", 2, JOB_2), notSent: { code: "not_found", message: "no" } };
    const { storage, onPhone } = memoryStorage({
      [LIST]: [close("key-1", 1), brokenClose("key-x", 3), refused, null],
    });
    const queue = createActionQueue(storage, ANN);
    await queue.list();
    const told: number[] = [];
    queue.subscribe(() => told.push(queue.brokenCount()));

    await queue.dropBroken();

    expect(told).toEqual([0]);
    expect(onPhone()).toEqual([close("key-1", 1), refused]);
    expect(await queue.list()).toEqual([close("key-1", 1), refused]);
  });

  // Screens draw again only for a new `snapshot()` (useSyncExternalStore), so the count needs one.
  it("Given only broken entries, when the list is read, dismissed, dropped or wiped, then the screens get a new list each time the count changes", async () => {
    const leave: ((queue: ActionQueue) => Promise<unknown>)[] = [
      (queue) => queue.dropBroken(),
      (queue) => queue.dropWaiting(),
      (queue) => queue.wipe(),
    ];
    for (const run of leave) {
      const queue = createActionQueue(memoryStorage({ [LIST]: [null] }).storage, ANN);
      const atStart = queue.snapshot();
      await queue.list();
      const whenRead = queue.snapshot();
      const countRead = queue.brokenCount();
      await run(queue);

      expect([countRead, queue.brokenCount()]).toEqual([1, 0]);
      expect(whenRead).not.toBe(atStart);
      expect(queue.snapshot()).not.toBe(whenRead);
    }
  });

  it("Given a Dismiss that can't be written, when it fails, then the broken entries stay listed", async () => {
    const { storage, onPhone } = memoryStorage({ [LIST]: [brokenClose("key-x", 1)] });
    const queue = createActionQueue(storage, ANN);
    await queue.list();
    refuseWrites(storage);

    const dismissing = queue.dropBroken();

    await expect(dismissing).rejects.toThrow("keychain locked");
    expect(queue.brokenCount()).toBe(1);
    expect(onPhone()).toEqual([brokenClose("key-x", 1)]);
  });

  it("Given a broken entry and 2 waiting, when the offline bar counts, then it says 2", async () => {
    const { storage } = memoryStorage({
      [LIST]: [close("key-1", 1), brokenClose("key-x", 2), move("move-1", 3, JOB_2)],
    });

    const { waiting } = queueSummary(await createActionQueue(storage, ANN).list());

    expect(waiting).toBe(2);
  });
});

describe("sign out", () => {
  it("Given 1 close waiting and 1 broken entry, when the person taps Sign out, then both are counted by kind", async () => {
    const { storage } = memoryStorage({ [LIST]: [close("key-1", 1), brokenClose("key-x", 2)] });

    const unsent = await readUnsent(createActionQueue(storage, ANN));

    expect(unsent).toEqual({ moves: 0, closes: 1, photos: 0, broken: 1 });
  });

  it('Given the warning, when the person taps "Sign out and drop them", then waiting and broken entries leave the phone and refused rows stay', async () => {
    const refused = { ...close("key-2", 2, JOB_2), notSent: { code: "not_found", message: "no" } };
    const { storage, onPhone } = memoryStorage({
      [LIST]: [close("key-1", 1), refused, brokenClose("key-x", 3)],
    });
    const queue = createActionQueue(storage, ANN);

    await dropUnsent(queue, null);

    expect(onPhone()).toEqual([refused]);
    expect(await keysOf(queue)).toEqual(["key-2"]);
    expect(queue.brokenCount()).toBe(0);
  });
});

describe("permissions", () => {
  it("Given Olive's saved list with a broken entry, when Ann uses the phone, then Ann sees no row, no count and no entry of it, and nothing of Olive's is sent", async () => {
    const olives = `${QUEUE_KEY_PREFIX}.${OLIVE}`;
    const { storage, values } = memoryStorage({
      [olives]: [close("key-1", 1), brokenClose("key-x", 2)],
    });
    const before = values.get(olives);
    const ann = createActionQueue(storage, ANN);

    const seen = await ann.list();
    const sent = await sendAll(ann);
    const unsent = await readUnsent(ann);
    const olive = createActionQueue(storage, OLIVE);
    await olive.list();

    expect(seen).toEqual([]);
    expect(ann.brokenCount()).toBe(0);
    expect(unsent).toEqual({ moves: 0, closes: 0, photos: 0 });
    expect(sent).toEqual([]);
    expect(values.get(olives)).toBe(before);
    expect(olive.brokenCount()).toBe(1);
  });

  it("Given a saved close whose body names another business than its entry, when a round runs, then it is not sent", async () => {
    const foreign = { ...close("key-x", 1), body: { ...body, businessId: OTHER_BUSINESS } };
    const { storage } = memoryStorage({ [LIST]: [foreign, close("key-1", 2)] });

    const sent = await sendAll(createActionQueue(storage, ANN));

    expect(sent).toEqual(["close:key-1"]);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B578)
describe("the picture file of an entry", () => {
  const WAITING = "0193b6a0-7c00-7000-8000-0000000000d2";
  const REFUSED = "0193b6a0-7c00-7000-8000-0000000000d3";
  const LOST = "0193b6a0-7c00-7000-8000-0000000000d9";
  const photo = (id: string, notSent: { code: string; message: string } | null = null) => ({
    ...close(id, 1),
    kind: "photo" as const,
    body: {
      businessId: BUSINESS,
      jobId: JOB,
      attachmentId: id,
      kind: "photo",
      fileName: `${id}.jpg`,
      mimeType: "image/jpeg",
      sizeBytes: 10,
      sha256: "a".repeat(64),
    },
    notSent,
  });
  /** The kept files of one person, by id; only what a tidy may use. */
  const keptFiles = (...ids: string[]) => {
    const left = new Set(ids.map((id) => `${id}.jpg`));
    const device = {
      keptNames: async () => [...left],
      keptUri: (name: string) => `file:///document/photos/${ANN}/${name}`,
      remove: async (uri: string) => {
        left.delete(uri.slice(uri.lastIndexOf("/") + 1));
      },
    } as Partial<PhotoDevice> as PhotoDevice;
    return { device, idsLeft: () => [...left].map((name) => name.replace(".jpg", "")) };
  };

  it("Given files named by a waiting, a refused and a broken entry, when the phone tidies, then all three stay", async () => {
    const broken = { ...photo(PHOTO), body: { ...photo(PHOTO).body, sha256: "short" } };
    const { storage } = memoryStorage({
      [LIST]: [photo(WAITING), photo(REFUSED, { code: "not_found", message: "no" }), broken],
    });
    const queue = createActionQueue(storage, ANN);
    const { device, idsLeft } = keptFiles(WAITING, REFUSED, PHOTO, LOST);

    await tidyPhotos(queue, device);

    expect(queue.brokenCount()).toBe(1);
    expect(idsLeft()).toEqual([WAITING, REFUSED, PHOTO]);
  });

  const { fileName: _, ...oldBody } = photo(PHOTO).body;
  const fileUri = `file:///var/app-1/Documents/photos/${ANN}/${PHOTO}.jpg`;
  it.each([
    [
      "a broken entry of an older build with the whole `fileUri`",
      [{ ...photo(PHOTO), body: { ...oldBody, sizeBytes: 0, fileUri } }],
    ],
    [
      "a text cut short that still has the name",
      JSON.stringify([photo(PHOTO)]).split(',"mimeType"')[0] ?? "",
    ],
  ])("Given %s, when the phone tidies, then its file stays", async (_, saved) => {
    const queue = createActionQueue(memoryStorage({ [LIST]: saved }).storage, ANN);
    const { device, idsLeft } = keptFiles(PHOTO, LOST);

    await tidyPhotos(queue, device);

    expect(queue.brokenCount()).toBe(1);
    expect(idsLeft()).toEqual([PHOTO]);
  });

  it("Given a list that can't be read (locked keychain), when the phone tidies, then no file is deleted", async () => {
    const { storage } = memoryStorage({ [LIST]: [photo(WAITING)] });
    const { getItem } = storage;
    storage.getItem = async () => {
      throw new Error("keychain locked");
    };
    const queue = createActionQueue(storage, ANN);
    const { device, idsLeft } = keptFiles(WAITING, LOST);

    // Throwing or not is up to the tidy; its callers do not stop for it.
    await Promise.resolve(tidyPhotos(queue, device)).catch(() => undefined);
    const whileLocked = idsLeft();
    storage.getItem = getItem;
    await tidyPhotos(queue, device);

    expect(whileLocked).toEqual([WAITING, LOST]);
    expect(idsLeft()).toEqual([WAITING]);
  });
});
