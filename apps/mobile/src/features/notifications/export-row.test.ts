// B302 acceptance, phone side: `export_ready` rows in the notification center, their words, and
// opening the saved file from a tap. Spec: agent-os/specs/2026-12-21-0104-phone-big-export-queue
import type { ExportWithLink, ListedNotification, SavedExport } from "@jovi/shared";
import { ApiFailure, PRODUCT_NAME, XLSX_MIME_TYPE } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  type ExportRead,
  exportOpenWords,
  exportReadOf,
  exportReadRequest,
  exportTapAction,
  inboxRows,
  openExportFile,
  tapAction,
} from "./inbox";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const NOW = new Date("2026-12-21T15:00:00.000Z");
const ZONE = "UTC";
const URL = "https://storage.example/exports/abc.xlsx?token=secret";

function note(over: Partial<ListedNotification> = {}): ListedNotification {
  return {
    id: "0193b6a0-7c00-7000-8000-0000000000d1",
    businessId: A,
    category: "export_ready",
    jobId: null,
    createdAt: "2026-12-21T10:00:00.000Z",
    readAt: null,
    businessName: "Key Pro",
    jobTitle: null,
    jobNumber: null,
    amountCents: null,
    exportId: EXPORT,
    addedJob: null,
    ...over,
  };
}

const savedExport = (over: Partial<SavedExport> = {}): SavedExport => ({
  id: EXPORT,
  businessId: A,
  state: "ready",
  jobs: 2480,
  createdAt: "2026-12-21T10:00:00.000Z",
  readyAt: "2026-12-21T10:03:00.000Z",
  expiresAt: "2026-12-28T10:03:00.000Z",
  ...over,
});

const withLink = (over: Partial<SavedExport> = {}): ExportWithLink => ({
  export: savedExport(over),
  link: over.state && over.state !== "ready" ? null : { url: URL, expiresAt: NOW.toISOString() },
});

const found = (over: Partial<SavedExport> = {}): ExportRead => ({
  kind: "found",
  export: savedExport(over),
});

const readsOf = (read: ExportRead) => new Map([[EXPORT, read]]);

function device() {
  return {
    downloadFile: vi.fn(async (_url: string, _name: string) => "file:///cache/Jovi.xlsx"),
    share: vi.fn(async (_uri: string, _mime: string) => undefined),
  };
}

const open = (
  read: () => Promise<ExportWithLink>,
  dev = device(),
  log = vi.fn((_message: string, _data: unknown) => undefined),
  remember: (read: ExportRead) => void = vi.fn(),
) => openExportFile({ exportId: EXPORT, read, remember, device: dev, timeZone: ZONE, log });

describe("export ready in Notifications", () => {
  it('PQ12. Given an export_ready row whose export is ready with 2,480 jobs, when the inbox shows, then the row reads "Your Excel file is ready" and "2,480 jobs, press to open", with its time and unread dot as other rows', () => {
    const list = [note(), note({ id: "other", category: "job_offer", jobId: JOB })];

    const { rows, unreadCount } = inboxRows(list, NOW, ZONE, readsOf(found()));

    expect(rows[0]?.title).toBe("Your Excel file is ready");
    expect(rows[0]?.subtitle).toBe("2,480 jobs, press to open");
    expect(rows[0]?.time).toBe(rows[1]?.time);
    expect(rows[0]?.unread).toBe(true);
    expect(unreadCount).toBe(2);
  });

  it("PQ13. Given an export_ready row, when its export is read, then getExport gets the row's exportId and the row's own businessId", () => {
    const row = note();

    const request = exportReadRequest(row);

    expect(request).toEqual({ params: { exportId: EXPORT }, query: { businessId: A } });
    // A row that names no export reads nothing and opens nothing on a tap.
    const noExport = note({ exportId: null });
    expect(exportReadRequest(noExport)).toBeNull();
    expect(exportTapAction(noExport, undefined)).toEqual({ markRead: true, openExport: null });
  });

  it(`PQ14. Given a ready row, when the owner taps it, then it is marked read, getExport is asked again, the file at link.url is downloaded to the cache as "${PRODUCT_NAME} · Dec 21, 2026 · 2,480 jobs.xlsx" and the share sheet opens with the Excel mime type`, async () => {
    const dev = device();
    const read = vi.fn(async () => withLink());
    const tap = exportTapAction(note(), found());

    const result = await open(read, dev);

    expect(tap).toEqual({ markRead: true, openExport: note() });
    expect(read).toHaveBeenCalledOnce();
    expect(dev.downloadFile).toHaveBeenCalledWith(
      URL,
      `${PRODUCT_NAME} · Dec 21, 2026 · 2,480 jobs.xlsx`,
    );
    expect(dev.share).toHaveBeenCalledWith("file:///cache/Jovi.xlsx", XLSX_MIME_TYPE);
    expect(result).toBe("opened");
  });

  it('PQ15. Given an export_ready row whose export is expired, when the inbox shows, then it reads "Export expired" and "Files are kept 7 days", and a tap marks it read and opens nothing', () => {
    const expired = found({ state: "expired" });

    const { rows } = inboxRows([note()], NOW, ZONE, readsOf(expired));
    const tap = exportTapAction(note(), expired);

    expect(rows[0]?.title).toBe("Export expired");
    expect(rows[0]?.subtitle).toBe("Files are kept 7 days");
    expect(tap).toEqual({ markRead: true, openExport: null });
  });

  it.each(["not_found", "permission_denied"])(
    'PQ16. Given getExport answers %s (404 or 403) for a row, when the inbox shows, then the row reads "This file is no longer available", and a tap opens nothing',
    (code) => {
      const read = exportReadOf(new ApiFailure(code));

      const { rows } = inboxRows([note()], NOW, ZONE, readsOf(read as ExportRead));
      const tap = exportTapAction(note(), read ?? undefined);

      expect(read).toEqual({ kind: "gone" });
      expect(rows[0]?.title).toBe("This file is no longer available");
      expect(tap.openExport).toBeNull();
    },
  );

  it.each([
    ["expired", "expired", "Export expired"],
    ["building", "gone", "This file is no longer available"],
    ["failed", "gone", "This file is no longer available"],
  ] as const)(
    'PQ17. Given the tap\'s getExport answers with no link (state %s), when shown, then the row reads "Export expired" (state expired) or "This file is no longer available" (any other state), and nothing downloads',
    async (state, result, words) => {
      const dev = device();
      const reads = new Map<string, ExportRead>(readsOf(found()));
      const remember = vi.fn((read: ExportRead) => {
        reads.set(EXPORT, read);
      });

      const shown = await open(async () => withLink({ state }), dev, undefined, remember);
      const { rows } = inboxRows([note()], NOW, ZONE, reads);

      expect(shown).toBe(result);
      expect(exportOpenWords(shown)).toBe(words);
      expect(rows[0]?.title).toBe(words);
      expect(exportTapAction(note(), reads.get(EXPORT)).openExport).toBeNull();
      expect(dev.downloadFile).not.toHaveBeenCalled();
      expect(dev.share).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["getExport answers 503 storage_unavailable", "storage_unavailable", false],
    ["the phone is offline", "service_unavailable", false],
    ["the download fails", null, true],
  ] as const)(
    'PQ18. Given %s, when shown, then "We couldn\'t get the file. Try again." shows once and a new tap tries again',
    async (_, code, downloadFails) => {
      const dev = device();
      if (downloadFails) dev.downloadFile.mockRejectedValue(new Error("download failed"));
      const read = vi.fn(async () => {
        if (code !== null) throw new ApiFailure(code);
        return withLink();
      });

      const first = await open(read, dev);
      const second = await open(read, dev);

      expect(first).toBe("failed");
      expect(exportOpenWords(first)).toBe("We couldn't get the file. Try again.");
      expect(second).toBe("failed");
      expect(read).toHaveBeenCalledTimes(2);
      expect(dev.share).not.toHaveBeenCalled();
    },
  );

  it('PQ19. Given the row\'s export read has not answered or failed, when the inbox shows, then the row reads "Your Excel file is ready" and, for a person in several, the business name, and a tap still tries to open the file', () => {
    const failedRead = exportReadOf(new ApiFailure("internal_error"));

    const { rows } = inboxRows([note()], NOW, ZONE, new Map(), true);
    const inOne = inboxRows([note()], NOW, ZONE, new Map()).rows;
    const tap = exportTapAction(note(), undefined);

    expect(failedRead).toBeNull();
    expect(rows[0]?.title).toBe("Your Excel file is ready");
    expect(rows[0]?.subtitle).toBe("Key Pro");
    expect(inOne[0]?.subtitle).toBe("");
    expect(tap).toEqual({ markRead: true, openExport: note() });
  });

  it("PQ20. Given a download fails, when it is logged, then the log has a fixed message and the export id only, never the link", async () => {
    const dev = device();
    dev.downloadFile.mockRejectedValue(new Error(`failed ${URL}`));
    const log = vi.fn((_message: string, _data: unknown) => undefined);

    await open(async () => withLink(), dev, log);

    expect(log).toHaveBeenCalledOnce();
    const [message, data] = log.mock.calls[0] ?? [];
    expect(message).toBe("export download failed");
    expect(data).toEqual({ exportId: EXPORT, error: "Error" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("storage.example");
  });

  it("PQ21. Given rows of other categories, when the inbox shows, then they read and tap as before (B74 unchanged)", () => {
    const offer = note({ category: "job_offer", jobId: JOB, jobTitle: "Lockout", exportId: null });

    const withReads = inboxRows([offer], NOW, ZONE, readsOf(found()));
    const before = inboxRows([offer], NOW, ZONE);

    expect(withReads).toEqual(before);
    expect(exportReadRequest(offer)).toBeNull();
    expect(tapAction(offer)).toEqual({
      markRead: true,
      open: { pathname: "/offer/[jobId]", params: { jobId: JOB, businessId: A } },
    });
  });
});

describe("permissions", () => {
  it("PQ22. Given a person in business A and an export_ready row of business B, when its export is read, then the businessId sent is B's (the row's), never the active business", () => {
    const row = note({ businessId: B, businessName: "Other Locks" });

    const request = exportReadRequest(row);

    expect(request?.query.businessId).toBe(B);
    expect(request?.query.businessId).not.toBe(A);
  });

  it("PQ24. Given another person's or business's export id, when getExport answers 404, then no link is used and the row reads \"This file is no longer available\"", async () => {
    const dev = device();

    const shown = await open(() => Promise.reject(new ApiFailure("not_found")), dev);
    const { rows } = inboxRows([note()], NOW, ZONE, readsOf({ kind: "gone" }));

    expect(shown).toBe("gone");
    expect(exportOpenWords(shown)).toBe("This file is no longer available");
    expect(rows[0]?.title).toBe("This file is no longer available");
    expect(dev.downloadFile).not.toHaveBeenCalled();
  });
});
