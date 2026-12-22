// Spec: agent-os/specs/2026-12-15-1726-export-business-change (B217). The shared export hook on
// its own, one mount, every render kept: the page tests wait for the screen to settle, so a wrong
// first render on a new business would be hidden there.
import { ApiFailure, PRODUCT_NAME } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type CompareMonths, compareExportAsk } from "../compare";
import { type ExportAsk, useExport } from "./use-export";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

const api = vi.hoisted(() => ({
  exported: [] as Record<string, unknown>[],
  compared: [] as Record<string, unknown>[],
  downloaded: [] as { name: string; mimeType: string; base64: string }[],
  answer: (): Promise<unknown> => new Promise(() => undefined),
  queued: [] as Record<string, unknown>[],
}));
vi.mock("../api", () => ({
  // B303: the count read first; every list here is small, so the export runs at once as before.
  countJobs: async () => 142,
  readExport: async (body: Record<string, unknown>) => {
    api.exported.push(body);
    return api.answer();
  },
  // B312: a job list that grew past 2,000 between the count and the export goes to the queue.
  queueExport: async (body: Record<string, unknown>) => {
    api.queued.push(body);
    return {
      id: body.id,
      businessId: body.businessId,
      state: "building",
      jobs: 2480,
      createdAt: "2026-12-15T18:00:00.000Z",
      readyAt: null,
      expiresAt: null,
    };
  },
  readSavedExport: () => new Promise(() => undefined),
  // B239: the compare export's call (spec shape.md, `readCompareExport(body)`).
  readCompareExport: async (body: Record<string, unknown>) => {
    api.compared.push(body);
    return api.answer();
  },
}));
vi.mock("../../ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ui")>()),
  downloadFile: (_doc: Document, file: { name: string; mimeType: string; base64: string }) => {
    api.downloaded.push(file);
  },
}));

const askFor = (businessId: string): ExportAsk => ({
  body: {
    businessId,
    from: "2026-11-01T06:00:00.000Z",
    to: "2026-12-01T06:00:00.000Z",
    statuses: ["done", "canceled"],
  } as ExportAsk["body"],
  fileName: (jobs) => `${jobs} jobs.xlsx`,
});

type Shown = { businessId: string } & ReturnType<typeof useExport>;
let renders: Shown[] = [];
let root: Root;
let host: HTMLElement;
let client: QueryClient;

function Probe({ businessId }: { businessId: string }) {
  const shown = useExport(businessId, true, askFor(businessId));
  renders.push({ businessId, ...shown });
  return null;
}

/** Shows `businessId` on the same mount (no new mount, as the real store tells the page). */
async function show(businessId: string) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <Probe businessId={businessId} />
      </QueryClientProvider>,
    );
  });
}

/** Presses Export on the shown render and lets its answer land. */
async function press() {
  await act(async () => {
    renders.at(-1)?.onExport();
    await new Promise((done) => setTimeout(done, 0));
  });
}

const firstOn = (businessId: string) => renders.find((one) => one.businessId === businessId);

beforeEach(() => {
  renders = [];
  api.exported = [];
  api.compared = [];
  api.downloaded = [];
  api.queued = [];
  api.answer = () => new Promise(() => undefined);
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
});

describe("export hook business change on one mount", () => {
  it('Given an export for A is running, when the business in view changes to B on the same mount, then the very first render on B has no "Exporting…", no banner, and Export on', async () => {
    await show(A);
    await press();
    expect(renders.at(-1)?.exporting).toBe(true);

    await show(B);
    const first = firstOn(B);

    expect(first?.exporting).toBe(false);
    expect(first?.banner).toBeNull();
    expect(first?.canExport).toBe(true);
  });

  it("Given A's export failed while A was in view, when the business in view changes to B on the same mount, then the very first render on B has no banner and Export on", async () => {
    api.answer = async () => {
      throw new Error("export failed");
    };
    await show(A);
    await press();
    expect(renders.at(-1)?.banner).not.toBeNull();

    await show(B);
    const first = firstOn(B);

    expect(first?.banner).toBeNull();
    expect(first?.canExport).toBe(true);
  });

  it('Given an export for business A ended while A was in view, when the business changes to B and back to A, then no banner from that run shows and the button reads "Export to Excel" and is on', async () => {
    api.answer = async () => {
      throw new Error("export failed");
    };
    await show(A);
    await press();
    expect(renders.at(-1)?.banner).not.toBeNull();

    await show(B);
    await show(A);
    const back = renders.at(-1);

    expect(back?.businessId).toBe(A);
    expect(back?.banner).toBeNull();
    expect(back?.exporting).toBe(false);
    expect(back?.canExport).toBe(true);
  });
});

// Spec: agent-os/specs/2026-12-18-2130-compare-export (B239). Compare uses the same hook with the
// ask `compareExportAsk` builds: one run at a time per business, the same banners.
const NOVEMBER: CompareMonths = { month: "2026-11", with: "2025-11" };
const OCTOBER: CompareMonths = { month: "2026-11", with: "2026-10" };

/** The answer for 2026-11 vs 2025-11: 246 jobs, $31,370.00 done. */
const compareAnswer = async () => ({
  fileBase64: "UEsDBA==",
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  month: "2026-11",
  with: "2025-11",
  jobs: 246,
  totals: [{ businessId: A, jobs: 246, amountCents: 3137000 }],
});

function CompareProbe({ businessId, months }: { businessId: string; months: CompareMonths }) {
  const shown = useExport(businessId, true, compareExportAsk(businessId, months));
  renders.push({ businessId, ...shown });
  return null;
}

async function showCompare(businessId: string, months: CompareMonths = NOVEMBER) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <CompareProbe businessId={businessId} months={months} />
      </QueryClientProvider>,
    );
  });
}

async function retry() {
  await act(async () => {
    renders.at(-1)?.onRetryExport();
    await new Promise((done) => setTimeout(done, 0));
  });
}

describe("export hook with the compare ask", () => {
  it(`CE12. Given months 2026-11 and 2025-11, when Export to Excel is pressed, then \`exportCompare\` gets the business id, month 2026-11 and with 2025-11, the bytes download as "${PRODUCT_NAME} · Nov 2026 vs Nov 2025 · 246 jobs.xlsx", and the banner reads "Downloaded 246 jobs · $31,370.00"`, async () => {
    api.answer = compareAnswer;
    await showCompare(A);

    await press();

    expect(api.compared).toEqual([{ businessId: A, month: "2026-11", with: "2025-11" }]);
    expect(api.exported).toEqual([]);
    expect(api.downloaded).toEqual([
      {
        name: `${PRODUCT_NAME} · Nov 2026 vs Nov 2025 · 246 jobs.xlsx`,
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        base64: "UEsDBA==",
      },
    ]);
    expect(renders.at(-1)?.banner?.title).toBe("Downloaded 246 jobs · $31,370.00");
  });

  it('CE13. Given an export is running, when the page shows, then it is "Exporting…" and off, and a second press starts no second run', async () => {
    await showCompare(A);
    await press();

    await press();

    expect(renders.at(-1)?.exporting).toBe(true);
    expect(renders.at(-1)?.canExport).toBe(false);
    expect(api.compared).toHaveLength(1);
  });

  it('CE14. Given the export failed, when the page shows, then the "Export failed" banner shows with Try again, which asks again with the same months', async () => {
    api.answer = async () => {
      throw new ApiFailure("internal");
    };
    await showCompare(A);
    await press();
    const failed = renders.at(-1)?.banner;

    await retry();

    expect(failed).toMatchObject({ type: "error", title: "Export failed", retry: true });
    expect(api.compared).toHaveLength(2);
    expect(api.compared[1]).toEqual(api.compared[0]);
    expect(api.compared[1]).toEqual({ businessId: A, month: "2026-11", with: "2025-11" });
  });

  it('CE14. Given the export answered 422, when the page shows, then the "Too many jobs" banner shows without Try again', async () => {
    api.answer = async () => {
      throw new ApiFailure("export_too_large");
    };
    await showCompare(A);

    await press();

    expect(renders.at(-1)?.banner).toMatchObject({
      type: "error",
      title: "Too many jobs to export",
      retry: false,
    });
    expect(api.downloaded).toEqual([]);
  });

  it("CE16. Given a finished export of 2026-11 vs 2025-11, when the owner picks another month, then its banner is gone", async () => {
    api.answer = compareAnswer;
    await showCompare(A, NOVEMBER);
    await press();
    expect(renders.at(-1)?.banner).not.toBeNull();

    await showCompare(A, OCTOBER);

    expect(renders.at(-1)?.banner).toBeNull();
    expect(renders.at(-1)?.canExport).toBe(true);
  });

  it("CE24. Given A's export banner shows, when the business in view changes to B, then A's banner is gone", async () => {
    api.answer = compareAnswer;
    await showCompare(A);
    await press();
    expect(renders.at(-1)?.banner).not.toBeNull();

    await showCompare(B);
    const first = firstOn(B);

    expect(first?.banner).toBeNull();
    expect(renders.at(-1)?.banner).toBeNull();
  });
});

describe("export hook: a job list that grew past 2,000 (B312)", () => {
  it("B312 hook: given a job list counted at 2,000 or less and the export answering 422 `export_too_large`, when Export runs, then the same filters are queued with a uuid id, nothing downloads and the building banner shows", async () => {
    api.answer = async () => {
      throw new ApiFailure("export_too_large");
    };
    await show(A);

    await press();

    expect(api.exported).toHaveLength(1);
    expect(api.queued).toHaveLength(1);
    const { id, ...filters } = api.queued[0] ?? {};
    expect(String(id)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(filters).toEqual(askFor(A).body);
    expect(api.downloaded).toEqual([]);
    expect(renders.at(-1)?.banner).toMatchObject({ type: "info", retry: false });
    expect(renders.at(-1)?.building).toBe(true);
  });
});
