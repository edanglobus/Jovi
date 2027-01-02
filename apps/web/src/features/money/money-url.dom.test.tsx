// Spec: agent-os/specs/2026-12-22-2001-web-today-v4 (Money opens by URL, and what Today's Review and
// Settle up open). The money page on a small test router, with its hooks, in happy-dom. No network:
// getApi is a fake; the signed in person is a fake. Markup as in pages/money-page.dom.test.tsx.
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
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
import { moneyKey } from "./api";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a4";
const STRANGER = "0193b6a0-7c00-7000-8000-0000000000a9";

const api = vi.hoisted(() => ({
  calls: [] as string[],
  settled: [] as unknown[],
  answers: {} as Record<string, () => unknown>,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: { body?: unknown }) => {
      api.calls.push(route.id);
      if (route.id === "closeSettlement") api.settled.push(input.body);
      return api.answers[route.id]?.() ?? { ok: false, error: { code: "internal" } };
    },
  }),
}));
const OWNER = ["balance.view_own", "balance.view_all", "settlement.manage"];
const session = vi.hoisted(() => ({ actions: [] as string[] }));
vi.mock("../auth", () => ({
  useBusinesses: () => ({ [A]: session.actions }),
  useUserId: () => null,
}));

const ok = (value: unknown) => ({ ok: true, value });

const firstAsk = () => ({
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
});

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
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const inDialog = (name: string) =>
  [...(dialog()?.querySelectorAll("button") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const confirmButton = () =>
  [...(dialog()?.querySelectorAll("button") ?? [])].find((one) =>
    / paid me \$|^I paid /.test(words(one)),
  );

async function press(target: HTMLElement | undefined) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-22T16:00:00Z"));
  api.calls.length = 0;
  api.settled.length = 0;
  session.actions = OWNER;
  api.answers = {
    getCalendar: () => ok({ timeZone: "America/Chicago", from: "2026-12-22", days: 1, techs: [] }),
    listBalances: () =>
      ok({
        balances: [
          { techId: DANI, techName: "Dani", balanceCents: -31000, jobs: 6, settledAt: null },
          {
            techId: SARA,
            techName: "Sara",
            balanceCents: 0,
            jobs: 0,
            settledAt: "2026-12-19T03:00:00.000Z",
          },
        ],
      }),
    listLedgerEntries: () => ok({ items: [], nextCursor: null }),
    listSettlements: () => ok({ items: [], nextCursor: null }),
    listFixRequests: () =>
      ok({
        items: [firstAsk()],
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
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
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

  // Spec: agent-os/specs/2026-12-23-0001-settle-up-seen-amount (B441)
  it("Given `/money?settle=<techId>`, when its confirm step opens and the owner confirms, then the amount shown is the one sent", async () => {
    await open(`/money?settle=${DANI}`);
    const step = words(dialog());

    await press(confirmButton());

    expect(step).toContain("Dani owes you $310.00");
    expect(api.settled).toEqual([{ businessId: A, techId: DANI, seenBalanceCents: -31000 }]);
  });

  // Spec: agent-os/specs/2026-12-25-2330-jobs-to-settle (B670)
  it("Given `/money?tech=<techId>`, when it opens, then that tech's balance shows with no confirm step, an even tech's too, and nothing is sent", async () => {
    await open(`/money?tech=${DANI}&business=${A}`);
    const dani = words(dialog());
    const asksToConfirm = confirmButton() !== undefined;
    act(() => root.unmount());
    root = createRoot(host);
    await open(`/money?tech=${SARA}`);

    expect(dani).toContain("Dani owes you $310.00");
    expect(asksToConfirm).toBe(false);
    expect(words(dialog()?.querySelector("h2"))).toBe("Sara");
    expect(api.calls).not.toContain("closeSettlement");
  });

  it("Given `tech` with a tech not in the balances, or a link of another business, then nothing opens", async () => {
    const opened: unknown[] = [];
    for (const search of [`tech=${STRANGER}`, `tech=${DANI}&business=${OTHER}`]) {
      await open(`/money?${search}`);
      opened.push(dialog());
      act(() => root.unmount());
      root = createRoot(host);
    }

    expect(opened).toEqual([null, null]);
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
    ["even", 0],
    ["another amount", -5000],
  ])(
    "Given balances held from before (%s), when `settle` opens, then the confirm step waits for the fresh read and shows its amount",
    async (_case, heldCents) => {
      const key = [...moneyKey(A), "balances"];
      client.setQueryData(key, {
        balances: [
          { techId: DANI, techName: "Dani", balanceCents: heldCents, jobs: 1, settledAt: null },
        ],
      });
      const fresh = api.answers.listBalances?.();
      let answerNow: (value: unknown) => void = () => undefined;
      api.answers.listBalances = () =>
        new Promise((resolve) => {
          answerNow = resolve;
        });

      await open(`/money?settle=${DANI}`);
      const early = dialog();
      await act(async () => answerNow(fresh));
      await settle();

      expect(early).toBeNull();
      expect(confirmButton()).toBeDefined();
      expect(words(dialog())).toContain("$310.00");
      expect(words(dialog())).not.toContain("$50.00");
    },
  );

  it("Given questions held from before, when `questions=open` opens, then the drawer ends on the fresh ones", async () => {
    const held = { ...firstAsk(), id: STRANGER, techName: "Sara" };
    client.setQueryData([...moneyKey(A), "questions"], {
      pages: [{ items: [held], nextCursor: null }],
      pageParams: [undefined],
    });

    const fresh = api.answers.listFixRequests?.();
    let answerNow: (value: unknown) => void = () => undefined;
    api.answers.listFixRequests = () =>
      new Promise((resolve) => {
        answerNow = resolve;
      });

    await open("/money?questions=open");
    const early = words(dialog());
    await act(async () => answerNow(fresh));
    await settle();

    expect(early).not.toContain("Sara");
    expect(words(dialog()?.querySelector("h2"))).toBe("Question from Dani");
  });

  /** Everything the page needs, held from before: Dani owes $50.00 and Sara has the question. */
  const holdOld = () => {
    client.setQueryData(["businessDay", A], { timeZone: "America/Chicago", techs: [] });
    client.setQueryData([...moneyKey(A), "balances"], {
      balances: [{ techId: DANI, techName: "Dani", balanceCents: -5000, jobs: 1, settledAt: null }],
    });
    client.setQueryData([...moneyKey(A), "questions"], {
      pages: [{ items: [{ ...firstAsk(), id: STRANGER, techName: "Sara" }], nextCursor: null }],
      pageParams: [undefined],
    });
  };
  const links = [
    ["settle", `/money?settle=${DANI}`, "listBalances", "$310.00"],
    ["questions", "/money?questions=open", "listFixRequests", "Question from Dani"],
  ] as const;

  it.each(links)(
    "Given held data and a page opened offline (%s), when the connection is back, then the drawer waits for the fresh read",
    async (_value, url, route, freshWords) => {
      holdOld();
      const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      act(() => {
        window.dispatchEvent(new Event("offline"));
        onlineManager.setOnline(false);
      });
      const fresh = api.answers[route]?.();
      let answerNow: (value: unknown) => void = () => undefined;
      api.answers[route] = () =>
        new Promise((resolve) => {
          answerNow = resolve;
        });
      await open(url);
      const offline = dialog();

      // The page knows it is online before the paused read starts again.
      onLine.mockReturnValue(true);
      await act(async () => {
        window.dispatchEvent(new Event("online"));
        onlineManager.setOnline(false);
      });
      await settle();
      const paused = dialog();
      await act(async () => onlineManager.setOnline(true));
      await settle();
      const asked = api.calls.includes(route);
      const reading = dialog();
      await act(async () => answerNow(fresh));
      await settle();

      expect([offline, paused, reading]).toEqual([null, null, null]);
      expect(asked).toBe(true);
      expect(words(dialog())).toContain(freshWords);
    },
  );

  it.each(links)(
    "Given held data and a first read that fails (%s), when the tab is hidden during the retry wait, then the drawer waits until a read answers",
    async (_value, url, route, freshWords) => {
      client = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 1000 } } });
      holdOld();
      const good = api.answers[route];
      api.answers[route] = () => ({ ok: false, error: { code: "internal" } });
      await open(url);
      api.answers[route] = good as () => unknown;

      act(() => focusManager.setFocused(false));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      const hidden = dialog();
      const readsHidden = api.calls.filter((one) => one === route).length;
      act(() => focusManager.setFocused(true));
      await settle();

      expect(readsHidden).toBe(1);
      expect(hidden).toBeNull();
      expect(words(dialog())).toContain(freshWords);
    },
  );

  it.each([
    ["settle", `/money?settle=${DANI}`],
    ["questions", "/money?questions=open"],
  ])(
    "Given a URL whose business is not a uuid (%s), when it opens, then nothing opens",
    async (_value, url) => {
      await open(`${url}&business=mine`);

      expect(words(host)).toContain("Dani");
      expect(dialog()).toBeNull();
    },
  );

  it("Given no `settlement.manage`, when `/money?settle=<techId>` opens, then nothing opens and nothing is sent", async () => {
    session.actions = OWNER.filter((one) => one !== "settlement.manage");

    await open(`/money?settle=${DANI}`);

    expect(words(host)).toContain("Dani");
    expect(dialog()).toBeNull();
    expect(api.calls).not.toContain("closeSettlement");
  });

  it.each([
    ["settle", `/money?settle=${DANI}`],
    ["questions", "/money?questions=open"],
  ])(
    "Given a URL that names a business (%s), then it opens only when Money shows that business",
    async (_value, url) => {
      await open(`${url}&business=${OTHER}`);
      const other = dialog();
      const page = words(document.body);
      act(() => root.unmount());
      root = createRoot(host);

      await open(`${url}&business=${A}`);

      expect(page).toContain("Dani");
      expect(other).toBeNull();
      expect(dialog()).not.toBeNull();
    },
  );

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

  it.each([
    ["Settle up with Mike", ["Mike", true]],
    ["Open balance of Mike", ["Mike", false]],
    ["1 question from a tech", ["Question from Dani", false]],
  ])(
    "Given held balances and the fresh read still out, when the person presses %s first, then the URL's drawer never takes its place",
    async (name, opened) => {
      const owing = {
        balances: [
          { techId: DANI, techName: "Dani", balanceCents: -31000, jobs: 6, settledAt: null },
          { techId: STRANGER, techName: "Mike", balanceCents: -18000, jobs: 3, settledAt: null },
        ],
      };
      client.setQueryData([...moneyKey(A), "balances"], owing);
      let answerNow: (value: unknown) => void = () => undefined;
      api.answers.listBalances = () =>
        new Promise((resolve) => {
          answerNow = resolve;
        });
      await open(`/money?settle=${DANI}`);
      const early = dialog();
      await press(
        [...host.querySelectorAll("button")].find(
          (one) => words(one) === name || one.getAttribute("aria-label") === name,
        ),
      );
      const pressed = [words(dialog()?.querySelector("h2")), confirmButton() !== undefined];

      await act(async () => answerNow(ok(owing)));
      await settle();
      const after = [words(dialog()?.querySelector("h2")), confirmButton() !== undefined];
      await press(inDialog("Close"));

      expect(early).toBeNull();
      expect(pressed).toEqual(opened);
      expect(after).toEqual(opened);
      expect(dialog()).toBeNull();
      expect(router.state.location.href).toBe("/money");
    },
  );
});
