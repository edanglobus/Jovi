// Spec: agent-os/specs/2026-12-21-0230-close-photo (B67: one photo when a tech closes a job,
// kept on the phone at pick, queued only at close, sent before the close)
import type { ApiResult, Attachment, JobClose } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { keptPhotoUri, type PhotoDevice, type PhotoPicker, type PutAnswer } from "../photos";
import type { CloseBody } from "./close-form";
import {
  type CloseStorage,
  createActionQueue,
  createActionRounds,
  pendingPhoto,
  QUEUE_KEY_PREFIX,
  queueSummary,
  type SavedAction,
} from "./close-outbox";

// Loaded in each test, so every line fails on its own while the new files are missing.
const closePhoto = () => import("./close-photo");
const closeOrder = () => import("./close-order");

interface NodeCrypto {
  createHash(algorithm: "sha256"): {
    update(data: Uint8Array): { digest(encoding: "hex"): string };
  };
}
const { createHash } = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:crypto") as NodeCrypto;

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS_A = "0193b6a0-7c00-7000-8000-00000000000a";
const BUSINESS_B = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const FOLDER = `file:///document/photos/${ANN}/`;
const MB = 1024 * 1024;

const closeBody: CloseBody = {
  businessId: BUSINESS_A,
  result: "done",
  amountCents: 18500,
  parts: [],
  paymentMethod: "cash",
  paidTo: "tech",
  confirmPartsAboveAmount: false,
};
const close: JobClose = {
  result: "done",
  closedAt: "2026-12-21T16:00:00.000Z",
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
// Just over the job-media limit (5 MB).
const hugeJpeg = () => {
  const head = plainJpeg().slice(0, -2);
  const bytes = new Uint8Array(head.length + 5 * MB + 3);
  bytes.set(head);
  bytes.set([0xff, 0xd9], bytes.length - 2);
  return bytes;
};

function memoryStorage(): CloseStorage {
  const values = new Map<string, string>();
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
}

/** A fake phone: files in a map, kept files and removed kept files recorded. */
function fakePhone() {
  let made = 0;
  const phone = {
    files: new Map<string, Uint8Array>(),
    kept: [] as string[],
    removed: [] as string[],
    putAnswers: [] as PutAnswer[],
    shrunkBytes: plainJpeg(),
    unreadable: false,
  };
  const device: PhotoDevice = {
    shrink: async (_uri, size) => {
      if (phone.unreadable) throw new Error("cannot read");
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
      const uri = `${FOLDER}${name}`;
      phone.files.set(uri, bytes);
      phone.kept.push(uri);
      return uri;
    },
    remove: async (uri) => {
      // Only kept files: preparePhoto always deletes its shrunk cache file (B171).
      if (uri.startsWith(FOLDER)) phone.removed.push(uri);
      phone.files.delete(uri);
    },
    keptUri: (name) => keptPhotoUri(name, FOLDER),
    keptNames: async () => {
      throw new Error("no tidy here");
    },
    exists: async (uri) => phone.files.has(uri),
    sha256: async (bytes) => createHash("sha256").update(bytes).digest("hex"),
    put: async () => phone.putAnswers.shift() ?? { kind: "ok" },
  };
  return { phone, device };
}

type PickAnswer = Awaited<ReturnType<PhotoPicker["take"]>>;

/**
 * A fake picker: each pick answers the next given answer (an Error is thrown); the source and
 * the discarded copies are recorded.
 */
function fakePicker(...answers: (PickAnswer | Error)[]) {
  const asked: ("take" | "choose")[] = [];
  const discarded: string[] = [];
  const next = async () => {
    const answer = answers.shift() ?? { kind: "canceled" };
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const picker: PhotoPicker = {
    take: async () => {
      asked.push("take");
      return next();
    },
    choose: async () => {
      asked.push("choose");
      return next();
    },
    discard: async (uri) => {
      discarded.push(uri);
    },
  };
  return { picker, asked, discarded };
}

const picked = (uri = "file:///picker/door.jpg"): PickAnswer => ({
  kind: "picked",
  uri,
  width: 4032,
  height: 3024,
});

/** Random bytes that give each new photo its own id. */
function countingBytes() {
  let n = 0;
  return (size: number) => {
    n += 1;
    return new Uint8Array(size).fill(n);
  };
}

/** B170's two routes, recorded in `calls`; `start` answers from the rule first. */
function fakeFiles(rule: () => ApiResult<never> | undefined = () => undefined) {
  const calls: string[] = [];
  const starts: { id: string; businessId: string; jobId: string }[] = [];
  const photo = {
    start: async (body: { id: string; businessId: string; jobId: string }) => {
      calls.push(`start:${body.id}`);
      starts.push(body);
      const ruled = rule();
      if (ruled) return ruled;
      return {
        ok: true as const,
        value: {
          attachmentId: body.id,
          upload: { url: `https://storage.test/upload/${body.id}?token=signed` },
        },
      };
    },
    finish: async (ask: { attachmentId: string; businessId: string }) => {
      calls.push(`finish:${ask.attachmentId}`);
      return { ok: true as const, value: { attachment: { id: ask.attachmentId } as Attachment } };
    },
  };
  return { photo, calls, starts };
}

type CloseAnswer = ApiResult<{ close: JobClose }>;

/** The list, the rounds and the close route, all recording into one `calls`. */
function setup(
  opts: {
    start?: () => ApiResult<never> | undefined;
    close?: () => CloseAnswer;
    storage?: CloseStorage;
  } = {},
) {
  const storage = opts.storage ?? memoryStorage();
  const queue = createActionQueue(storage, ANN);
  const { phone, device } = fakePhone();
  const files = fakeFiles(opts.start);
  const closeAnswer = opts.close ?? (() => ({ ok: true as const, value: { close } }));
  const closesSent: { businessId: string }[] = [];
  const roundSenders = {
    move: async () => {
      throw new Error("no move in these tests");
    },
    readJob: async () => {
      throw new Error("no move in these tests");
    },
    close: async (saved: SavedAction) => {
      files.calls.push(`close:${saved.key}`);
      closesSent.push({ businessId: saved.businessId });
      return closeAnswer();
    },
  };
  const rounds = createActionRounds(queue, roundSenders, () => true, { ...files.photo, device });
  // The screen's direct send of the close (api.call), as use-close-job does it.
  const send = async (body: CloseBody, key: string) => {
    files.calls.push(`close:${key}`);
    closesSent.push({ businessId: body.businessId });
    return closeAnswer();
  };
  const randomBytes = countingBytes();
  return { queue, storage, phone, device, files, rounds, send, randomBytes, closesSent };
}

type Setup = ReturnType<typeof setup>;

/** The tech picks a photo on the Check and close step. */
async function addPhoto(s: Setup, from: "take" | "choose" = "take", state?: unknown) {
  const { pickClosePhoto, noPhoto } = await closePhoto();
  const { picker } = fakePicker(picked());
  return pickClosePhoto((state ?? noPhoto) as Parameters<typeof pickClosePhoto>[0], from, {
    picker,
    device: s.device,
    randomBytes: s.randomBytes,
  });
}

/** The tech taps "Close job and send receipt". */
async function closeWith(s: Setup, photo: unknown, key = "close-key-1", businessId = BUSINESS_A) {
  const { sendCloseInOrder } = await closeOrder();
  return sendCloseInOrder(
    {
      key,
      businessId,
      jobId: JOB,
      body: { ...closeBody, businessId },
      photo: photo as Parameters<typeof sendCloseInOrder>[0]["photo"],
    },
    { queue: s.queue, rounds: s.rounds, send: s.send, device: s.device },
  );
}

const offline = () => fail("service_unavailable", 503);

// Spec: agent-os/specs/2026-12-26-0500-phone-owner-close (B522)
describe("whose job the photo was seen as", () => {
  it("Given an owner closes a tech's job with a photo and no network, then the photo waits with the tech's id, as the close does", async () => {
    const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
    const s = setup({ start: offline, close: offline });
    const { sendCloseInOrder } = await closeOrder();
    const photo = (await addPhoto(s)) as Parameters<typeof sendCloseInOrder>[0]["photo"];
    const body = { ...closeBody, techId: DANI };

    await sendCloseInOrder(
      { key: "close-key-1", businessId: BUSINESS_A, jobId: JOB, body, photo },
      { queue: s.queue, rounds: s.rounds, send: s.send, device: s.device },
    );

    const waiting = await s.queue.list();
    expect(waiting.map((one) => [one.kind, one.body.techId])).toEqual([
      ["photo", DANI],
      ["close", DANI],
    ]);
  });
});

describe("pick", () => {
  it("Given Check and close with no photo, when the tech opens Add a photo, then the sheet offers Take a photo and Choose from photos, and no Remove photo", async () => {
    const { sheetRows, noPhoto } = await closePhoto();

    const rows = sheetRows(noPhoto);

    expect(rows).toEqual(["take", "choose"]);
  });

  it("Given the tech takes a photo, when it is picked, then it is shrunk and kept on the phone and the step shows Photo added with its size in KB", async () => {
    const s = setup();
    const { photoLine } = await closePhoto();

    const state = await addPhoto(s, "take");

    expect(state).toMatchObject({ kind: "added", sizeBytes: plainJpeg().length });
    if (state.kind !== "added") throw new Error("not added");
    expect(s.phone.kept).toEqual([state.uri]);
    expect(s.phone.files.has(state.uri)).toBe(true);
    expect(photoLine(state.sizeBytes, false)).toBe("Press to see it, 1 KB");
  });

  it("Given the tech chooses a photo from photos, when it is picked, then it is shrunk and kept on the phone and the step shows Photo added", async () => {
    const s = setup();
    const { pickClosePhoto, noPhoto } = await closePhoto();
    const { picker, asked } = fakePicker(picked("file:///library/door.jpg"));

    const state = await pickClosePhoto(noPhoto, "choose", {
      picker,
      device: s.device,
      randomBytes: s.randomBytes,
    });

    expect(asked).toEqual(["choose"]);
    expect(state.kind).toBe("added");
    expect(s.phone.kept).toHaveLength(1);
  });

  it("Given a photo is picked, when it is kept, then nothing is added to the action list yet", async () => {
    const s = setup();

    await addPhoto(s);

    expect(await s.queue.list()).toEqual([]);
  });

  it("Given the tech cancels the camera or the photo list, when it closes, then the step stays as it was", async () => {
    const s = setup();
    const { pickClosePhoto } = await closePhoto();
    const added = await addPhoto(s);
    const { picker } = fakePicker({ kind: "canceled" }, { kind: "canceled" });
    const deps = { picker, device: s.device, randomBytes: s.randomBytes };

    const afterCamera = await pickClosePhoto(added, "take", deps);
    const afterList = await pickClosePhoto(added, "choose", deps);

    expect(afterCamera).toEqual(added);
    expect(afterList).toEqual(added);
    expect(s.phone.removed).toEqual([]);
  });

  it("Given camera or photo access is refused, when the tech picks, then the step shows `photo_no_permission` and the job can still close without a photo", async () => {
    const s = setup();
    const { pickClosePhoto, noPhoto } = await closePhoto();
    const { picker } = fakePicker({ kind: "no_permission" });

    const state = await pickClosePhoto(noPhoto, "take", {
      picker,
      device: s.device,
      randomBytes: s.randomBytes,
    });
    const outcome = await closeWith(s, null);

    expect(state).toEqual({ kind: "failed", code: "photo_no_permission" });
    expect(outcome).toMatchObject({ kind: "closed" });
  });

  it("Given a build without the photo picker, when the tech picks, then the step shows `photo_needs_update`", async () => {
    const s = setup();
    const { pickClosePhoto, noPhoto } = await closePhoto();

    const state = await pickClosePhoto(noPhoto, "take", {
      picker: null,
      device: s.device,
      randomBytes: s.randomBytes,
    });

    expect(state).toEqual({ kind: "failed", code: "photo_needs_update" });
  });

  it("Given the picked photo is too big or can't be read, when it is prepared, then the step shows `photo_too_big` or `photo_unreadable` and nothing is kept", async () => {
    const s = setup();
    s.phone.shrunkBytes = hugeJpeg();
    const big = await addPhoto(s);
    s.phone.unreadable = true;

    const unreadable = await addPhoto(s);

    expect(big).toEqual({ kind: "failed", code: "photo_too_big" });
    expect(unreadable).toEqual({ kind: "failed", code: "photo_unreadable" });
    expect(s.phone.kept).toEqual([]);
  });

  it("Given a photo is picked, when it is kept or can't be kept, then the picker's copy is deleted (it may hold the place it was taken)", async () => {
    const s = setup();
    const { pickClosePhoto, noPhoto } = await closePhoto();
    const { picker, discarded } = fakePicker(
      picked("file:///cache/ImagePicker/a.jpg"),
      picked("file:///cache/ImagePicker/b.jpg"),
    );
    const deps = { picker, device: s.device, randomBytes: s.randomBytes };

    const kept = await pickClosePhoto(noPhoto, "take", deps);
    s.phone.unreadable = true;
    const notKept = await pickClosePhoto(kept, "choose", deps);

    expect(kept.kind).toBe("added");
    expect(notKept).toEqual({ kind: "failed", code: "photo_unreadable" });
    expect(discarded).toEqual([
      "file:///cache/ImagePicker/a.jpg",
      "file:///cache/ImagePicker/b.jpg",
    ]);
  });

  it("Given the camera or the photo list fails, when the tech picks, then the step shows `photo_unreadable` and the old kept file is deleted", async () => {
    const s = setup();
    const { pickClosePhoto } = await closePhoto();
    const added = await addPhoto(s);
    if (added.kind !== "added") throw new Error("not added");
    const { picker } = fakePicker(new Error("camera failed"));

    const state = await pickClosePhoto(added, "take", {
      picker,
      device: s.device,
      randomBytes: s.randomBytes,
    });

    expect(state).toEqual({ kind: "failed", code: "photo_unreadable" });
    expect(s.phone.files.has(added.uri)).toBe(false);
  });

  it('Given a kept photo of 194,560 bytes, when its line is shown, then it reads "Press to see it, 190 KB"', async () => {
    const { photoLine } = await closePhoto();

    const line = photoLine(194_560, false);

    expect(line).toBe("Press to see it, 190 KB");
  });
});

describe("one photo per close", () => {
  it("Given a photo was added, when the tech opens Change, then the sheet also offers Remove photo", async () => {
    const s = setup();
    const { sheetRows } = await closePhoto();
    const added = await addPhoto(s);

    const rows = sheetRows(added);

    expect(rows).toEqual(["take", "choose", "remove"]);
  });

  it("Given a photo was added, when the tech picks another, then the new photo replaces it and the old kept file is deleted", async () => {
    const s = setup();
    const first = await addPhoto(s);
    if (first.kind !== "added") throw new Error("not added");

    const second = await addPhoto(s, "choose", first);

    if (second.kind !== "added") throw new Error("not added");
    expect(second.attachmentId).not.toBe(first.attachmentId);
    expect(s.phone.removed).toContain(first.uri);
    expect(s.phone.files.has(first.uri)).toBe(false);
    expect(s.phone.files.has(second.uri)).toBe(true);
  });

  it("Given a photo was added, when the tech removes it, then the step shows Add a photo again and the kept file is deleted", async () => {
    const s = setup();
    const { removeClosePhoto, noPhoto } = await closePhoto();
    const added = await addPhoto(s);
    if (added.kind !== "added") throw new Error("not added");

    const state = await removeClosePhoto(added, s.device);

    expect(state).toEqual(noPhoto);
    expect(s.phone.files.has(added.uri)).toBe(false);
  });

  it("Given a photo was added, when the tech leaves the close screen without closing, then the kept file is deleted", async () => {
    const s = setup();
    const { leaveClosePhoto } = await closePhoto();
    const added = await addPhoto(s);
    if (added.kind !== "added") throw new Error("not added");

    await leaveClosePhoto(added, s.device);

    expect(s.phone.removed).toEqual([added.uri]);
    expect(await s.queue.list()).toEqual([]);
  });

  it("Given the mode is Customer canceled, when the close screen shows, then there is no Add a photo row", async () => {
    const { hasPhotoRow } = await closePhoto();

    expect(hasPhotoRow("canceled")).toBe(false);
    expect(hasPhotoRow("done")).toBe(true);
  });
});

describe("close with a photo", () => {
  it("Given a photo was added and the phone is online, when the tech closes the job, then the photo is sent before the close and the Closed summary shows", async () => {
    const s = setup();
    const added = await addPhoto(s);
    if (added.kind !== "added") throw new Error("not added");

    const outcome = await closeWith(s, added);

    expect(outcome).toEqual({ kind: "closed", close });
    expect(s.files.calls).toEqual([
      `start:${added.attachmentId}`,
      `finish:${added.attachmentId}`,
      "close:close-key-1",
    ]);
    expect(await s.queue.list()).toEqual([]);
  });

  it("Given a photo was added, when the tech closes the job, then exactly one photo is in the action list for that job, under `business_id/job_id/` by B170", async () => {
    const s = setup({ start: offline });
    const first = await addPhoto(s);
    const added = await addPhoto(s, "take", first);
    if (added.kind !== "added") throw new Error("not added");

    await closeWith(s, added);

    const photos = (await s.queue.list()).filter((a) => a.kind === "photo" && a.jobId === JOB);
    expect(photos).toHaveLength(1);
    expect(photos[0]).toMatchObject({
      key: added.attachmentId,
      body: { businessId: BUSINESS_A, jobId: JOB, attachmentId: added.attachmentId },
    });
    expect(s.files.starts.every((b) => b.businessId === BUSINESS_A && b.jobId === JOB)).toBe(true);
  });

  it("Given a photo was added and its upload can't reach Storage, when the tech closes the job, then the close is saved behind the photo and the Saved card shows", async () => {
    const s = setup();
    s.phone.putAnswers.push({ kind: "unreachable" });
    const added = await addPhoto(s);

    const outcome = await closeWith(s, added);

    expect(outcome).toEqual({ kind: "saved" });
    expect((await s.queue.list()).map((a) => a.kind)).toEqual(["photo", "close"]);
    expect(s.files.calls).not.toContain("close:close-key-1");
  });

  it("Given a photo of this job still waits in the action list, when a close is sent, then the close is saved behind it, not sent first", async () => {
    const s = setup({ start: offline });
    const added = await addPhoto(s);
    await closeWith(s, added, "close-key-1");
    await s.queue.remove("close-key-1");
    const items = await s.queue.list();

    const outcome = await closeWith(s, null, "close-key-2");

    expect(pendingPhoto(items, JOB)).toBeTruthy();
    expect(outcome).toEqual({ kind: "saved" });
    expect((await s.queue.list()).map((a) => a.kind)).toEqual(["photo", "close"]);
    expect(s.files.calls).not.toContain("close:close-key-2");
  });

  it("Given the photo is set aside as not sent, when the round ends, then the close is sent and the photo shows in OutboxBar as not sent", async () => {
    const s = setup();
    s.phone.putAnswers.push({ kind: "refused", status: 413 });
    const added = await addPhoto(s);

    const outcome = await closeWith(s, added);

    expect(outcome).toEqual({ kind: "closed", close });
    const { notSent } = queueSummary(await s.queue.list());
    expect(notSent).toHaveLength(1);
    expect(notSent[0]).toMatchObject({ kind: "photo", notSent: { code: "upload_refused" } });
  });

  it("Given no photo was added, when the tech closes the job, then the close is sent exactly as before", async () => {
    const s = setup();

    const outcome = await closeWith(s, null);

    expect(outcome).toEqual({ kind: "closed", close });
    expect(s.files.calls).toEqual(["close:close-key-1"]);
    expect(await s.queue.list()).toEqual([]);
  });
});

describe("photo lost at close", () => {
  it("Given a build without the shrinker, when the tech closes with a photo, then the answer is `photo_needs_update` with a plain message and the step shows that code", async () => {
    const s = setup();
    const { sendCloseInOrder, lostPhotoCode } = await closeOrder();
    const added = await addPhoto(s);
    if (added.kind !== "added") throw new Error("not added");

    const outcome = await sendCloseInOrder(
      { key: "close-key-1", businessId: BUSINESS_A, jobId: JOB, body: closeBody, photo: added },
      { queue: s.queue, rounds: s.rounds, send: s.send, device: null },
    );

    expect(outcome).toMatchObject({ kind: "failed", error: { code: "photo_needs_update" } });
    if (outcome.kind !== "failed") throw new Error("not failed");
    expect(outcome.error.message).not.toBe("");
    expect(lostPhotoCode(true, outcome)).toBe("photo_needs_update");
  });

  it("Given the close answer is not a photo error, or no photo was sent, when the step is told, then no photo code shows", async () => {
    const { lostPhotoCode } = await closeOrder();
    const notSaved = { kind: "failed" as const, error: { code: "photo_not_saved", message: "x" } };

    expect(lostPhotoCode(true, notSaved)).toBe("photo_not_saved");
    expect(lostPhotoCode(false, notSaved)).toBeNull();
    expect(
      lostPhotoCode(true, { kind: "failed", error: { code: "internal_error", message: "" } }),
    ).toBeNull();
    expect(lostPhotoCode(true, { kind: "saved" })).toBeNull();
  });
});

describe("offline", () => {
  it('Given a photo was added and the split preview is offline, when Check and close shows, then the card reads "Waits to upload, 190 KB" and the offline note shows', async () => {
    const { photoLine, showOfflineNote } = await closePhoto();
    const added = {
      kind: "added" as const,
      uri: `${FOLDER}x.jpg`,
      attachmentId: "x",
      sizeBytes: 194_560,
    };

    const line = photoLine(added.sizeBytes, true);
    const note = showOfflineNote(added as never, { kind: "offline" });

    expect(line).toBe("Waits to upload, 190 KB");
    expect(note).toBe(true);
  });

  it("Given no photo and the split preview is offline, when Check and close shows, then the photo offline note does not show", async () => {
    const { showOfflineNote, noPhoto } = await closePhoto();

    const note = showOfflineNote(noPhoto, { kind: "offline" });

    expect(note).toBe(false);
  });

  it("Given a close and its photo were saved offline, when the phone is back online, then a round sends the photo, then the close, each once", async () => {
    let online = false;
    const s = setup({ start: () => (online ? undefined : offline()) });
    const added = await addPhoto(s);
    if (added.kind !== "added") throw new Error("not added");
    await closeWith(s, added);
    s.files.calls.length = 0;
    online = true;

    await s.rounds.run();
    await s.rounds.run();

    expect(s.files.calls).toEqual([
      `start:${added.attachmentId}`,
      `finish:${added.attachmentId}`,
      "close:close-key-1",
    ]);
    expect(await s.queue.list()).toEqual([]);
  });
});

describe("permissions", () => {
  it("Given a photo was saved for business A, when the signed-in person switches to business B, then the photo is not sent under business B (`sameBusiness`, B171)", async () => {
    const storage = memoryStorage();
    const before = setup({ storage, start: offline });
    const added = await addPhoto(before);
    await closeWith(before, added, "close-key-1", BUSINESS_A);
    const listKey = `${QUEUE_KEY_PREFIX}.${ANN}`;
    const savedForA = JSON.parse((await storage.getItem(listKey)) ?? "[]") as SavedAction[];
    expect(savedForA.map((e) => [e.kind, e.businessId])).toEqual([
      ["photo", BUSINESS_A],
      ["close", BUSINESS_A],
    ]);
    // Business B is now picked: the saved entries are filed under B, their bodies still name A.
    const filedUnderB = savedForA.map((e) => ({ ...e, businessId: BUSINESS_B }));
    await storage.setItem(listKey, JSON.stringify(filedUnderB));

    // The app reads the list again and a round runs online.
    const after = setup({ storage });
    await after.rounds.run();

    expect(after.files.starts).toEqual([]);
    expect(after.closesSent).toEqual([]);
    expect(await after.queue.list()).toEqual([]);
  });

  it("Given the job was handed to another tech before the photo was sent, when the round sends it, then B170 answers 404 and the photo shows as not sent while the close follows its own answer", async () => {
    const s = setup({
      start: () => fail("not_found", 404),
      close: () => fail("not_found", 404),
    });
    const added = await addPhoto(s);

    const outcome = await closeWith(s, added);

    expect(outcome).toEqual({ kind: "changed" });
    const { notSent } = queueSummary(await s.queue.list());
    expect(notSent).toHaveLength(1);
    expect(notSent[0]).toMatchObject({ kind: "photo", notSent: { code: "not_found" } });
  });
});
