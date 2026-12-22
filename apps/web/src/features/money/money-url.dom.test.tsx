// Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (Money opens by URL, and what Today's Review and
// Settle up open). The money page on a small test router, with its hooks, in happy-dom. No network:
// getApi is a fake; the signed in person is a fake. Markup as in pages/money-page.dom.test.tsx.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MoneyPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";
const STRANGER = "0193b6a0-7c00-7000-8000-0000000000a9";

const api = vi.hoisted(() => ({
  calls: [] as string[],
  answers: {} as Record<string, () => unknown>,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }) => {
      api.calls.push(route.id);
      return api.answers[route.id]?.() ?? { ok: false, error: { code: "internal" } };
    },
  }),
}));
vi.mock("../auth", () => ({
  useBusinesses: () => ({ [A]: ["balance.view_own", "balance.view_all", "settlement.manage"] }),
}));

const ok = (value: unknown) => ({ ok: true, value });

let host: HTMLElement;
let root: Root;
let client: QueryClient;
let router: ReturnType<typeof makeRouter>;

function makeRouter(url: string) {
  const top = createRootRoute({ component: () => <Outlet /> });
  const money = createRoute({
    getParentRoute: () => top,
    path: "/money",
    component: MoneyPage,
  });
  return createRouter({
    routeTree: top.addChildren([money]),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
}

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

async function open(url: string) {
  router = makeRouter(url);
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  });
  await settle();
}

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const dialog = () => host.querySelector<HTMLElement>('[role="dialog"]');
const inDialog = (name: string) =>
  [...(dialog()?.querySelectorAll("button") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const confirmButton = () => inDialog("Mark as received") ?? inDialog("Mark as paid");

async function press(target: HTMLElement | undefined) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-22T16:00:00Z"));
  api.calls.length = 0;
  api.answers = {
    getCalendar: () => ok({ timeZone: "America/Chicago", from: "2026-12-22", days: 1, techs: [] }),
    listBalances: () =>
      ok({
        balances: [
          { techId: DANI, techName: "Dani", balanceCents: -31000 },
          { techId: SARA, techName: "Sara", balanceCents: 0 },
        ],
      }),
    listLedgerEntries: () => ok({ items: [], nextCursor: null }),
    listSettlements: () => ok({ items: [], nextCursor: null }),
    listFixRequests: () =>
      ok({
        items: [
          {
            id: "0193b6a0-7c00-7000-8000-000000000401",
            businessId: A,
            jobId: "0193b6a0-7c00-7000-8000-0000000003a1",
            jobNumber: 1842,
            jobTypeName: "Lockout",
            techId: DANI,
            techName: "Dani",
            reason: "wrong_price",
            note: null,
            state: "open",
            createdAt: "2026-12-21T18:00:00.000Z",
          },
        ],
        nextCursor: null,
      }),
  };
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("money opens by URL", () => {
  it("Given a question, when Review is pressed, then `/money?questions=open` opens with the questions drawer open", async () => {
    await open("/money?questions=open");

    expect(words(dialog()?.querySelector("h2"))).toBe("Question from Dani");
  });

  it("Given a balance row, when Settle up is pressed, then `/money?settle=<techId>` opens that tech's confirm step and nothing is sent", async () => {
    await open(`/money?settle=${DANI}`);

    expect(words(dialog()?.querySelector("h2"))).toBe("Dani");
    expect(confirmButton()).toBeDefined();
    expect(api.calls).not.toContain("closeSettlement");
  });

  it("Given `settle` with a tech not in the balances or even, then no confirm step opens", async () => {
    // First that a tech who owes opens, so "nothing opens" is not true by accident.
    await open(`/money?settle=${DANI}`);
    const owing = confirmButton() !== undefined;
    const others: boolean[] = [];
    for (const techId of [STRANGER, SARA]) {
      act(() => root.unmount());
      root = createRoot(host);
      await open(`/money?settle=${techId}`);
      others.push(confirmButton() !== undefined);
    }

    expect(owing).toBe(true);
    expect(others).toEqual([false, false]);
    expect(words(host)).toContain("Sara");
    expect(api.calls).not.toContain("closeSettlement");
  });

  it.each([
    ["settle", `/money?settle=${DANI}`],
    ["questions", "/money?questions=open"],
  ])(
    "Given a drawer opened by the URL (%s), when it closes, then the URL is `/money` and it does not open again",
    async (_value, url) => {
      await open(url);
      const wasOpen = dialog() !== null;

      await press(inDialog("Close"));
      await act(async () => {
        await client.invalidateQueries();
      });
      await settle();

      expect(wasOpen).toBe(true);
      expect(router.state.location.href).toBe("/money");
      expect(dialog()).toBeNull();
    },
  );
});
