// Spec: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out (Answers still on their way). The
// export hook on the real API client, session and download, with a stubbed fetch (no network).
import { XLSX_MIME_TYPE } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { A, CODE, CONFIGURED, loadPage, stubBrowser } from "../../../test/auth.fake";
import type { useExport as UseExport } from "./hooks/use-export";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Hands the page's export state to the test. */
function Probe({
  useExport,
  show,
}: {
  useExport: typeof UseExport;
  show: (shown: ReturnType<typeof UseExport>) => void;
}) {
  show(
    useExport(A, true, {
      body: { businessId: A, month: "2026-11", with: "2026-10" },
      fileName: (jobs) => `${jobs} jobs.xlsx`,
    }),
  );
  return null;
}

/** A signed-in owner whose export was pressed and is on its way until `release`. */
async function exporting() {
  const { fetch } = stubBrowser();
  const other = fetch.getMockImplementation();
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let asked = 0;
  fetch.mockImplementation(async (input, init) => {
    if (String(input).endsWith("/v1/exports/compare")) {
      asked += 1;
      await held;
      const answer = {
        fileBase64: "eGxzeA==",
        mimeType: XLSX_MIME_TYPE,
        month: "2026-11",
        with: "2026-10",
        jobs: 142,
        totals: [],
      };
      return new Response(JSON.stringify(answer), { status: 200 });
    }
    if (!other) throw new Error("No fetch to fall back to");
    return other(input, init);
  });
  const files = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:file");
  const clicks = vi.spyOn(HTMLAnchorElement.prototype, "click").mockReturnValue(undefined);
  const { auth } = await loadPage(CONFIGURED);
  const { authClient, sessionStore } = auth.getWebAuth();
  await sessionStore.start();
  await authClient.verifyCode("+15552140198" as never, CODE);
  // Imported after loadPage, so the hook shares its session.
  const { useExport } = await import("./hooks/use-export");
  let shown: ReturnType<typeof UseExport> | undefined;
  const show = (next: typeof shown) => {
    shown = next;
  };
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe useExport={useExport} show={show} />
      </QueryClientProvider>,
    ),
  );
  await act(async () => shown?.onExport());
  await vi.waitFor(() => expect(asked).toBe(1));
  /** Lets the answer land and every step after it run. */
  const land = () =>
    act(async () => {
      release();
      await vi.waitFor(() =>
        expect(client.getMutationCache().getAll()[0]?.state.status).not.toBe("pending"),
      );
    });
  return { auth, sessionStore, files, clicks, land };
}

describe("export and the end of the session (B390)", () => {
  it("Given an export on its way, when the session ends before it answers, then no file is downloaded", async () => {
    const { auth, sessionStore, files, clicks, land } = await exporting();

    await act(async () => auth.logOut());
    await land();

    expect(sessionStore.state().status).toBe("signed_out");
    expect(files).not.toHaveBeenCalled();
    expect(clicks).not.toHaveBeenCalled();
  });

  it("Given an export on its way, when it answers in the same session, then the file is downloaded", async () => {
    const { files, clicks, land } = await exporting();

    await land();

    expect(files).toHaveBeenCalledTimes(1);
    expect(clicks).toHaveBeenCalledTimes(1);
  });
});
