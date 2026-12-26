// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324, "Unsent work on the phone"):
// what the saved list tells the delete screen, and the wipe of one person's list and photos.
// Assumed in close-outbox.ts: `readAllUnsent(queue)` and `wipeActions(userId, deps)`.
import type { ApiResult, Job, JobClose, MovableStatus } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import type { CloseBody } from "./close-form";
import {
  type CloseStorage,
  closeOrSave,
  createActionQueue,
  createActionRounds,
  OUTBOX_KEY_PREFIX,
  QUEUE_KEY_PREFIX,
  readAllUnsent,
  type Senders,
  wipeActions,
} from "./close-outbox";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_2 = "0193b6a0-7c00-7000-8000-0000000000c2";
const PHOTO = "0193b6a0-7c00-7000-8000-0000000000d1";

const none = { moves: 0, closes: 0, photos: 0 };
const offline = {
  ok: false as const,
  error: { code: "service_unavailable", message: "Can't reach the API" },
};
const refusal = { code: "job_already_closed", message: "This job is closed" };

function memoryStorage() {
  const values = new Map<string, string>();
  let isLocked = false;
  const storage: CloseStorage = {
    getItem: async (key) => {
      if (isLocked) throw new Error("keychain locked");
      return values.get(key) ?? null;
    },
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
  return {
    storage,
    values,
    lock: (next: boolean) => {
      isLocked = next;
    },
  };
}

const closeBody: CloseBody = {
  businessId: BUSINESS,
  result: "done",
  amountCents: 18500,
  parts: [],
  paymentMethod: "cash",
  paidTo: "tech",
  confirmPartsAboveAmount: false,
};
const move = (key: string, savedAt: number, jobId = JOB) => ({
  kind: "move" as const,
  key,
  businessId: BUSINESS,
  jobId,
  body: { businessId: BUSINESS, status: "on_the_way" as MovableStatus },
  savedAt,
});
const close = (key: string, savedAt: number, jobId = JOB) => ({
  kind: "close" as const,
  key,
  businessId: BUSINESS,
  jobId,
  body: closeBody,
  savedAt,
});
const photo = (savedAt: number) => ({
  kind: "photo" as const,
  key: PHOTO,
  businessId: BUSINESS,
  jobId: JOB,
  body: {
    businessId: BUSINESS,
    jobId: JOB,
    attachmentId: PHOTO,
    kind: "photo" as const,
    fileName: `${PHOTO}.jpg`,
    mimeType: "image/jpeg" as const,
    sizeBytes: 100,
    sha256: "a".repeat(64),
  },
  savedAt,
});

/** The keys left for this person, whatever they hold. */
const keysOf = (values: Map<string, string>, userId: string) =>
  [...values.keys()].filter((key) => key.endsWith(userId)).sort();

/** The wipe's photo part, recorded. */
function photoFolders() {
  const removed: string[] = [];
  return {
    removed,
    removePhotos: async (userId: string) => {
      removed.push(userId);
    },
  };
}

describe("What the saved list tells the delete screen (B324)", () => {
  it("Given 2 moves, 1 close and a photo wait and 1 close was refused, when the list is read for the delete, then what waits and what was refused are counted apart", async () => {
    const queue = createActionQueue(memoryStorage().storage, DANI);
    await queue.save(move("move-1", 1));
    await queue.save(move("move-2", 2, JOB_2));
    await queue.save(close("close-1", 3));
    await queue.save(photo(4));
    await queue.save(close("close-2", 5, JOB_2));
    await queue.markNotSent("close-2", refusal);

    const unsent = await readAllUnsent(queue);

    expect(unsent).toEqual({
      waiting: { moves: 2, closes: 1, photos: 1 },
      refused: { moves: 0, closes: 1, photos: 0 },
      broken: false,
    });
  });

  it("Given the saved list can't be read, when it is read for the delete, then it fails instead of saying that nothing waits; read again later, it works", async () => {
    const device = memoryStorage();
    await createActionQueue(device.storage, DANI).save(close("close-1", 1));
    device.lock(true);
    // The app started again: nothing is in memory.
    const queue = createActionQueue(device.storage, DANI);

    const first = await readAllUnsent(queue).then(
      () => "read",
      () => "failed",
    );
    device.lock(false);
    const second = await readAllUnsent(queue);

    expect(first).toBe("failed");
    expect(second.waiting).toEqual({ ...none, closes: 1 });
  });

  it.each([
    ["cut short", QUEUE_KEY_PREFIX, '[{"kind":"close","key":"clo'],
    ["not a list", QUEUE_KEY_PREFIX, '{"kind":"close"}'],
    ["with an entry it can't read", QUEUE_KEY_PREFIX, '[{"kind":"close","key":"close-1"}]'],
    ["an old close list cut short", OUTBOX_KEY_PREFIX, '[{"key":"clo'],
  ])(
    "Given the saved list is broken (read, but not a list): %s, then it is told as broken",
    async (_, prefix, text) => {
      const { storage, values } = memoryStorage();
      values.set(`${prefix}.${DANI}`, text);

      const unsent = await readAllUnsent(createActionQueue(storage, DANI));

      expect(unsent).toEqual({ waiting: none, refused: none, broken: true });
    },
  );
});

// Spec: agent-os/specs/2026-12-24-0040-phone-close-own-id (B573)
describe("A broken entry beside good ones (B573)", () => {
  it("Given a broken entry beside good ones, when the delete screen reads the list, then the good ones are counted and it is told as broken; when the wipe runs, then nothing of this person stays", async () => {
    const { storage, values } = memoryStorage();
    const good = { ...close("close-1", 1), notSent: null };
    const refused = { ...close("close-2", 2, JOB_2), notSent: refusal };
    const broken = { ...close("close-3", 3), notSent: null, body: { result: "x" } };
    values.set(`${QUEUE_KEY_PREFIX}.${DANI}`, JSON.stringify([good, broken, refused]));
    const queue = createActionQueue(storage, DANI);

    const unsent = await readAllUnsent(queue);
    await wipeActions(DANI, { storage, queue, removePhotos: photoFolders().removePhotos });

    expect(unsent).toEqual({
      waiting: { ...none, closes: 1 },
      refused: { ...none, closes: 1 },
      broken: true,
    });
    expect(keysOf(values, DANI)).toEqual([]);
    expect(await readAllUnsent(queue)).toEqual({ waiting: none, refused: none, broken: false });
    expect(queue.brokenCount()).toBe(0);
  });
});

describe("The wipe of saved actions (B324)", () => {
  it.each(["with the live queue", "at app start, with no queue"])(
    "Given the delete answers 200, then waiting and refused actions and kept photos of this person are gone, and another person's stay (%s)",
    async (when) => {
      const { storage, values } = memoryStorage();
      const queue = createActionQueue(storage, DANI);
      await queue.save(move("move-1", 1));
      await queue.save(photo(2));
      await queue.save(close("close-1", 3));
      await queue.markNotSent("close-1", refusal);
      values.set(`${OUTBOX_KEY_PREFIX}.${DANI}`, "[]");
      await createActionQueue(storage, MIKE).save(close("close-9", 1));
      const { removed, removePhotos } = photoFolders();
      const live = when === "with the live queue" ? queue : null;

      await wipeActions(DANI, { storage, queue: live, removePhotos });

      expect(keysOf(values, DANI)).toEqual([]);
      expect(removed).toEqual([DANI]);
      expect(await createActionQueue(storage, DANI).list()).toEqual([]);
      if (live) expect(live.snapshot()).toEqual([]);
      expect(await createActionQueue(storage, MIKE).list()).toMatchObject([{ key: "close-9" }]);
    },
  );

  it("Given a send round still runs, when the wipe has removed the list, then the round does not write it back", async () => {
    const { storage, values } = memoryStorage();
    const queue = createActionQueue(storage, DANI);
    await queue.save(close("close-1", 1));
    await queue.save(close("close-2", 2, JOB_2));
    let answer: (value: ApiResult<{ close: JobClose }>) => void = () => undefined;
    const rounds = createActionRounds(queue, {
      ...noSenders,
      close: () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    });
    const round = rounds.run();
    await new Promise((resolve) => setTimeout(resolve, 5));

    await wipeActions(DANI, { storage, queue, removePhotos: photoFolders().removePhotos });
    // Refused: the round now marks its action "not sent", a write.
    answer({ ok: false, status: 409, error: refusal });
    await new Promise((resolve) => setTimeout(resolve, 5));
    answer(offline);
    await round;

    expect(keysOf(values, DANI)).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-26-1000-late-answers-after-log-out (B697)
  it("Given a close still on its way, when the wipe ran before its answer was dropped, then it is not saved again", async () => {
    const { storage, values } = memoryStorage();
    const queue = createActionQueue(storage, DANI);
    const dropped = {
      ok: false as const,
      error: { code: "session_ended", message: "The session ended" },
    };

    await wipeActions(DANI, { storage, queue, removePhotos: photoFolders().removePhotos });
    const outcome = await closeOrSave(dropped, close("close-1", 1), queue);

    expect(outcome.kind).not.toBe("saved");
    expect(keysOf(values, DANI)).toEqual([]);
    expect(queue.snapshot()).toEqual([]);
  });

  it("Given a list that can't be read, when the wipe runs, then it is removed all the same", async () => {
    const { storage, values } = memoryStorage();
    values.set(`${QUEUE_KEY_PREFIX}.${DANI}`, '[{"kind":"close","key":"clo');
    const queue = createActionQueue(storage, DANI);

    await wipeActions(DANI, { storage, queue, removePhotos: photoFolders().removePhotos });

    expect(keysOf(values, DANI)).toEqual([]);
  });

  it("Given the storage refuses, when the wipe runs, then it fails, so the mark stays and the next app start tries again", async () => {
    const { storage } = memoryStorage();
    const refusing: CloseStorage = {
      ...storage,
      setItem: async () => {
        throw new Error("keychain locked");
      },
      removeItem: async () => {
        throw new Error("keychain locked");
      },
    };

    const wiping = wipeActions(DANI, {
      storage: refusing,
      queue: null,
      removePhotos: photoFolders().removePhotos,
    });

    await expect(wiping).rejects.toThrow();
  });
});

const noSenders: Senders = {
  move: async () => offline as ApiResult<{ job: Job }>,
  close: async () => offline as ApiResult<{ close: JobClose }>,
  readJob: async () => offline as ApiResult<{ job: Pick<Job, "status"> }>,
};

describe("A delete that never landed (B324)", () => {
  it("Given Dani's saved close and a lost delete, when her session ends, Mike logs in and then Dani logs in again, then no one else sees or sends it, and her round sends it once", async () => {
    const { storage } = memoryStorage();
    let signedIn: string | null = DANI;
    const sent: string[] = [];
    /** The queue and rounds a log in makes, as hooks/use-close-outbox.ts does. */
    const logIn = (userId: string) => {
      signedIn = userId;
      const queue = createActionQueue(storage, userId);
      const senders: Senders = {
        ...noSenders,
        close: async (saved) => {
          sent.push(`${userId} ${saved.key}`);
          return { ok: true, value: {} as { close: JobClose } };
        },
      };
      return { queue, rounds: createActionRounds(queue, senders, () => signedIn === userId) };
    };
    const first = logIn(DANI);
    await first.queue.save(close("close-1", 1));
    signedIn = null;
    await first.rounds.run();

    const mike = logIn(MIKE);
    await mike.rounds.run();
    const seenByMike = await mike.queue.list();
    const sentBefore = [...sent];
    const again = logIn(DANI);
    await again.rounds.run();
    await again.rounds.run();

    expect(seenByMike).toEqual([]);
    expect(sentBefore).toEqual([]);
    expect(sent).toEqual([`${DANI} close-1`]);
    expect(await again.queue.list()).toEqual([]);
  });
});

// The app has no @types/node, so type just the fs call we use.
interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;

describe("Who runs the wipe (B324)", () => {
  it("Given the app starts, then tech-job has added its wipe at module load, not in a hook, so a mark left by a crash is wiped with no one signed in", () => {
    const source = fs.readFileSync(new URL("hooks/use-close-outbox.ts", import.meta.url), "utf8");

    // At the start of a line: not inside a function.
    expect(source).toMatch(/^onAccountWipe\(/m);
    expect(source).toMatch(/wipeActions\(/);
  });
});
