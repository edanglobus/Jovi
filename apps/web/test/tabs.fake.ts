// Browser tabs in one test (B394, B396, spec agent-os/specs/2026-12-22-2004-web-session-order).
// Never shipped. Each tab is its own page load (fresh modules, but see `shareSharedCode`) with its
// own sessionStorage; the cookie jar, localStorage and BroadcastChannel are shared, as in a browser.
// Page code reads globals, so the tab it runs in is followed with AsyncLocalStorage. Needs vitest's
// fake timers.
import { AsyncLocalStorage } from "node:async_hooks";
import { getHealth } from "@jovi/shared";
import { expect, vi } from "vitest";
import { loadPage, memoryStorage, STAY_LOGGED_IN, stubBrowser } from "./auth.fake";
import type { Owner, SessionServers } from "./session-servers.fake";

type Storage = ReturnType<typeof memoryStorage>;
interface PageLife {
  storage: Storage;
  isOnline: boolean;
  /** Closed or reloaded: its timers, messages and answers reach no one. */
  isClosed: boolean;
}

const never = () => new Promise<never>(() => undefined);

export function openBrowser(
  servers: SessionServers,
  config: Record<string, string> = STAY_LOGGED_IN,
) {
  const lives = new AsyncLocalStorage<PageLife>();
  const life = () => {
    const one = lives.getStore();
    if (!one) throw new Error("Page code ran outside a tab");
    return one;
  };
  const { fetch: answer } = stubBrowser({
    servers,
    apiStatusFor: (token) => servers.apiStatus(token),
  });

  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const page = life();
    if (!page.isOnline) throw new TypeError("fetch failed");
    try {
      const response = await answer(input, init);
      return page.isClosed ? await never() : response;
    } catch (error) {
      if (page.isClosed) return never();
      throw error;
    }
  });
  vi.stubGlobal("sessionStorage", {
    get length() {
      return life().storage.length;
    },
    key: (index: number) => life().storage.key(index),
    getItem: (key: string) => life().storage.getItem(key),
    setItem: (key: string, value: string) => life().storage.setItem(key, value),
    removeItem: (key: string) => life().storage.removeItem(key),
    clear: () => life().storage.clear(),
  });
  // supabase-js talks to other tabs and refreshes by itself only where it sees a window.
  // Without a location its start up fails early, and nothing would wait for the saved session.
  const location = { href: "https://owner.example.com/" };
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location }));
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));

  /** Runs in the page it was made in, and not at all once that page is gone. */
  const inItsPage = <A extends unknown[]>(run: (...args: A) => void) => {
    const page = lives.getStore();
    return (...args: A) => {
      if (page?.isClosed) return;
      if (page) lives.run(page, () => run(...args));
      else run(...args);
    };
  };
  for (const name of ["setTimeout", "setInterval"] as const) {
    const real = globalThis[name] as (run: () => void, ms?: number) => unknown;
    vi.stubGlobal(name, (run: () => void, ms?: number) => real(inItsPage(run), ms));
  }

  const channels = new Set<TabChannel>();
  class TabChannel extends EventTarget {
    onmessage: ((event: MessageEvent) => void) | null = null;
    readonly hear: (data: unknown) => void;
    constructor(readonly name: string) {
      super();
      this.hear = inItsPage((data: unknown) => {
        const event = new MessageEvent("message", { data });
        this.onmessage?.(event);
        this.dispatchEvent(event);
      });
      channels.add(this);
    }
    postMessage(data: unknown) {
      const others = [...channels].filter((one) => one !== this && one.name === this.name);
      for (const one of others) queueMicrotask(() => channels.has(one) && one.hear(data));
    }
    close() {
      channels.delete(this);
    }
  }
  vi.stubGlobal("BroadcastChannel", TabChannel);

  /** Opens a tab and waits for its first session read, unless `wait` is false. */
  async function openTab(options: { storage?: Storage; wait?: boolean } = {}) {
    const storage = options.storage ?? memoryStorage();
    let page: PageLife;
    let loaded: Awaited<ReturnType<typeof loadPage>>;
    const told: (string | null)[] = [];

    const load = async (wait: boolean) => {
      page = { storage, isOnline: page?.isOnline ?? true, isClosed: false };
      told.length = 0;
      await lives.run(page, async () => {
        loaded = await loadPage(config);
        const { sessionStore } = loaded.auth.getWebAuth();
        sessionStore.subscribe(() => told.push(personNow()));
        const started = sessionStore.start();
        if (wait) await started;
      });
      await settle();
    };
    /** Runs page code in this tab. */
    const run = <T>(work: (web: ReturnType<typeof loaded.auth.getWebAuth>) => T): T =>
      lives.run(page, () => work(loaded.auth.getWebAuth()));
    const personNow = () => {
      const state = run(({ sessionStore }) => sessionStore.state());
      return state.status === "signed_in" ? state.session.userId : null;
    };

    page = { storage, isOnline: true, isClosed: false };
    await load(options.wait ?? true);

    return {
      storage,
      /** Who each change told the page; null is no one. */
      told,
      /** What the tab shows: a person's id on the owner page, else the page. */
      shows() {
        const name = run(({ sessionStore }) => loaded.auth.pageFor(sessionStore.state()));
        return name === "owner" ? personNow() : name;
      },
      /** A password log in, as the log in page does it. */
      logIn(owner: Owner, options: { remember: boolean }): Promise<boolean> {
        const tokens = servers.logIn(owner);
        return run(({ adopter }) => adopter.adoptSession(tokens, options));
      },
      /** A log in by SMS code. */
      logInByCode: (owner: Owner, code: string) =>
        run(({ authClient }) => authClient.verifyCode(owner.phone, code)),
      /** The Log out button: "failed" shows the retry line. */
      logOut: (): Promise<"done" | "failed"> =>
        run(() =>
          loaded.auth.logOut().then(
            () => "done" as const,
            () => "failed" as const,
          ),
        ),
      /** The small card in place of the app, if it shows. */
      card: () => run(({ logOutCard }) => logOutCard.state()),
      refresh: () => run(({ refresher }) => refresher.refreshSession()),
      callApi: () => run(() => loaded.api.getApi().call(getHealth, {})),
      accessToken: () => run(({ sessionStore }) => sessionStore.accessToken()),
      /** Everything this tab keeps, as text. */
      stored: () =>
        Array.from({ length: storage.length }, (_, index) => {
          const key = storage.key(index) ?? "";
          return `${key}=${storage.getItem(key) ?? ""}`;
        }).join("\n"),
      goOffline() {
        page.isOnline = false;
      },
      async reload(options: { wait?: boolean } = {}) {
        page.isClosed = true;
        await load(options.wait ?? true);
      },
    };
  }

  return {
    openTab,
    /** The open channels, by name: supabase-js's own is named after its page. */
    channelNames: () => [...channels].map(({ name }) => name),
    /** A message as a tab sends it. */
    send(channel: string, data: unknown) {
      const other = new TabChannel(channel);
      other.postMessage(data);
      other.close();
    },
  };
}

export type Tab = Awaited<ReturnType<ReturnType<typeof openBrowser>["openTab"]>>;

/** Lets every answer that is not held land. */
export async function settle() {
  for (let turn = 0; turn < 10; turn += 1) await vi.advanceTimersByTimeAsync(1);
}

/** The tab shows this person now, after a refresh and after a reload. */
export async function expectStays(tab: Tab, { userId }: Owner) {
  await settle();
  expect(tab.shows(), "after every answer landed").toBe(userId);
  await tab.refresh();
  await settle();
  expect(tab.shows(), "after a refresh").toBe(userId);
  await tab.reload();
  expect(tab.shows(), "after a reload").toBe(userId);
}

/** The tab shows log in now and after a reload. */
export async function expectLogIn(tab: Tab) {
  await settle();
  expect(tab.shows(), "after every answer landed").toBe("log_in");
  await tab.reload();
  expect(tab.shows(), "after a reload").toBe("log_in");
}
