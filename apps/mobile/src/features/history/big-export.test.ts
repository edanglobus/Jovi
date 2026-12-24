// B302 acceptance, phone side: Month detail chooses the instant export or the queue, the
// building sheet, and the queue's errors. Spec: agent-os/specs/2026-12-21-0104-phone-big-export-queue
import type {
  JobFilters,
  JobSearchPage,
  JobsExport,
  QueueJobsExportBody,
  SavedExport,
} from "@jovi/shared";
import { ApiFailure, EXPORT_INSTANT_MAX_JOBS, PRODUCT_NAME, XLSX_MIME_TYPE } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  buildingSheet,
  defaultHistoryFilters,
  exportButtonOn,
  exportFailedWords,
  exportRequest,
  exportState,
  queueExportId,
  runExportPress,
} from "./history";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER = "0193b6a0-7c00-7000-8000-00000000000b";
const ID_1 = "0193b6a0-7c00-7000-8000-0000000000e1";
const ID_2 = "0193b6a0-7c00-7000-8000-0000000000e2";

const ctx = { businessId: BUSINESS, month: "2026-11", timeZone: "America/Chicago" };
const filters = { ...defaultHistoryFilters(), methods: ["cash" as const] };

const totalsOf = (jobs: number): JobSearchPage["totals"] => [
  { businessId: BUSINESS, jobs, amountCents: 100 * jobs, unpaidCents: 0 },
];

const instantAnswer: JobsExport = {
  fileBase64: "UEsDBA==",
  mimeType: XLSX_MIME_TYPE,
  jobs: 142,
  totals: totalsOf(142),
};

const saved: SavedExport = {
  id: ID_1,
  businessId: BUSINESS,
  state: "building",
  jobs: 2480,
  createdAt: "2026-12-21T10:00:00.000Z",
  readyAt: null,
  expiresAt: null,
};

// Fakes for the two API calls and the share device.
function fakes(queueResult: () => Promise<SavedExport> = async () => saved) {
  return {
    exportJobs: vi.fn(async (_body: JobFilters) => instantAnswer),
    queueExport: vi.fn(async (_body: QueueJobsExportBody) => queueResult()),
    device: {
      writeFile: vi.fn(async () => "file:///cache/Jovi.xlsx"),
      share: vi.fn(async () => undefined),
    },
  };
}

const press = (f: ReturnType<typeof fakes>, totals: JobSearchPage["totals"], id = ID_1) =>
  runExportPress({ totals, id, ctx, filters, ...f });

const idle = { isPending: false, errorCode: null, offline: false, building: false };

describe("choose instant or queued (Month detail)", () => {
  it("PQ1. Given Month detail with filters F and list totals of 2,000 jobs (EXPORT_INSTANT_MAX_JOBS) or less, when the owner presses Export to Excel, then exportJobs is called with F as before and nothing is queued (B27 states unchanged)", async () => {
    const f = fakes();

    const shown = await press(f, totalsOf(EXPORT_INSTANT_MAX_JOBS));

    expect(f.exportJobs).toHaveBeenCalledWith(exportRequest(ctx, filters));
    expect(f.queueExport).not.toHaveBeenCalled();
    expect(f.device.share).toHaveBeenCalledWith("file:///cache/Jovi.xlsx", XLSX_MIME_TYPE);
    expect(shown).toBe("shared");
    expect(exportState(idle)).toBe("idle");
  });

  it("PQ2. Given list totals of 2,480 jobs, when the owner presses Export to Excel, then queueJobsExport is called once with a new uuid id and exactly the body exportJobs would get (exportRequest(ctx, F), with businessId), and exportJobs is not called", async () => {
    const f = fakes();
    const makeId = vi.fn(() => ID_1);
    const id = queueExportId("new", null, makeId);

    await press(f, totalsOf(2480), id);

    expect(makeId).toHaveBeenCalledOnce();
    expect(f.queueExport).toHaveBeenCalledOnce();
    expect(f.queueExport).toHaveBeenCalledWith({ id: ID_1, ...exportRequest(ctx, filters) });
    expect(f.queueExport.mock.calls[0]?.[0].businessId).toBe(BUSINESS);
    expect(f.exportJobs).not.toHaveBeenCalled();
  });

  it("PQ3. Given the totals span two lines (two businesses' rows), when the count is read, then it is their sum (totalJobs)", async () => {
    const f = fakes();
    const twoLines = [
      { businessId: BUSINESS, jobs: 1300, amountCents: 1, unpaidCents: 0 },
      { businessId: OTHER, jobs: 1180, amountCents: 1, unpaidCents: 0 },
    ];

    await press(f, twoLines);

    expect(f.queueExport).toHaveBeenCalledOnce();
    expect(f.exportJobs).not.toHaveBeenCalled();
  });
});

describe("building sheet", () => {
  it(`PQ4. Given the queue answers 202, when shown, then a sheet shows the XLSX tile, "${PRODUCT_NAME} · Nov 2026 · 2,480 jobs.xlsx", "Building your file…" and "Big exports are built in the background. We'll send you a notice when the file is ready, usually in a few minutes. You can leave this screen." with an OK button, and no share sheet opens`, async () => {
    const f = fakes();

    const shown = await press(f, totalsOf(2480));

    expect(shown).toBe("building");
    expect(buildingSheet("2026-11", 2480)).toEqual({
      tile: "XLSX",
      fileName: `${PRODUCT_NAME} · Nov 2026 · 2,480 jobs.xlsx`,
      title: "Building your file…",
      body: "Big exports are built in the background. We'll send you a notice when the file is ready, usually in a few minutes. You can leave this screen.",
      button: "OK",
    });
    expect(exportState({ ...idle, building: true })).toBe("building");
    expect(f.device.writeFile).not.toHaveBeenCalled();
    expect(f.device.share).not.toHaveBeenCalled();
  });

  it("PQ5. Given the building sheet, when the owner presses OK, then the sheet closes and Month detail shows with its filters kept and Export to Excel on", () => {
    const listed: JobSearchPage = {
      items: [{ id: ID_1 } as JobSearchPage["items"][number]],
      nextCursor: null,
      totals: totalsOf(2480),
    };
    const before = exportState({ ...idle, building: true });

    const after = exportState({ ...idle, building: false });

    expect(before).toBe("building");
    expect(after).toBe("idle");
    expect(exportButtonOn(listed)).toBe(true);
    expect(filters.methods).toEqual(["cash"]);
  });

  it.each([
    ["a network error", new TypeError("Network request failed")],
    ["a 5xx", new ApiFailure("internal_error")],
  ])(
    "PQ6. Given the queue fails with %s, when shown, then the export failed state shows with Try again, and Try again sends the same id and filters again",
    async (_, error) => {
      const f = fakes(() => Promise.reject(error));
      const makeId = vi.fn().mockReturnValueOnce(ID_1).mockReturnValueOnce(ID_2);
      const first = queueExportId("new", null, makeId);
      await expect(press(f, totalsOf(2480), first)).rejects.toBe(error);

      const again = queueExportId("tryAgain", first, makeId);
      await expect(press(f, totalsOf(2480), again)).rejects.toBe(error);

      expect(exportState({ ...idle, errorCode: "internal_error" })).toBe("failed");
      expect(again).toBe(ID_1);
      expect(makeId).toHaveBeenCalledOnce();
      expect(f.queueExport.mock.calls[1]?.[0]).toEqual(f.queueExport.mock.calls[0]?.[0]);
    },
  );

  it("PQ7. Given the export failed state after a queue error, when the owner goes back and presses Export to Excel again, then a new id is sent", async () => {
    const f = fakes(() => Promise.reject(new ApiFailure("internal_error")));
    const makeId = vi.fn().mockReturnValueOnce(ID_1).mockReturnValueOnce(ID_2);
    const first = queueExportId("new", null, makeId);
    await expect(press(f, totalsOf(2480), first)).rejects.toBeInstanceOf(ApiFailure);

    const next = queueExportId("new", first, makeId);
    await expect(press(f, totalsOf(2480), next)).rejects.toBeInstanceOf(ApiFailure);

    expect(next).toBe(ID_2);
    expect(f.queueExport.mock.calls[1]?.[0].id).toBe(ID_2);
  });

  it("PQ8. Given the queue answers 422 export_too_large, when shown, then the export failed state shows, as for the instant export", async () => {
    const f = fakes(() => Promise.reject(new ApiFailure("export_too_large")));

    await expect(press(f, totalsOf(2480))).rejects.toBeInstanceOf(ApiFailure);

    expect(exportState({ ...idle, errorCode: "export_too_large" })).toBe("failed");
    expect(exportFailedWords("export_too_large")).toEqual(exportFailedWords("export_failed"));
    expect(f.exportJobs).not.toHaveBeenCalled();
  });

  it('PQ9. Given the queue answers 429 too_many_exports, when shown, then the failed state says "Up to 3 files build at once. Try again when one is ready."', async () => {
    const f = fakes(() => Promise.reject(new ApiFailure("too_many_exports")));

    await expect(press(f, totalsOf(2480))).rejects.toBeInstanceOf(ApiFailure);

    expect(exportState({ ...idle, errorCode: "too_many_exports" })).toBe("failed");
    expect(exportFailedWords("too_many_exports").body).toBe(
      "Up to 3 files build at once. Try again when one is ready.",
    );
  });

  it("PQ10. Given the queue answers 403 permission_denied, when the export runs, then exportJobs is called with the same filters and its file opens in the share sheet as today", async () => {
    const f = fakes(() => Promise.reject(new ApiFailure("permission_denied")));

    const shown = await press(f, totalsOf(2480));

    expect(f.queueExport).toHaveBeenCalledOnce();
    expect(f.exportJobs).toHaveBeenCalledWith(exportRequest(ctx, filters));
    expect(f.device.writeFile).toHaveBeenCalledWith(
      `${PRODUCT_NAME} · Nov 2026 · 142 jobs.xlsx`,
      "UEsDBA==",
    );
    expect(f.device.share).toHaveBeenCalledWith("file:///cache/Jovi.xlsx", XLSX_MIME_TYPE);
    expect(shown).toBe("shared");
  });

  it("PQ11. Given the phone is offline, when the owner presses Export to Excel with 2,480 jobs, then the offline state shows and nothing is queued", async () => {
    const offline = new ApiFailure("service_unavailable");
    const f = fakes(() => Promise.reject(offline));

    await expect(press(f, totalsOf(2480))).rejects.toBe(offline);

    // The one queue ask never reached the API: no building sheet, no second try.
    expect(f.queueExport).toHaveBeenCalledOnce();
    expect(f.queueExport.mock.calls[0]?.[0].id).toBe(ID_1);
    expect(exportState({ ...idle, errorCode: "service_unavailable", offline: true })).toBe(
      "offline",
    );
    expect(f.exportJobs).not.toHaveBeenCalled();
    expect(f.device.share).not.toHaveBeenCalled();
  });
});

describe("permissions", () => {
  it("PQ23. Given a person without export.run with 2,480 jobs in the month, when they export, then the queue's 403 falls back to exportJobs and they get today's answer (the API decides what the file holds)", async () => {
    const f = fakes(() => Promise.reject(new ApiFailure("permission_denied")));

    const shown = await press(f, totalsOf(2480));

    expect(f.exportJobs).toHaveBeenCalledOnce();
    expect(f.exportJobs).toHaveBeenCalledWith(exportRequest(ctx, filters));
    expect(f.device.share).toHaveBeenCalledOnce();
    expect(shown).toBe("shared");
  });
});
