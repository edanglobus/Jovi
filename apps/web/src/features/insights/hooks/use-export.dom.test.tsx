// Spec: agent-os/specs/2026-12-15-1726-export-business-change (B217). The shared export hook on
// its own, one mount, every render kept: the page tests wait for the screen to settle, so a wrong
// first render on a new business would be hidden there.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type ExportAsk, useExport } from "./use-export";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

const api = vi.hoisted(() => ({
  exported: [] as Record<string, unknown>[],
  answer: (): Promise<unknown> => new Promise(() => undefined),
}));
vi.mock("../api", () => ({
  readExport: async (body: Record<string, unknown>) => {
    api.exported.push(body);
    return api.answer();
  },
}));
vi.mock("../download", () => ({ downloadFile: () => undefined }));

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
