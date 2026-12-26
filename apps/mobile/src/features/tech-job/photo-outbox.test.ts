// Spec: agent-os/specs/2026-12-15-1510-photo-shrink (B171: a job photo is shrunk, kept on the
// phone and waits in the one action list until B170's routes take it, exactly once) and
// agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577: the list owner's id;
// B578: `tidyPhotos(queue, device)` of close-outbox.ts deletes the kept files no entry names).
import { type ApiResult, type Attachment, isUuidV7, type JobClose } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keptPhotoUri, type PhotoDevice, type PutAnswer } from "../photos";
import type { CloseBody } from "./close-form";
import {
  type CloseStorage,
  createActionQueue,
  createActionRounds,
  dismissAction,
  dropUnsent,
  MAX_PHOTO_WAITS,
  QUEUE_KEY_PREFIX,
  queueSummary,
  type SavedAction,
  tidyPhotos,
} from "./close-outbox";

// The app has no @types/node (React Native types only), so type just the hash call we use.
interface NodeCrypto {
  createHash(algorithm: "sha256"): {
    update(data: Uint8Array): { digest(encoding: "hex"): string };
  };
}
const { createHash } = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:crypto") as NodeCrypto;

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_2 = "0193b6a0-7c00-7000-8000-0000000000c2";
const PHOTO = "0193b6a0-7c00-7000-8000-0000000000d1";
const PHOTO_2 = "0193b6a0-7c00-7000-8000-0000000000d2";

/** Random bytes that, with the clock at `PHOTO_MS`, make `savePhoto` give the id `PHOTO`. */
const PHOTO_BYTES = () =>
  Uint8Array.from(PHOTO.replaceAll("-", "").match(/../g) ?? [], (hex) => Number.parseInt(hex, 16));
const PHOTO_MS = Number.parseInt(PHOTO.replaceAll("-", "").slice(0, 12), 16);

/** Fix the clock so the photo id made from `PHOTO_BYTES` is `PHOTO`. */
function photoClock() {
  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(PHOTO_MS);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
}
const MB = 1024 * 1024;

const closeBody: CloseBody = {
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

const fail = (code: string, status: number) => ({
  ok: false as const,
  status,
  error: { code, message: code },
});

// A tiny JPEG: SOI, APP0 JFIF, start of scan, image data, EOI.
const plainJpeg = () =>
  Uint8Array.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
    0x00, 0x01, 0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x12, 0x34,
    0x56, 0xff, 0xd9,
  ]);
// A JPEG whose image data is just over the job-media limit (5 MB).
const hugeJpeg = () => {
  const head = plainJpeg().slice(0, -2);
  const bytes = new Uint8Array(head.length + 5 * MB + 3);
  bytes.set(head);
  bytes.set([0xff, 0xd9], bytes.length - 2);
  return bytes;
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

/**
 * A fake phone for one person: files in a map, every call recorded. `folder` is where the
 * person's kept photos are now (iOS moves it on an app update or restore). `files` can be shared
 * by two people of one phone.
 */
function fakePhone(
  userId = ANN,
  folder = `file:///document/photos/${userId}/`,
  files = new Map<string, Uint8Array>(),
) {
  let made = 0;
  const phone = {
    files,
    kept: [] as string[],
    removed: [] as string[],
    puts: [] as { url: string; uri: string; mimeType: string }[],
    putAnswers: [] as PutAnswer[],
    shrunkBytes: plainJpeg(),
    shrinks: [] as { uri: string; size: { width: number; height: number }; quality: number }[],
  };
  const device: PhotoDevice = {
    shrink: async (sourceUri, size, quality) => {
      phone.shrinks.push({ uri: sourceUri, size, quality });
      made += 1;
      const uri = `file:///cache/ImageManipulator/shrunk-${made}.jpg`;
      phone.files.set(uri, phone.shrunkBytes);
      return { uri, width: size.width, height: size.height };
    },
    readBytes: async (uri) => {
      const bytes = phone.files.get(uri);
      if (!bytes) throw new Error(`no file ${uri}`);
      return bytes;
    },
    writeKept: async (name, bytes) => {
      const uri = `${folder}${name}`;
      phone.files.set(uri, bytes);
      phone.kept.push(uri);
      return uri;
    },
    remove: async (uri) => {
      phone.removed.push(uri);
      phone.files.delete(uri);
    },
    keptUri: (name) => keptPhotoUri(name, folder),
    keptNames: async () =>
      [...phone.files.keys()]
        .filter((uri) => uri.startsWith(folder))
        .map((uri) => uri.slice(folder.length)),
    exists: async (uri) => phone.files.has(uri),
    sha256: async (bytes) => createHash("sha256").update(bytes).digest("hex"),
    put: async (url, uri, mimeType) => {
      phone.puts.push({ url, uri, mimeType });
      return phone.putAnswers.shift() ?? { kind: "ok" };
    },
  };
  return { phone, device };
}

type StartAnswer = ApiResult<{
  attachmentId: string;
  upload: { url: string; method: "PUT"; expiresAt: string };
}>;
type FinishAnswer = ApiResult<{ attachment: Attachment }>;
type StartBody = {
  id: string;
  businessId: string;
  jobId: string;
  kind: "photo" | "receipt";
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  techId?: string;
};

/**
 * A fake API and Storage for B170's two routes: rows by id, a file once a PUT landed. `start`
 * and `finish` answer from the given rules first. Every call is recorded in `calls`.
 */
function fakeFiles(
  rules: { start?: () => StartAnswer | undefined; finish?: () => FinishAnswer | undefined } = {},
) {
  let links = 0;
  const rows = new Map<string, { body: StartBody; finished: boolean }>();
  const calls: string[] = [];
  const starts: StartBody[] = [];
  const attachment = (id: string): Attachment => {
    const row = rows.get(id);
    return {
      id,
      businessId: row?.body.businessId ?? BUSINESS,
      jobId: row?.body.jobId ?? JOB,
      kind: "photo",
      mimeType: "image/jpeg",
      sizeBytes: row?.body.sizeBytes ?? 1,
      sha256: row?.body.sha256 ?? "0".repeat(64),
      uploadedBy: ANN,
      createdAt: "2026-12-15T16:00:00.000Z",
    };
  };
  const photo = {
    start: async (body: StartBody): Promise<StartAnswer> => {
      calls.push(`start:${body.id}`);
      starts.push(body);
      const ruled = rules.start?.();
      if (ruled) return ruled;
      if (rows.get(body.id)?.finished) return fail("attachment_id_taken", 409);
      rows.set(body.id, { body, finished: false });
      links += 1;
      return {
        ok: true,
        value: {
          attachmentId: body.id,
          upload: {
            url: `https://storage.test/upload/${body.id}?token=signed-secret-${links}`,
            method: "PUT",
            expiresAt: "2026-12-15T18:00:00.000Z",
          },
        },
      };
    },
    finish: async (ask: { attachmentId: string; businessId: string }): Promise<FinishAnswer> => {
      calls.push(`finish:${ask.attachmentId}`);
      const ruled = rules.finish?.();
      if (ruled) return ruled;
      const row = rows.get(ask.attachmentId);
      if (row) row.finished = true;
      return { ok: true, value: { attachment: attachment(ask.attachmentId) } };
    },
  };
  return { photo, calls, starts, rows };
}

/** Close senders that record each close as `close:key`. */
function closeSenders(calls: string[]) {
  return {
    move: async () => {
      throw new Error("no move in these tests");
    },
    readJob: async () => {
      throw new Error("no move in these tests");
    },
    close: async (saved: SavedAction): Promise<ApiResult<{ close: JobClose }>> => {
      calls.push(`close:${saved.key}`);
      return { ok: true, value: { close } };
    },
  };
}

/** A photo kept on the phone and saved in the list, as savePhoto leaves it. */
async function keptPhoto(
  queue: ReturnType<typeof createActionQueue>,
  phone: ReturnType<typeof fakePhone>["phone"],
  { key = PHOTO, jobId = JOB, savedAt = 1 } = {},
) {
  const bytes = plainJpeg();
  const fileUri = `file:///document/photos/${ANN}/${key}.jpg`;
  phone.files.set(fileUri, bytes);
  const body = {
    businessId: BUSINESS,
    jobId,
    attachmentId: key,
    kind: "photo" as const,
    fileName: `${key}.jpg`,
    mimeType: "image/jpeg" as const,
    sizeBytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  await queue.save({ kind: "photo", key, businessId: BUSINESS, jobId, body, savedAt });
  return { fileUri, body };
}

// Loaded in the test, so the list and round tests run on their own while save-photo is missing.
const savePhoto: typeof import("./save-photo").savePhoto = async (...args) =>
  (await import("./save-photo")).savePhoto(...args);

const closeEntry = (key: string, jobId = JOB, savedAt = 2) => ({
  kind: "close" as const,
  key,
  businessId: BUSINESS,
  jobId,
  body: closeBody,
  savedAt,
});

function setup(rules?: Parameters<typeof fakeFiles>[0]) {
  const storage = memoryStorage();
  const queue = createActionQueue(storage, ANN);
  const { phone, device } = fakePhone();
  const files = fakeFiles(rules);
  const rounds = createActionRounds(queue, closeSenders(files.calls), () => true, {
    ...files.photo,
    device,
  });
  return { storage, queue, phone, device, files, rounds };
}

describe("shrink and save", () => {
  photoClock();

  it("Given a prepared photo over the `job-media` limit, when it is saved, then the answer is `photo_too_big` and nothing is kept or queued", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    const { phone, device } = fakePhone();
    phone.files.set("file:///picker/big.jpg", plainJpeg());
    phone.shrunkBytes = hugeJpeg();

    const answer = await savePhoto(
      {
        businessId: BUSINESS,
        jobId: JOB,
        sourceUri: "file:///picker/big.jpg",
        width: 4032,
        height: 3024,
      },
      { queue, device, randomBytes: PHOTO_BYTES },
    );

    expect(answer.ok).toBe(false);
    expect(!answer.ok && answer.error.code).toBe("photo_too_big");
    expect([...phone.files.keys()].filter((uri) => uri.startsWith("file:///document/"))).toEqual(
      [],
    );
    expect(await queue.list()).toEqual([]);
  });

  it("Given a job photo is saved through `savePhoto`, when it is prepared, then it uses the `photo` rule", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    const { phone, device } = fakePhone();
    phone.files.set("file:///picker/job.jpg", plainJpeg());

    await savePhoto(
      {
        businessId: BUSINESS,
        jobId: JOB,
        sourceUri: "file:///picker/job.jpg",
        width: 4032,
        height: 3024,
      },
      { queue, device, randomBytes: PHOTO_BYTES },
    );

    expect(phone.shrinks).toEqual([
      { uri: "file:///picker/job.jpg", size: { width: 1600, height: 1200 }, quality: 0.7 },
    ]);
    expect((await queue.list()).map((s) => s.key)).toEqual([PHOTO]);
  });

  it.each([
    [
      "bytes that are not a JPEG",
      Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ],
    // APP1 says it is 0x4000 bytes long, past the end of the file.
    ["a broken segment length", Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x40, 0x00, 0x45, 0x78])],
  ])(
    "Given bytes that are not a JPEG, or a broken segment length, when they are cleaned, then the answer is `photo_unreadable` and nothing is queued (%s)",
    async (_, bytes) => {
      const queue = createActionQueue(memoryStorage(), ANN);
      const { phone, device } = fakePhone();
      phone.files.set("file:///picker/odd.jpg", plainJpeg());
      phone.shrunkBytes = bytes;

      const answer = await savePhoto(
        {
          businessId: BUSINESS,
          jobId: JOB,
          sourceUri: "file:///picker/odd.jpg",
          width: 800,
          height: 600,
        },
        { queue, device, randomBytes: PHOTO_BYTES },
      );

      expect(answer.ok).toBe(false);
      expect(!answer.ok && answer.error.code).toBe("photo_unreadable");
      expect(await queue.list()).toEqual([]);
      expect(phone.kept).toEqual([]);
    },
  );
});

// Spec: agent-os/specs/2026-12-19-1030-uuidv7-ids (B184): the phone makes the photo's id itself
// (offline create), as a UUIDv7 from the random bytes it is given (expo-crypto in the hook).
describe("photo attachment id", () => {
  const nodeCrypto = (
    globalThis as unknown as { crypto: { getRandomValues<T extends Uint8Array>(array: T): T } }
  ).crypto;
  const randomBytes = (n: number) => nodeCrypto.getRandomValues(new Uint8Array(n));

  it("Given a tech saves a job photo, when the save is queued, then its attachment id is a UUIDv7", async () => {
    const queue = createActionQueue(memoryStorage(), ANN);
    const { phone, device } = fakePhone();
    phone.files.set("file:///picker/job.jpg", plainJpeg());

    const answer = await savePhoto(
      {
        businessId: BUSINESS,
        jobId: JOB,
        sourceUri: "file:///picker/job.jpg",
        width: 4032,
        height: 3024,
      },
      { queue, device, randomBytes },
    );

    const queued = await queue.list();
    expect(answer.ok).toBe(true);
    expect(queued).toHaveLength(1);
    expect(isUuidV7(queued[0]?.key ?? "")).toBe(true);
    expect(answer.ok && answer.value.attachmentId).toBe(queued[0]?.key);
  });
});

describe("not saved", () => {
  photoClock();

  it("Given the action list can't be saved (locked keychain), when a photo is saved, then the answer is `photo_not_saved` and no kept file is left", async () => {
    const tried: string[] = [];
    const queue = {
      save: async (entry: { key: string }) => {
        tried.push(entry.key);
        throw new Error("keychain locked");
      },
    };
    const { phone, device } = fakePhone();
    phone.files.set("file:///picker/door.jpg", plainJpeg());

    const answer = await savePhoto(
      {
        businessId: BUSINESS,
        jobId: JOB,
        sourceUri: "file:///picker/door.jpg",
        width: 800,
        height: 600,
      },
      { queue, device, randomBytes: PHOTO_BYTES },
    );

    expect(answer.ok).toBe(false);
    expect(!answer.ok && answer.error.code).toBe("photo_not_saved");
    expect(tried).toEqual([PHOTO]);
    expect([...phone.files.keys()].filter((uri) => uri.startsWith("file:///document/"))).toEqual(
      [],
    );
  });
});

describe("waits in the action list", () => {
  photoClock();

  it("Given a prepared photo, when it is saved, then it waits in the person's action list behind the actions saved before it, with its attachment id as key", async () => {
    const storage = memoryStorage();
    const queue = createActionQueue(storage, ANN, () => 3);
    await queue.save(closeEntry("close-2", JOB_2, 1));
    await queue.save(closeEntry("close-1", JOB, 2));
    const { phone, device } = fakePhone();
    phone.files.set("file:///picker/door.heic", plainJpeg());

    const answer = await savePhoto(
      {
        businessId: BUSINESS,
        jobId: JOB,
        sourceUri: "file:///picker/door.heic",
        width: 4032,
        height: 3024,
      },
      { queue, device, randomBytes: PHOTO_BYTES },
    );

    expect(answer.ok).toBe(true);
    const list = await createActionQueue(storage, ANN).list();
    expect(list.map((s) => `${s.kind}:${s.key}`)).toEqual([
      "close:close-2",
      "close:close-1",
      `photo:${PHOTO}`,
    ]);
    const photo = list[2];
    expect(photo).toMatchObject({
      kind: "photo",
      key: PHOTO,
      businessId: BUSINESS,
      jobId: JOB,
      notSent: null,
    });
    expect(photo?.body).toMatchObject({
      businessId: BUSINESS,
      jobId: JOB,
      attachmentId: PHOTO,
      kind: "photo",
      mimeType: "image/jpeg",
      fileName: `${PHOTO}.jpg`,
    });
    expect(phone.kept).toEqual([`file:///document/photos/${ANN}/${PHOTO}.jpg`]);
    // Only the name is saved: the folder's path may change on an app update or restore.
    expect(storage.values.get(`${QUEUE_KEY_PREFIX}.${ANN}`)).not.toContain("file://");
    expect(await createActionQueue(storage, OLIVE).list()).toEqual([]);
  });

  it("Given a list saved before photos existed, when it is read, then its moves and closes read the same", async () => {
    const storage = memoryStorage();
    const move = {
      kind: "move",
      key: "move-1",
      businessId: BUSINESS,
      jobId: JOB,
      savedAt: 1,
      notSent: null,
      body: { businessId: BUSINESS, status: "on_the_way" },
    };
    const saved = [move, { ...closeEntry("close-1"), notSent: null }];
    storage.values.set(`${QUEUE_KEY_PREFIX}.${ANN}`, JSON.stringify(saved));

    const list = await createActionQueue(storage, ANN).list();

    // Only the list owner's id is new on them (B572, B577).
    const withId = saved.map((entry) => ({ ...entry, body: { ...entry.body, techId: ANN } }));
    expect(list).toEqual(withId);
  });

  it("Given a saved photo whose body names another business than its entry, when the list is read, then it is dropped", async () => {
    const good = memoryStorage();
    const goodQueue = createActionQueue(good, ANN);
    const { phone } = fakePhone();
    const { body } = await keptPhoto(goodQueue, phone);
    const entry = JSON.parse(good.values.get(`${QUEUE_KEY_PREFIX}.${ANN}`) ?? "[]")[0];
    const bad = memoryStorage();
    bad.values.set(
      `${QUEUE_KEY_PREFIX}.${ANN}`,
      JSON.stringify([{ ...entry, body: { ...body, businessId: OTHER_BUSINESS } }]),
    );

    const goodList = await createActionQueue(good, ANN).list();
    const badList = await createActionQueue(bad, ANN).list();

    expect(goodList.map((s) => s.key)).toEqual([PHOTO]);
    expect(badList).toEqual([]);
  });

  it("Given a waiting photo, when the waiting count is shown, then the photo is counted", async () => {
    const storage = memoryStorage();
    const queue = createActionQueue(storage, ANN);
    const { phone } = fakePhone();
    await keptPhoto(queue, phone);
    await queue.save(closeEntry("close-1", JOB_2));

    const summary = queueSummary(await createActionQueue(storage, ANN).list());

    expect(summary.waiting).toBe(2);
  });

  it("Given a saved photo, when the list or a not-sent reason is read, then no signed url is in it", async () => {
    const { storage, queue, phone, rounds } = setup();
    await keptPhoto(queue, phone);
    phone.putAnswers.push({ kind: "refused", status: 403 });

    await rounds.run();

    const saved = storage.values.get(`${QUEUE_KEY_PREFIX}.${ANN}`) ?? "";
    expect(phone.puts).toHaveLength(1);
    const [photo] = await queue.list();
    expect(photo?.notSent).not.toBeNull();
    expect(saved).not.toContain("signed-secret");
    expect(saved).not.toContain("storage.test");
    expect(JSON.stringify(photo?.notSent)).not.toContain("signed-secret");
    expect(JSON.stringify(photo?.notSent)).not.toContain("storage.test");
  });
});

describe("kept folder moved", () => {
  it("Given the app's documents folder moved after the photo was saved (app update or restore), when a round runs, then the photo is sent from the new folder and its file there deleted", async () => {
    const storage = memoryStorage();
    const { phone: before } = fakePhone(ANN, `file:///var/app-1/Documents/photos/${ANN}/`);
    await keptPhoto(createActionQueue(storage, ANN), before);
    const moved = `file:///var/app-2/Documents/photos/${ANN}/${PHOTO}.jpg`;
    const { phone, device } = fakePhone(ANN, `file:///var/app-2/Documents/photos/${ANN}/`);
    phone.files.set(moved, plainJpeg());
    const files = fakeFiles();
    const queue = createActionQueue(storage, ANN);
    const rounds = createActionRounds(queue, closeSenders(files.calls), () => true, {
      ...files.photo,
      device,
    });

    await rounds.run();

    expect(phone.puts.map((p) => p.uri)).toEqual([moved]);
    expect(files.calls).toEqual([`start:${PHOTO}`, `finish:${PHOTO}`]);
    expect(await queue.list()).toEqual([]);
    expect(phone.files.has(moved)).toBe(false);
  });

  it.each([
    ["its own name", `file:///var/app-1/Documents/photos/${ANN}/${PHOTO}.jpg`, [`${PHOTO}.jpg`]],
    ["another name", "file:///var/app-1/Documents/photos/olive/report.jpg", []],
    ["a step up", `file:///var/app-1/Documents/${PHOTO}.jpg/../secret.jpg`, []],
  ])(
    "Given an entry saved with a whole file uri (an older build) ending in %s, when the list is read, then only an own `<id>.jpg` name is kept",
    async (_, fileUri, names) => {
      const storage = memoryStorage();
      const { body } = await keptPhoto(createActionQueue(storage, ANN), fakePhone().phone);
      const { fileName: _name, ...rest } = body;
      const entry = JSON.parse(storage.values.get(`${QUEUE_KEY_PREFIX}.${ANN}`) ?? "[]")[0];
      storage.values.set(
        `${QUEUE_KEY_PREFIX}.${ANN}`,
        JSON.stringify([{ ...entry, body: { ...rest, fileUri } }]),
      );

      const list = await createActionQueue(storage, ANN).list();

      expect(list.map((s) => (s.kind === "photo" ? s.body.fileName : s.kind))).toEqual(names);
    },
  );
});

describe("waits too long", () => {
  it("Given a photo answers wait round after round, when it reached the cap, then it is marked not sent with `photo_stuck`, its kept file stays and its job's close is sent", async () => {
    const { storage, queue, phone, device, files } = setup({
      start: () => fail("storage_unavailable", 503),
    });
    const { fileUri } = await keptPhoto(queue, phone);
    await queue.save(closeEntry("close-1", JOB, 2));
    const roundsFor = () =>
      createActionRounds(createActionQueue(storage, ANN), closeSenders(files.calls), () => true, {
        ...files.photo,
        device,
      });

    // Every round on a new list, as after an app restart: the count is saved, not in memory.
    for (let i = 1; i < MAX_PHOTO_WAITS; i++) await roundsFor().run();
    const between = await createActionQueue(storage, ANN).list();
    await roundsFor().run();

    expect(between.map((s) => [s.key, s.notSent])).toEqual([
      [PHOTO, null],
      ["close-1", null],
    ]);
    expect(files.calls.filter((c) => c.startsWith("start:"))).toHaveLength(MAX_PHOTO_WAITS);
    expect(files.calls.at(-1)).toBe("close:close-1");
    const after = await createActionQueue(storage, ANN).list();
    expect(after.map((s) => [s.key, s.notSent?.code])).toEqual([[PHOTO, "photo_stuck"]]);
    expect(phone.files.has(fileUri)).toBe(true);
  });
});

// Spec: agent-os/specs/2026-12-26-1000-late-answers-after-log-out (B697)
describe("the person leaves during a photo's send", () => {
  it("Given a round, when a photo's answer is dropped, then the round stops, and the photo waits and is not marked as refused", async () => {
    const { queue, phone, files, rounds } = setup({ start: () => fail("session_ended", 0) });
    await keptPhoto(queue, phone);
    await queue.save(closeEntry("close-1", JOB_2, 2));

    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`]);
    expect((await queue.list()).map((s) => [s.key, s.notSent])).toEqual([
      [PHOTO, null],
      ["close-1", null],
    ]);
  });

  it("Given a photo whose file is being uploaded, when its person leaves, then no finish is sent and the photo waits", async () => {
    const { queue, phone, device, files } = setup();
    const { fileUri } = await keptPhoto(queue, phone);
    let isOwner = true;
    const put: typeof device.put = async (...args) => {
      isOwner = false;
      return device.put(...args);
    };
    const parts = { ...files.photo, device: { ...device, put } };

    await createActionRounds(queue, closeSenders(files.calls), () => isOwner, parts).run();

    expect(phone.puts).toHaveLength(1);
    expect(files.calls).toEqual([`start:${PHOTO}`]);
    const [saved] = await queue.list();
    expect(saved).toMatchObject({ key: PHOTO, notSent: null });
    expect(phone.files.has(fileUri)).toBe(true);
  });
});

describe("upload and retry", () => {
  it("Given a waiting photo and network, when a round runs, then start is asked with its id, kind, type, size and hash, the file is PUT to the link as `image/jpeg`, finish is asked, the photo leaves the list and its kept file is deleted", async () => {
    const { queue, phone, files, rounds } = setup();
    const { fileUri, body } = await keptPhoto(queue, phone);

    await rounds.run();

    expect(files.starts).toEqual([
      {
        id: PHOTO,
        businessId: BUSINESS,
        jobId: JOB,
        kind: "photo",
        mimeType: "image/jpeg",
        sizeBytes: body.sizeBytes,
        sha256: body.sha256,
        // The list is Ann's, so it adds her id (B577).
        techId: ANN,
      },
    ]);
    expect(phone.puts).toEqual([
      {
        url: `https://storage.test/upload/${PHOTO}?token=signed-secret-1`,
        uri: fileUri,
        mimeType: "image/jpeg",
      },
    ]);
    expect(files.calls).toEqual([`start:${PHOTO}`, `finish:${PHOTO}`]);
    expect(await queue.list()).toEqual([]);
    expect(phone.files.has(fileUri)).toBe(false);
  });

  it("Given no network, when a round sends a photo, then the round stops and the photo waits", async () => {
    const { queue, phone, files, rounds } = setup({
      start: () => fail("service_unavailable", 503),
    });
    const { fileUri } = await keptPhoto(queue, phone);
    await queue.save(closeEntry("close-2", JOB_2));

    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`]);
    expect(phone.puts).toEqual([]);
    const list = await queue.list();
    expect(list.map((s) => [s.key, s.notSent])).toEqual([
      [PHOTO, null],
      ["close-2", null],
    ]);
    expect(phone.files.has(fileUri)).toBe(true);
  });

  it.each(["not_signed_in", "token_invalid"])(
    "Given the API answers 401 `%s`, when a round sends a photo, then the round stops and the photo waits",
    async (code) => {
      const { queue, phone, files, rounds } = setup({ start: () => fail(code, 401) });
      await keptPhoto(queue, phone);
      await queue.save(closeEntry("close-1", JOB_2, 2));

      await rounds.run();

      expect(files.calls).toEqual([`start:${PHOTO}`]);
      expect((await queue.list()).map((s) => [s.key, s.notSent])).toEqual([
        [PHOTO, null],
        ["close-1", null],
      ]);
    },
  );

  it("Given start answers 503 `storage_unavailable`, when a round sends a photo, then it waits for the next round and is not marked not sent", async () => {
    let answer: StartAnswer | undefined = fail("storage_unavailable", 503);
    const { queue, phone, files, rounds } = setup({ start: () => answer });
    await keptPhoto(queue, phone);

    await rounds.run();
    const between = await queue.list();
    answer = undefined;
    await rounds.run();

    expect(between.map((s) => [s.key, s.notSent])).toEqual([[PHOTO, null]]);
    expect(files.calls).toEqual([`start:${PHOTO}`, `start:${PHOTO}`, `finish:${PHOTO}`]);
    expect(await queue.list()).toEqual([]);
  });

  it.each<[string, PutAnswer]>([
    ["can't reach Storage", { kind: "unreachable" }],
    ["answers 5xx", { kind: "unreachable" }],
  ])(
    "Given the PUT can't reach Storage or Storage answers 5xx, when a round sends a photo, then it waits, and the next round asks a fresh link with the same id (%s)",
    async (_, putAnswer) => {
      const { queue, phone, files, rounds } = setup();
      const { fileUri } = await keptPhoto(queue, phone);
      phone.putAnswers.push(putAnswer);

      await rounds.run();
      const between = await queue.list();
      await rounds.run();

      expect(between.map((s) => [s.key, s.notSent])).toEqual([[PHOTO, null]]);
      expect(files.starts.map((s) => s.id)).toEqual([PHOTO, PHOTO]);
      expect(phone.puts.map((p) => p.url)).toEqual([
        `https://storage.test/upload/${PHOTO}?token=signed-secret-1`,
        `https://storage.test/upload/${PHOTO}?token=signed-secret-2`,
      ]);
      expect(files.calls).toEqual([`start:${PHOTO}`, `start:${PHOTO}`, `finish:${PHOTO}`]);
      expect(await queue.list()).toEqual([]);
      expect(phone.files.has(fileUri)).toBe(false);
    },
  );

  it("Given Storage answers 409 to the PUT, when a round sends a photo, then finish is asked and a finished answer removes the photo", async () => {
    const { queue, phone, files, rounds } = setup();
    const { fileUri } = await keptPhoto(queue, phone);
    phone.putAnswers.push({ kind: "already_there" });

    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`, `finish:${PHOTO}`]);
    expect(await queue.list()).toEqual([]);
    expect(phone.files.has(fileUri)).toBe(false);
  });

  it("Given start answers 409 `attachment_id_taken`, when a round sends a photo, then finish is asked and a finished answer removes the photo", async () => {
    const { queue, phone, files, rounds } = setup({
      start: () => fail("attachment_id_taken", 409),
    });
    const { fileUri } = await keptPhoto(queue, phone);

    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`, `finish:${PHOTO}`]);
    expect(phone.puts).toEqual([]);
    expect(await queue.list()).toEqual([]);
    expect(phone.files.has(fileUri)).toBe(false);
  });

  it("Given finish answers 409 `file_missing`, when a round sends a photo, then it waits and the next round uploads it again", async () => {
    let answer: FinishAnswer | undefined = fail("file_missing", 409);
    const { queue, phone, files, rounds } = setup({ finish: () => answer });
    await keptPhoto(queue, phone);

    await rounds.run();
    const between = await queue.list();
    answer = undefined;
    await rounds.run();

    expect(between.map((s) => [s.key, s.notSent])).toEqual([[PHOTO, null]]);
    expect(phone.puts).toHaveLength(2);
    expect(files.calls).toEqual([
      `start:${PHOTO}`,
      `finish:${PHOTO}`,
      `start:${PHOTO}`,
      `finish:${PHOTO}`,
    ]);
    expect(await queue.list()).toEqual([]);
  });

  it("Given the kept file is gone, when a round sends a photo, then it is marked not sent with `photo_missing` and no call is made", async () => {
    const { queue, phone, files, rounds } = setup();
    const { fileUri } = await keptPhoto(queue, phone);
    phone.files.delete(fileUri);

    await rounds.run();

    expect(files.calls).toEqual([]);
    expect(phone.puts).toEqual([]);
    const [photo] = await queue.list();
    expect(photo?.key).toBe(PHOTO);
    expect(photo?.notSent?.code).toBe("photo_missing");
  });

  it("Given Storage refuses the PUT (a 4xx other than 400, 403 or 409), when a round sends a photo, then it is marked not sent with `upload_refused`, finish is not asked and its kept file stays", async () => {
    const { queue, phone, files, rounds } = setup();
    const { fileUri } = await keptPhoto(queue, phone);
    phone.putAnswers.push({ kind: "refused", status: 413 });

    await rounds.run();
    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`]);
    const [photo] = await queue.list();
    expect(photo?.key).toBe(PHOTO);
    expect(photo?.notSent?.code).toBe("upload_refused");
    expect(phone.files.has(fileUri)).toBe(true);
  });

  it("Given a saved photo whose file is outside the person's kept-photos folder, when a round sends it, then it is marked not sent with `photo_not_kept`, no call is made and the file is not touched", async () => {
    const { queue, phone, device, files, rounds } = setup();
    const { body } = await keptPhoto(queue, phone);
    const outside = "file:///document/photos/olive/report.jpg";
    phone.files.set(outside, plainJpeg());
    await queue.save({
      kind: "photo",
      key: PHOTO,
      businessId: BUSINESS,
      jobId: JOB,
      body: { ...body, fileName: "../olive/report.jpg" },
      savedAt: 1,
    });

    await rounds.run();
    const [photo] = await queue.list();
    if (!photo) throw new Error("no saved photo");
    await dismissAction(queue, device, photo);

    expect(files.calls).toEqual([]);
    expect(phone.puts).toEqual([]);
    expect(photo.notSent?.code).toBe("photo_not_kept");
    expect(await queue.list()).toEqual([]);
    expect(phone.removed).toEqual([]);
    expect(phone.files.has(outside)).toBe(true);
  });

  it("Given a photo was sent and its answer was lost, when it is sent again, then exactly one finished file is left (same id) and it leaves the list once", async () => {
    let lost = true;
    const storage = memoryStorage();
    const queue = createActionQueue(storage, ANN);
    let removes = 0;
    const counted = {
      ...queue,
      remove: (key: string) => {
        removes += 1;
        return queue.remove(key);
      },
    };
    const { phone, device } = fakePhone();
    const files = fakeFiles();
    const finish = async (ask: { attachmentId: string; businessId: string }) => {
      const answer = await files.photo.finish(ask);
      if (!lost) return answer;
      // The API finished it, but the answer never reached the phone.
      lost = false;
      return fail("service_unavailable", 503);
    };
    const rounds = createActionRounds(counted, closeSenders(files.calls), () => true, {
      ...files.photo,
      finish,
      device,
    });
    await keptPhoto(queue, phone);

    await rounds.run();
    const between = await queue.list();
    await rounds.run();
    await rounds.run();

    expect(between.map((s) => s.key)).toEqual([PHOTO]);
    expect([...files.rows.entries()].filter(([, row]) => row.finished).map(([id]) => id)).toEqual([
      PHOTO,
    ]);
    expect(files.rows.size).toBe(1);
    expect(removes).toBe(1);
    expect(await queue.list()).toEqual([]);
  });

  it("Given a photo saved before a close of the same job, when a round runs, then the photo is sent before the close", async () => {
    const { queue, phone, files, rounds } = setup();
    await keptPhoto(queue, phone, { savedAt: 1 });
    await queue.save(closeEntry("close-1", JOB, 2));

    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`, `finish:${PHOTO}`, "close:close-1"]);
    expect(await queue.list()).toEqual([]);
  });

  it("Given a photo of a job still waits after a round's send, when the round goes on, then that job's later close waits too and another job's close is sent", async () => {
    const { queue, phone, files, rounds } = setup({
      start: () => fail("storage_unavailable", 503),
    });
    await keptPhoto(queue, phone, { savedAt: 1 });
    await queue.save(closeEntry("close-1", JOB, 2));
    await queue.save(closeEntry("close-2", JOB_2, 3));

    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`, "close:close-2"]);
    expect((await queue.list()).map((s) => [s.key, s.notSent])).toEqual([
      [PHOTO, null],
      ["close-1", null],
    ]);
  });

  it("Given a photo marked not sent, when the round goes on, then its job's later close is sent", async () => {
    const { storage, queue, phone, files, rounds } = setup();
    await keptPhoto(queue, phone, { savedAt: 1 });
    await queue.markNotSent(PHOTO, { code: "not_found", message: "not_found" });
    await queue.save(closeEntry("close-1", JOB, 2));

    await rounds.run();

    expect(files.calls).toEqual(["close:close-1"]);
    expect((await queue.list()).map((s) => s.key)).toEqual([PHOTO]);
    const again = await createActionQueue(storage, ANN).list();
    expect(again.map((s) => [s.key, s.notSent?.code])).toEqual([[PHOTO, "not_found"]]);
  });

  it("Given a photo marked not sent, when the person dismisses it, then it leaves the list and its kept file is deleted", async () => {
    const { queue, phone, device } = setup();
    const { fileUri } = await keptPhoto(queue, phone);
    await keptPhoto(queue, phone, { key: PHOTO_2, savedAt: 2 });
    await queue.markNotSent(PHOTO, { code: "not_found", message: "not_found" });
    const [photo] = await queue.list();
    if (!photo) throw new Error("no saved photo");

    await dismissAction(queue, device, photo);

    expect((await queue.list()).map((s) => s.key)).toEqual([PHOTO_2]);
    expect(phone.files.has(fileUri)).toBe(false);
    expect(phone.files.has(`file:///document/photos/${ANN}/${PHOTO_2}.jpg`)).toBe(true);
  });
});

// Spec: agent-os/specs/2026-12-18-2000-sign-out-warning (B243)
describe("dropped at sign out", () => {
  it('Given a photo waiting, when the person taps "Sign out and drop them", then it and its kept file leave the phone', async () => {
    const { queue, phone, device } = setup();
    const { fileUri } = await keptPhoto(queue, phone);

    await dropUnsent(queue, device);

    expect(await queue.list()).toEqual([]);
    expect(phone.removed).toEqual([fileUri]);
    expect(phone.files.has(fileUri)).toBe(false);
  });
});

describe("permissions", () => {
  it("Given start answers 404 (another tech's job, a job no longer active, or another business), when a round sends a photo, then it is marked not sent with the reason and not tried again", async () => {
    const { queue, phone, files, rounds } = setup({ start: () => fail("not_found", 404) });
    const { fileUri } = await keptPhoto(queue, phone);

    await rounds.run();
    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`]);
    expect(phone.puts).toEqual([]);
    const [photo] = await queue.list();
    expect(photo?.notSent).toEqual({ code: "not_found", message: "not_found" });
    expect(phone.files.has(fileUri)).toBe(true);
  });

  it("Given start answers 403 `permission_denied`, when a round sends a photo, then it is marked not sent with the reason", async () => {
    const { queue, phone, files, rounds } = setup({ start: () => fail("permission_denied", 403) });
    await keptPhoto(queue, phone);

    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`]);
    const [photo] = await queue.list();
    expect(photo?.notSent).toEqual({ code: "permission_denied", message: "permission_denied" });
  });

  it("Given person A saved a photo, when person B signs in on the same phone, then B's list does not hold it and a round started for A stops before sending it", async () => {
    const storage = memoryStorage();
    const annQueue = createActionQueue(storage, ANN);
    const { phone, device } = fakePhone(ANN);
    await keptPhoto(annQueue, phone);
    const files = fakeFiles();
    const annRounds = createActionRounds(annQueue, closeSenders(files.calls), () => false, {
      ...files.photo,
      device,
    });

    const oliveList = await createActionQueue(storage, OLIVE).list();
    await annRounds.run();

    expect(oliveList).toEqual([]);
    expect(files.calls).toEqual([]);
    expect(phone.puts).toEqual([]);
    expect((await annQueue.list()).map((s) => [s.key, s.notSent])).toEqual([[PHOTO, null]]);
    const annAgain = await createActionQueue(storage, ANN).list();
    expect(annAgain.map((s) => [s.key, s.notSent])).toEqual([[PHOTO, null]]);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577)
describe("a saved photo is only for the list owner's own job", () => {
  const LIST = `${QUEUE_KEY_PREFIX}.${ANN}`;

  it("Given a photo saved with no network, when it is sent later, then its body has the list owner's id as `techId`", async () => {
    const { queue, phone, files, rounds } = setup();
    await keptPhoto(queue, phone);

    await rounds.run();

    expect(files.starts.map((body) => body.techId)).toEqual([ANN]);
  });

  it.each([
    ["with no `techId` (an older build)", {}, ANN],
    ["that has a `techId`", { techId: OLIVE }, OLIVE],
  ])(
    "Given a saved photo %s, when the phone reads it, then it is sent with the right id",
    async (_, more, techId) => {
      const { storage, phone, device, files } = setup();
      const { body } = await keptPhoto(createActionQueue(storage, ANN), phone);
      const [entry] = JSON.parse(storage.values.get(LIST) ?? "[]");
      storage.values.set(LIST, JSON.stringify([{ ...entry, body: { ...body, ...more } }]));

      await createActionRounds(
        createActionQueue(storage, ANN),
        closeSenders(files.calls),
        () => true,
        { ...files.photo, device },
      ).run();

      expect(files.starts.map((sent) => sent.techId)).toEqual([techId]);
    },
  );

  it("Given a saved photo, when the API answers 409 `job_tech_changed`, then it stays as not sent, its file stays, and nothing is uploaded", async () => {
    const { queue, phone, files, rounds } = setup({ start: () => fail("job_tech_changed", 409) });
    const { fileUri } = await keptPhoto(queue, phone);

    await rounds.run();
    await rounds.run();

    expect(files.starts.map((body) => body.techId)).toEqual([ANN]);
    expect((await queue.list()).map((saved) => saved.notSent?.code)).toEqual(["job_tech_changed"]);
    expect(phone.files.has(fileUri)).toBe(true);
    expect(phone.puts).toEqual([]);
  });

  // B578: what a refused older close may not hold.
  it("Given a refused close and a photo and a newer close of the same job, when a round runs, then the photo and the newer close are sent", async () => {
    const { queue, phone, files, rounds } = setup();
    await queue.save(closeEntry("older", JOB, 1));
    await queue.markNotSent("older", { code: "illegal_status_change", message: "no" });
    await keptPhoto(queue, phone, { savedAt: 2 });
    await queue.save(closeEntry("newer", JOB, 3));

    await rounds.run();

    expect(files.calls).toEqual([`start:${PHOTO}`, `finish:${PHOTO}`, "close:newer"]);
    expect((await queue.list()).map((saved) => saved.key)).toEqual(["older"]);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B578)
describe("picture files no entry names", () => {
  const LOST = "0193b6a0-7c00-7000-8000-0000000000d9";
  const uriOf = (id: string, userId = ANN) => `file:///document/photos/${userId}/${id}.jpg`;
  const idsLeft = (phone: { files: Map<string, Uint8Array> }) =>
    [...phone.files.keys()].map((uri) => uri.slice(-40, -4)).sort();

  it("Given two kept files and an entry that names one, when the app starts, then only the other file leaves the phone", async () => {
    const { storage, queue, phone, device } = setup();
    await keptPhoto(queue, phone);
    phone.files.set(uriOf(LOST), plainJpeg());

    await tidyPhotos(createActionQueue(storage, ANN), device);

    expect(phone.removed).toEqual([uriOf(LOST)]);
    expect(idsLeft(phone)).toEqual([PHOTO]);
  });

  it("Given a photo kept after the files were listed, when the start tidies, then it stays", async () => {
    const PHOTO_3 = "0193b6a0-7c00-7000-8000-0000000000d3";
    const { queue, phone, device } = setup();
    phone.files.set(uriOf(LOST), plainJpeg());
    const keptNames = device.keptNames;
    // One photo is saved just before the files are listed, one just after. Entries read before the
    // files would miss the first.
    device.keptNames = async () => {
      await keptPhoto(queue, phone, { key: PHOTO_2 });
      const names = await keptNames();
      phone.files.set(uriOf(PHOTO_3), plainJpeg());
      return names;
    };

    await tidyPhotos(queue, device);

    expect(idsLeft(phone)).toEqual([PHOTO_2, PHOTO_3]);
  });

  it("Given one file that can't be deleted, when the phone tidies, then the others are deleted and nothing is thrown", async () => {
    const { queue, phone, device } = setup();
    for (const id of [PHOTO, PHOTO_2, LOST]) phone.files.set(uriOf(id), plainJpeg());
    const { remove } = device;
    device.remove = async (uri) => {
      if (uri === uriOf(PHOTO)) throw new Error("busy");
      await remove(uri);
    };

    await tidyPhotos(queue, device);

    expect(idsLeft(phone)).toEqual([PHOTO]);
  });

  it("Given a build without the shrinker, when the app starts or the person signs out, then nothing is tidied and nothing fails", async () => {
    const { storage, queue, phone } = setup();
    await keptPhoto(queue, phone);
    const before = storage.values.get(`${QUEUE_KEY_PREFIX}.${ANN}`);

    await tidyPhotos(queue, null);

    expect(storage.values.get(`${QUEUE_KEY_PREFIX}.${ANN}`)).toBe(before);
    expect(phone.removed).toEqual([]);
  });

  it('Given the warning, when the person taps "Sign out and drop them", then the files of the waiting and broken entries leave the phone and a refused photo\'s file stays', async () => {
    const { storage, phone, device } = setup();
    const before = createActionQueue(storage, ANN);
    await keptPhoto(before, phone, { key: PHOTO, savedAt: 1 });
    await keptPhoto(before, phone, { key: PHOTO_2, savedAt: 2 });
    await before.markNotSent(PHOTO_2, { code: "not_found", message: "gone" });
    phone.files.set(uriOf(LOST), plainJpeg());
    const list = `${QUEUE_KEY_PREFIX}.${ANN}`;
    const broken = { kind: "photo", key: LOST, body: { fileName: `${LOST}.jpg` } };
    const rows = JSON.parse(storage.values.get(list) ?? "[]");
    storage.values.set(list, JSON.stringify([...rows, broken]));
    const queue = createActionQueue(storage, ANN);

    // As the sign out does it: drop, then tidy.
    await dropUnsent(queue, device);
    await tidyPhotos(queue, device);

    expect(idsLeft(phone)).toEqual([PHOTO_2]);
  });

  it("Given Ann's kept files on the same phone, when Olive's list tidies, then Ann's files stay", async () => {
    const storage = memoryStorage();
    const { phone } = fakePhone(ANN);
    await keptPhoto(createActionQueue(storage, ANN), phone);
    phone.files.set(uriOf(LOST), plainJpeg());
    phone.files.set(uriOf(PHOTO_2, OLIVE), plainJpeg());
    const olive = fakePhone(OLIVE, undefined, phone.files);

    await tidyPhotos(createActionQueue(storage, OLIVE), olive.device);

    expect([...phone.files.keys()]).toEqual([uriOf(PHOTO), uriOf(LOST)]);
  });
});
