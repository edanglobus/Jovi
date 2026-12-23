// Spec: agent-os/specs/2026-12-23-0014-web-split-bundle (While a section loads, A file that is
// gone, Permissions). The real router with its own options, the real gate and shell, on a stubbed
// fetch (no network). Two routes get a page of the test: `/calendar` is there at once, `/money` is
// `lazyPage` over a load the test answers. `location.reload` is a spy: the page never leaves.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  CODE,
  CONFIGURED,
  loadPage,
  type memoryStorage,
  OWNER_ACTIONS,
  stubBrowser,
} from "../test/auth.fake";
import { stubWindowWidth } from "../test/match-media.fake";
// First load is slow: here, not in the first test's time (B362).
import "./router";

// The whole page starts in each test, slower than a unit test on a busy machine.
vi.setConfig({ testTimeout: 20_000 });

type Page = () => React.ReactNode;
type Load = () => Promise<Record<string, unknown>>;
type LazyPageModule = { lazyPage: (load: Load, name: string) => Page };
type Tab = ReturnType<typeof memoryStorage>;

const PHONE = "+15552140198" as Parameters<
  ReturnType<typeof import("./features/auth")["getWebAuth"]>["authClient"]["verifyCode"]
>[0];
const MINUTE = 60_000;
/** Where the time of the last automatic reload is kept. */
const RELOAD_KEY = "jovi.page-reload";
/** Longest wait for a page: this machine may run other suites too. */
const PAGE_MS = 5000;
const FIRST_PAGE = "The page before";
const NEXT_PAGE = "The next page";
const ERROR = "Something went wrong";

/** What Chrome throws for a section file that is not on the server any more. */
const missingFile = () =>
  new TypeError(
    "Failed to fetch dynamically imported module: https://owner.example.com/assets/money-abc.js",
  );
const NextPage = () => <h1>{NEXT_PAGE}</h1>;
const FirstPage = () => <h1>{FIRST_PAGE}</h1>;
const BrokenPage = () => {
  throw new Error("The page itself broke");
};
const gone: Load = () => Promise.reject(missingFile());

let host: HTMLElement;
let root: Root | undefined;
let client: QueryClient;
let reload: ReturnType<typeof vi.fn<() => void>>;

const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const content = () => document.querySelector("main");
const sidebar = () => document.querySelector('nav[aria-label="Main"]');
/** The page on show: React keeps the one before in the DOM, hidden, while the next one loads. */
const shownPage = () =>
  words(
    [...(content()?.querySelectorAll<HTMLElement>("h1") ?? [])].find(
      (one) => one.style.display !== "none",
    ),
  );
const loadingLook = () => content()?.querySelector("[data-skeleton]") ?? null;
const buttonNamed = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const shows = (part: string) =>
  vi.waitFor(() => expect(words(document.body)).toContain(part), PAGE_MS);

/** A load that answers when the test says so. */
function heldLoad() {
  let arrive: () => void = () => undefined;
  let fail: () => void = () => undefined;
  const answer = new Promise<Record<string, unknown>>((resolve, reject) => {
    arrive = () => resolve({ MoneyPage: NextPage });
    fail = () => reject(missingFile());
  });
  return { load: () => answer, arrive, fail };
}

interface OpenOptions {
  load: Load;
  /** The same tab again: what a reload leaves in it stays. */
  tab?: Tab;
  at?: string;
  signedOut?: boolean;
  strict?: boolean;
}

/** Opens the app as an owner on the first page, or at a path. */
async function open({ load, tab, at = "/calendar", signedOut, strict }: OpenOptions) {
  const browser = stubBrowser({
    businesses: {
      [A]: [...OWNER_ACTIONS, "balance.view_all", "customer.view"],
    },
    ...(tab ? { tab } : {}),
  });
  const { auth } = await loadPage(CONFIGURED);
  const { authClient, sessionStore } = auth.getWebAuth();
  await sessionStore.start();
  if (!signedOut) await authClient.verifyCode(PHONE, CODE);
  // Variable paths: imported after loadPage, and a missing file fails each test on its own.
  const [routerPath, lazyPagePath] = ["./router", "./lazy-page"];
  const { router } = (await import(/* @vite-ignore */ routerPath)) as typeof import("./router");
  const { lazyPage } = (await import(/* @vite-ignore */ lazyPagePath)) as LazyPageModule;
  const asked = vi.fn(load);
  router.routesByPath["/calendar"].options.component = FirstPage;
  router.routesByPath["/money"].options.component = lazyPage(asked, "MoneyPage");
  router.update({ history: createMemoryHistory({ initialEntries: [at] }) });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const app = (
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  root = createRoot(host);
  root.render(strict ? <StrictMode>{app}</StrictMode> : app);
  if (at === "/calendar") await shows(FIRST_PAGE);
  return {
    asked,
    tab: browser.tab,
    pathname: () => router.state.location.pathname,
    toMoney: () => void router.navigate({ to: "/money" }),
  };
}

function closePage() {
  root?.unmount();
  root = undefined;
  client?.clear();
}

const tryAgainShows = async () => {
  await shows(ERROR);
  expect(buttonNamed("Try again")).toBeDefined();
};
/** One reload, and no second one a moment later. */
const reloadsOnce = async () => {
  await vi.waitFor(() => expect(reload).toHaveBeenCalled(), PAGE_MS);
  await pause(50);
  expect(reload).toHaveBeenCalledTimes(1);
};
const neverReloads = async () => {
  await pause(50);
  expect(reload).not.toHaveBeenCalled();
};

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  reload = vi.fn<() => void>();
  vi.spyOn(window.location, "reload").mockImplementation(reload);
  // React and the router log every error a boundary catches.
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  closePage();
  document.body.replaceChildren();
  Reflect.deleteProperty(navigator, "onLine");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("While a section loads", () => {
  it("Given an owner on a page, when they open a section that takes longer than 200 ms to load, then the sidebar stays and the loading look shows in the content, then the page", async () => {
    const file = heldLoad();
    const { toMoney } = await open({ load: file.load });
    const before = sidebar();

    toMoney();
    await pause(100);
    const early = { page: shownPage(), loading: loadingLook() };
    await vi.waitFor(() => expect(loadingLook()).not.toBeNull(), PAGE_MS);
    const during = { page: shownPage(), sidebar: sidebar() };
    file.arrive();
    await shows(NEXT_PAGE);

    expect(early.page).toBe(FIRST_PAGE);
    expect(early.loading).toBeNull();
    expect(during.page).toBe("");
    expect(before).not.toBeNull();
    expect(during.sidebar).toBe(before);
    expect(sidebar()).toBe(before);
    expect(loadingLook()).toBeNull();
  });

  it("Given an owner on a page, when the next section loads in less than 200 ms, then the loading look never shows", async () => {
    const file = heldLoad();
    const { toMoney } = await open({ load: file.load });
    let loadingShown = false;
    const watcher = new MutationObserver(() => {
      loadingShown ||= loadingLook() !== null;
    });
    watcher.observe(document.body, { childList: true, subtree: true });

    toMoney();
    setTimeout(file.arrive, 50);
    await shows(NEXT_PAGE);
    await pause(250);
    watcher.disconnect();

    expect(loadingShown).toBe(false);
    expect(shownPage()).toBe(NEXT_PAGE);
  });
});

describe("A file that is gone", () => {
  it("Given an old tab after a deploy, when a section's file is missing, then the page reloads once, with the loading look until then", async () => {
    const { toMoney } = await open({ load: gone });

    toMoney();
    await reloadsOnce();

    expect(loadingLook()).not.toBeNull();
    expect(words(document.body)).not.toContain(ERROR);
  });

  /** A tab that reloaded by itself, opened again this many ms after, with the file still missing. */
  async function openAgainAfter(ms: number) {
    const realNow = Date.now.bind(Date);
    let ahead = 0;
    vi.spyOn(Date, "now").mockImplementation(() => realNow() + ahead);
    const first = await open({ load: gone });
    first.toMoney();
    await reloadsOnce();
    closePage();
    reload.mockClear();
    ahead = ms;
    return open({ load: gone, tab: first.tab });
  }

  it('Given a page that reloaded by itself less than 10 minutes ago, when the file is still missing, then it does not reload again: "Something went wrong" shows with Try again', async () => {
    const { toMoney } = await openAgainAfter(9 * MINUTE);

    toMoney();
    await tryAgainShows();

    await neverReloads();
  });

  it("Given the last automatic reload was 10 minutes ago or more, when a file is missing, then the page reloads once", async () => {
    const { toMoney } = await openAgainAfter(10 * MINUTE);

    toMoney();
    await reloadsOnce();

    expect(words(document.body)).not.toContain(ERROR);
  });

  it("Given React mounts the error view twice, when a file is missing, then there is still exactly one reload", async () => {
    const { toMoney } = await open({ load: gone, strict: true });

    toMoney();
    await reloadsOnce();

    expect(loadingLook()).not.toBeNull();
    expect(words(document.body)).not.toContain(ERROR);
  });

  it.each(["getItem", "setItem"] as const)(
    "Given a tab that can't use `sessionStorage` (%s throws), when a file is missing, then it does not reload: Try again shows",
    async (method) => {
      const { tab, toMoney } = await open({ load: gone });
      // Only this key: the session lives in the same storage.
      const real = tab[method] as (key: string, value: string) => unknown;
      const refuses = (key: string, value: string) => {
        if (key === RELOAD_KEY) throw new DOMException("The operation is insecure");
        return real(key, value);
      };
      Object.assign(tab, { [method]: refuses });

      toMoney();
      await tryAgainShows();

      await neverReloads();
    },
  );

  it("Given no connection, when a section can't load, then the page does not reload by itself: Try again shows", async () => {
    const { tab, toMoney } = await open({ load: gone });
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });

    toMoney();
    await tryAgainShows();

    await neverReloads();
    expect(tab.getItem(RELOAD_KEY)).toBeNull();
  });

  it("Given an open dialog with a field in it (New job), when a file is missing, then the page does not reload by itself: Try again shows", async () => {
    const { toMoney } = await open({ load: gone });
    buttonNamed("New job")?.click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"] input')).not.toBeNull());

    toMoney();
    await tryAgainShows();

    await neverReloads();
    expect(document.querySelector('[role="dialog"] input')).not.toBeNull();
  });

  it("Given an open dialog with no field (the phone's menu), when a file is missing, then the page reloads once", async () => {
    stubWindowWidth(390);
    const file = heldLoad();
    const { toMoney } = await open({ load: file.load });
    toMoney();
    buttonNamed("Open menu")?.click();
    await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());

    file.fail();
    await reloadsOnce();

    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it("Given Try again, when pressed, then the page reloads", async () => {
    const { toMoney } = await openAgainAfter(MINUTE);
    toMoney();
    await tryAgainShows();
    await neverReloads();

    buttonNamed("Try again")?.click();

    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("Given a link under the pointer, when its file can't load, then nothing reloads and the page stays", async () => {
    const { asked, pathname } = await open({ load: gone });
    const link = sidebar()?.querySelector('a[href="/money"]');

    link?.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    await vi.waitFor(() => expect(asked).toHaveBeenCalled());

    await neverReloads();
    expect(pathname()).toBe("/calendar");
    expect(shownPage()).toBe(FIRST_PAGE);
    expect(words(document.body)).not.toContain(ERROR);
  });

  it("Given a page that breaks for another reason, when it shows, then it does not reload and the error view is the one of today", async () => {
    const { tab, toMoney } = await open({ load: async () => ({ MoneyPage: BrokenPage }) });

    toMoney();
    // The router's own view: the error's message behind Hide Error, no Try again.
    await shows("The page itself broke");

    await neverReloads();
    expect(words(content())).toContain("Something went wrong!");
    expect(buttonNamed("Hide Error")).toBeDefined();
    expect(buttonNamed("Try again")).toBeUndefined();
    expect(tab.getItem(RELOAD_KEY)).toBeNull();
  });
});

describe("Permissions", () => {
  it("Given no one signed in, when a section's address opens, then log in shows as today, and a section file that can't load reloads nothing", async () => {
    const { asked, pathname } = await open({ load: gone, at: "/money", signedOut: true });

    await vi.waitFor(() => {
      expect(pathname()).toBe("/log-in");
      expect(document.querySelector("form input")).not.toBeNull();
    }, PAGE_MS);

    expect(asked).toHaveBeenCalled();
    await neverReloads();
    expect(words(document.body)).not.toContain(ERROR);
  });
});
