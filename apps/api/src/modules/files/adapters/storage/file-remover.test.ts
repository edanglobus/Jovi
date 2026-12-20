// Spec: agent-os/specs/2026-12-18-2311-storage-nightly-cleanup (B174, acceptance "Handler").
// The files.clean_storage item (application/clean-storage.ts) through the file remover, with the
// fake Storage and a small fake of the stale-files repo. Here, not in application/: it uses the
// Storage fake.
import { describe, expect, it } from "vitest";
import {
  createFakeFileStorage,
  type FakeFileStorage,
  StorageUnavailable,
} from "../../../../integrations/storage";
import type { LogFields, Logger } from "../../../../platform/logger";
import { cleanStorage } from "../../application/clean-storage";
import type { StaleFile, StaleFiles } from "../../application/ports";
import { createFileRemover } from "./file-remover";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const PHOTO = "0193b6a0-7c00-7000-8000-0000000000f1";

const item = {
  id: "0193b6a0-7c00-7000-8000-0000000001a1",
  businessId: BUSINESS,
  kind: "files.clean_storage",
  payload: {},
  tries: 1,
};
const context = () => ({ signal: new AbortController().signal });

const exportFile: StaleFile = {
  bucket: "exports",
  path: `${BUSINESS}/report-1.csv`,
  attachmentId: null,
};
const importFile: StaleFile = {
  bucket: "imports",
  path: `${BUSINESS}/sheet-1.csv`,
  attachmentId: null,
};
const deletedPhoto: StaleFile = {
  bucket: "job-media",
  path: `${BUSINESS}/${JOB}/${PHOTO}`,
  attachmentId: PHOTO,
};
const orphanPhoto: StaleFile = {
  bucket: "job-media",
  path: `${BUSINESS}/${JOB}/0193b6a0-7c00-7000-8000-0000000000f2`,
  attachmentId: null,
};

/**
 * Acts like files.stale_files and mark_files_removed over a list: an object leaves once Storage
 * removed it; a deleted attachment row leaves once it is marked (whether or not its object is
 * there). Keeps every call.
 */
function fakeStaleFiles(files: StaleFile[], storage: FakeFileStorage) {
  const marked = new Set<string>();
  const lists: { businessId: string; max: number }[] = [];
  const marks: { businessId: string; ids: string[] }[] = [];
  const removed = () =>
    new Set(
      storage.calls.flatMap((call) =>
        call.op === "remove" ? call.paths.map((path) => `${call.bucket}:${path}`) : [],
      ),
    );
  const repo: StaleFiles = {
    async list(businessId, max) {
      lists.push({ businessId, max });
      const gone = removed();
      return files
        .filter((file) =>
          file.attachmentId
            ? !marked.has(file.attachmentId)
            : !gone.has(`${file.bucket}:${file.path}`),
        )
        .slice(0, max);
    },
    async markRemoved(businessId, ids) {
      marks.push({ businessId, ids: [...ids] });
      for (const id of ids) marked.add(id);
      return ids.length;
    },
  };
  return { repo, lists, marks };
}

function captureLogger() {
  const lines: { level: string; message: string; fields: LogFields | undefined }[] = [];
  const logger: Logger = {
    debug: (message, fields) => lines.push({ level: "debug", message, fields }),
    info: (message, fields) => lines.push({ level: "info", message, fields }),
    warn: (message, fields) => lines.push({ level: "warn", message, fields }),
    error: (message, fields) => lines.push({ level: "error", message, fields }),
    fatal: (message, fields) => lines.push({ level: "fatal", message, fields }),
    child: () => logger,
  };
  return { logger, lines };
}

function setup(files: StaleFile[], afterRemove?: () => void) {
  const storage = createFakeFileStorage();
  const stale = fakeStaleFiles(files, storage);
  const { logger, lines } = captureLogger();
  const remover = createFileRemover(storage);
  const run = cleanStorage({
    staleFiles: stale.repo,
    storage: {
      async remove(input) {
        await remover.remove(input);
        afterRemove?.();
      },
    },
    logger,
  });
  const removes = () => storage.calls.flatMap((call) => (call.op === "remove" ? [call] : []));
  return { run, storage, stale, lines, removes };
}

describe("files.clean_storage item", () => {
  it("given stale files in `exports`, `imports` and `job-media`, when the `files.clean_storage` item runs, then the fake storage gets one `remove` per bucket with exactly those paths", async () => {
    const { run, removes } = setup([exportFile, importFile, deletedPhoto, orphanPhoto]);

    await run(item, context());

    const byBucket = Object.fromEntries(
      removes().map((call) => [call.bucket, [...call.paths].sort()]),
    );
    expect(removes()).toHaveLength(3);
    expect(byBucket).toEqual({
      exports: [exportFile.path],
      imports: [importFile.path],
      "job-media": [deletedPhoto.path, orphanPhoto.path].sort(),
    });
  });

  it("given a stale deleted attachment, when the item runs and `remove` succeeds, then its `file_removed_at` is set and an audit row is written", async () => {
    const { run, stale, removes } = setup([deletedPhoto]);

    await run(item, context());

    expect(removes()).toEqual([{ op: "remove", bucket: "job-media", paths: [deletedPhoto.path] }]);
    expect(stale.marks).toEqual([{ businessId: BUSINESS, ids: [PHOTO] }]);
  });

  it("given `remove` fails with `StorageUnavailable`, when the item runs, then no row is marked and the item is retried by the queue", async () => {
    const { run, storage, stale } = setup([deletedPhoto, exportFile]);
    storage.fail = "unavailable";

    const work = run(item, context());

    await expect(work).rejects.toBeInstanceOf(StorageUnavailable);
    expect(stale.marks).toEqual([]);
  });

  it("given 250 stale files, when the item runs, then `remove` is called with batches of at most 100 paths and all 250 are removed", async () => {
    const files = Array.from({ length: 250 }, (_, n) => ({
      bucket: "exports",
      path: `${BUSINESS}/report-${n}.csv`,
      attachmentId: null,
    }));
    const { run, removes } = setup(files);

    await run(item, context());

    for (const call of removes()) expect(call.paths.length).toBeLessThanOrEqual(100);
    const all = removes().flatMap((call) => call.paths);
    expect(all).toHaveLength(250);
    expect(new Set(all)).toEqual(new Set(files.map((file) => file.path)));
  });

  it("given the item already ran, when it runs again, then `remove` is not called", async () => {
    const { run, removes } = setup([exportFile, importFile, deletedPhoto, orphanPhoto]);
    await run(item, context());
    const afterFirst = removes().length;

    await run(item, context());

    expect(afterFirst).toBeGreaterThan(0);
    expect(removes()).toHaveLength(afterFirst);
  });

  it("given a business with nothing stale, when the item runs, then `remove` is not called and the item is done", async () => {
    const { run, stale, removes } = setup([]);

    const work = run(item, context());

    await expect(work).resolves.toBeUndefined();
    expect(removes()).toEqual([]);
    expect(stale.lists).toEqual([{ businessId: BUSINESS, max: 100 }]);
  });

  it("given the item runs, when it logs, then the log holds counts per bucket and no path", async () => {
    const { run, lines } = setup([exportFile, importFile, deletedPhoto, orphanPhoto]);

    await run(item, context());

    const text = JSON.stringify(lines);
    expect(text).toContain('"exports":1');
    expect(text).toContain('"imports":1');
    expect(text).toContain('"job-media":2');
    for (const file of [exportFile, importFile, deletedPhoto, orphanPhoto]) {
      expect(text).not.toContain(file.path);
    }
    expect(text).not.toContain(JOB);
  });

  it("given the `signal` aborts after the first batch, when the item runs, then it throws so the queue retries and no further `remove` is called", async () => {
    const files = Array.from({ length: 250 }, (_, n) => ({
      bucket: "exports",
      path: `${BUSINESS}/report-${n}.csv`,
      attachmentId: null,
    }));
    const controller = new AbortController();
    const { run, removes } = setup(files, () => controller.abort());

    const work = run(item, { signal: controller.signal });

    await expect(work).rejects.toThrow();
    expect(removes()).toHaveLength(1);
  });

  it("given a stale file outside `<businessId>/`, a `receipts` file with no deleted row, or a file in another bucket than `exports`, `imports`, `job-media` and `receipts`, when the item runs, then it is never passed to `remove`, not marked, and logged as skipped with no path", async () => {
    const otherBusiness = "0193b6a0-7c00-7000-8000-00000000000b";
    const foreign: StaleFile = {
      bucket: "job-media",
      path: `${otherBusiness}/${JOB}/${PHOTO}`,
      attachmentId: PHOTO,
    };
    const receipt: StaleFile = {
      bucket: "receipts",
      path: `${BUSINESS}/${JOB}/receipt-1`,
      attachmentId: null,
    };
    const unknownBucket: StaleFile = {
      bucket: "avatars",
      path: `${BUSINESS}/me.png`,
      attachmentId: null,
    };
    const { run, removes, stale, lines } = setup([foreign, receipt, unknownBucket, exportFile]);

    await run(item, context());

    expect(removes()).toEqual([{ op: "remove", bucket: "exports", paths: [exportFile.path] }]);
    expect(stale.marks).toEqual([]);
    const text = JSON.stringify(lines);
    expect(text).toContain('"skipped":3');
    for (const file of [foreign, receipt, unknownBucket]) expect(text).not.toContain(file.path);
  });

  it("given a receipt deleted more than 30 days ago with a photo, when the item runs, then its file is removed from `receipts` and its row is marked", async () => {
    const receiptId = "0193b6a0-7c00-7000-8000-0000000000e1";
    const deletedReceipt: StaleFile = {
      bucket: "receipts",
      path: `${BUSINESS}/${JOB}/${receiptId}`,
      attachmentId: receiptId,
    };
    const { run, removes, stale } = setup([deletedReceipt]);

    await run(item, context());

    expect(removes()).toEqual([{ op: "remove", bucket: "receipts", paths: [deletedReceipt.path] }]);
    expect(stale.marks).toEqual([{ businessId: BUSINESS, ids: [receiptId] }]);
  });
});
