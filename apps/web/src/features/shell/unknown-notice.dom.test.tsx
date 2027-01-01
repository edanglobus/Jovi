// B511 acceptance, web side: the panel with a notice kind this app does not know. The answers go
// through the real client; only fetch is fake. Spec: agent-os/specs/2026-12-23-1150-unknown-notice
import { createApiClient } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";
const JOB = "0193b6a0-7c00-7000-8000-0000000000f1";
const NOW = "2026-12-23T18:00:00.000Z";
const OWNER = ["analytics.view_all", "job.view_all", "export.run"];
const id = (end: string) => `0193b6a0-7c00-7000-8000-0000000000${end}`;

const api = vi.hoisted(() => ({ items: [] as unknown[], asked: [] as string[] }));
vi.mock("../../api", () => ({
  getApi: () =>
    createApiClient({
      baseUrl: "https://api.test",
      fetch: async (url) => {
        api.asked.push(new URL(url).pathname);
        return new URL(url).pathname === "/v1/notifications"
          ? new Response(JSON.stringify({ items: api.items, nextCursor: null }))
          : new Response("{}", { status: 404 });
      },
      getAccessToken: async () => "token-1",
      onUnauthorized: () => undefined,
      newId: () => id("c3"),
    }),
}));
vi.mock("../auth", () => ({
  useBusinesses: () => ({ [A]: OWNER }),
  getWebAuth: () => ({ liveJobs: undefined }),
}));

const sentRow = (over: Record<string, unknown> = {}) => ({
  id: id("a2"),
  businessId: A,
  category: "brand_new",
  jobId: JOB,
  createdAt: NOW,
  readAt: null,
  businessName: "Rossi Locksmith",
  jobTitle: "Rekey",
  jobNumber: null,
  amountCents: null,
  exportId: null,
  addedJob: null,
  ...over,
});

let host: HTMLElement;
let root: Root;
let client: QueryClient;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

/** Mounts the shell and opens the panel with the bell. */
async function openPanel() {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <AppShell pathname="/" businesses={{ [A]: OWNER } as never}>
          <p>The page</p>
        </AppShell>
      </QueryClientProvider>,
    );
  });
  // The panel comes in its own file, so a slow machine must wait for it.
  await act(() => vi.dynamicImportSettled());
  await settle();
  const bell = document.querySelector<HTMLButtonElement>('button[aria-label="Notifications"]');
  act(() => bell?.click());
  await settle();
}

const rows = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"] li')];
/** The row's title and line, without the time. */
const wordsOf = (row: Element | undefined) =>
  [...(row?.querySelectorAll("p") ?? [])].map((one) => one.textContent);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  api.items = [];
  api.asked.length = 0;
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => true);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Web panel (B511)", () => {
  it('Given a list with an unknown kind between known ones, when the panel opens, then every row shows; the unknown one says "Something new", then its job, with its unread dot and no Download', async () => {
    api.items = [
      sentRow({ id: id("a1"), category: "job_taken" }),
      sentRow(),
      sentRow({ id: id("a3"), category: "job_stuck" }),
    ];

    await openPanel();

    expect(rows().map((row) => wordsOf(row)[0])).toEqual([
      "A tech took the job",
      "Something new",
      "On the way for an hour",
    ]);
    const unknown = rows()[1];
    expect(wordsOf(unknown)).toEqual(["Something new", "Rekey"]);
    expect(unknown?.querySelector('[aria-label="Unread"]')).not.toBeNull();
    expect(unknown?.querySelector("button")).toBeNull();
  });

  it("Given a notice of an unknown kind that has an `exportId`, when the panel shows it, then no export is read", async () => {
    api.items = [sentRow({ exportId: EXPORT })];

    await openPanel();

    expect(rows()).toHaveLength(1);
    // The shell reads other things too (the login, the businesses): only an export read is wrong.
    expect(api.asked).toContain("/v1/notifications");
    expect(api.asked.filter((path) => path.startsWith("/v1/exports"))).toEqual([]);
  });
});

describe("Permissions (B511)", () => {
  it("Given a caller who may not see the job of an unknown kind (`jobTitle` null), when the row shows on phone and web, then it says no more than that, never the raw kind or the job's id", async () => {
    api.items = [sentRow({ jobTitle: null })];

    await openPanel();

    const [row] = rows();
    expect(wordsOf(row)).toEqual(["Something new"]);
    expect(row?.innerHTML).not.toMatch(new RegExp(`brand_new|unknown|${JOB}`));
  });
});
