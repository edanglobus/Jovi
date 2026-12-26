// Spec: agent-os/specs/2026-12-22-2002-shell-log-out-small-window (Log out B393, Small windows
// B402, Permissions). `ShellLayout` in happy-dom on a small memory router, so a picked item moves
// the page and the shell stays. No network: getApi is a fake that answers by route id, and
// `useLogOut` is a fake with the real one's shape. The real log out runs in
// `src/session-end.dom.test.tsx`.
// Assumed markup: the sidebar is `<nav aria-label="Main">`, avatars are `role="img"` named by the
// name they show, the toolbar is inside `<main>`, the menu is `role="menu"` with `role="menuitem"`.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { stubWindowWidth } from "../../../test/match-media.fake";
import { loadNewJob } from "../new-job";
import { ShellLayout } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const BUSINESS = "Rossi Locksmith";
const USERNAME = "dana";
const EMAIL = "dana@rossi.test";
const LOG_OUT_FAILED = "We couldn't log you out. Try again.";

const OWNER_ALL = [
  "job.view_all",
  "job.create",
  "customer.view",
  "balance.view_all",
  "analytics.view_all",
  "team.manage",
  "business.manage",
];

type Answer =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string; message: string } };

const api = vi.hoisted(() => ({ answers: {} as Record<string, () => unknown> }));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }) =>
      api.answers[route.id]?.() ?? { ok: false, error: { code: "internal", message: "internal" } },
  }),
}));

const auth = vi.hoisted(() => ({
  actions: [] as string[],
  tries: 0,
  /** How one log out ends: true when it worked. */
  logOut: async (): Promise<boolean> => true,
}));
vi.mock("../auth", async () => {
  const { useState } = await import("react");
  return {
    useBusinesses: () => ({ [A]: auth.actions }),
    useUserId: () => "user-1",
    getWebAuth: () => ({ liveJobs: undefined }),
    useLogOut: () => {
      const [failed, setFailed] = useState(false);
      const logOut = async () => {
        auth.tries += 1;
        setFailed(false);
        if (!(await auth.logOut())) setFailed(true);
      };
      return { failed, logOut };
    },
  };
});

const ok = (value: unknown): Answer => ({ ok: true, value });
const failed = (code: string, status: number): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});
const never = () => new Promise<Answer>(() => undefined);

/** An answer that waits until the test gives it. */
function later<T>() {
  let give: (value: T) => void = () => undefined;
  const answer = new Promise<T>((resolve) => {
    give = resolve;
  });
  return { answer, give };
}

let host: HTMLElement;
let root: Root;
let client: QueryClient;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
  }
};

/** The shell at `/` in a window this wide, each page showing its own path. */
async function openShell(width = 1280) {
  const browser = stubWindowWidth(width);
  const top = createRootRoute({ component: ShellLayout });
  const page = (path: string) =>
    createRoute({
      getParentRoute: () => top,
      path,
      component: () => <p data-testid="page">Page {path}</p>,
    });
  const router = createRouter({
    routeTree: top.addChildren([page("/"), page("/jobs")]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router as never} />
      </QueryClientProvider>,
    );
  });
  await settle();
  return {
    async resize(next: number) {
      await act(async () => browser.resize(next));
      await settle();
    },
  };
}

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const nav = () => document.querySelector<HTMLElement>('nav[aria-label="Main"]');
const main = () => document.querySelector<HTMLElement>("main");
const shownPage = () => words(document.querySelector('[data-testid="page"]'));
const alertText = () => words(document.querySelector('[role="alert"]'));
const avatar = (name: string) =>
  nav()?.querySelector<HTMLElement>(`[role="img"][aria-label="${name}"]`) ?? null;
const avatars = () =>
  [...(nav()?.querySelectorAll('[role="img"]') ?? [])].map((one) => one.getAttribute("aria-label"));
const linkTo = (href: string) => nav()?.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);
const buttonNamed = (scope: Element | null, name: string) =>
  [...(scope?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const accountButton = () => buttonNamed(nav(), "Account menu");
const menuItems = () => [
  ...document.querySelectorAll<HTMLElement>('[role="menu"] [role="menuitem"]'),
];
const follows = (first: Element | null | undefined, second: Element | null | undefined) =>
  Boolean(
    first && second && first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );

/** What tells an open menu from a closed one: the button's words and the items' labels. */
const sidebar = () => ({
  expand: buttonNamed(nav(), "Expand sidebar") !== undefined,
  collapse: buttonNamed(nav(), "Collapse sidebar") !== undefined,
  jobsLabel: words(linkTo("/jobs")),
});
const OPEN = { expand: false, collapse: true, jobsLabel: "Jobs" };
const CLOSED = { expand: true, collapse: false, jobsLabel: "" };

async function press(target: HTMLElement | undefined | null, what: string) {
  if (!target) throw new Error(`"${what}" is not on the page`);
  await act(async () => target.click());
  await settle();
}
const pressButton = (name: string) => press(buttonNamed(document.body, name), name);
const pickItem = (href: string) => press(linkTo(href), href);

async function pickLogOut() {
  await pressButton("Account menu");
  await press(
    menuItems().find((one) => words(one) === "Log out"),
    "Log out",
  );
}

// The New job form is a file of its own; the shell has it by the time a person presses.
beforeAll(loadNewJob);

beforeEach(() => {
  auth.actions = OWNER_ALL;
  auth.tries = 0;
  auth.logOut = async () => true;
  api.answers = {
    listNotifications: () => ok({ items: [], nextCursor: null }),
    listMyBusinesses: () =>
      ok({ businesses: [{ id: A, name: BUSINESS, owner: true, features: [] }] }),
    getMyLogin: () => ok({ email: EMAIL, username: USERNAME }),
  };
  vi.spyOn(window.navigator, "onLine", "get").mockImplementation(() => true);
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Log out (B393)", () => {
  it('Given a signed-in owner with the sidebar open, when they press "Account menu" in the user footer, then a menu opens with one item, "Log out"', async () => {
    await openShell();
    const before = menuItems().length;

    await pressButton("Account menu");

    expect(sidebar()).toEqual(OPEN);
    expect(follows(avatar(USERNAME), accountButton())).toBe(true);
    expect(before).toBe(0);
    expect(menuItems().map(words)).toEqual(["Log out"]);
  });

  it('Given the collapsed sidebar, then "Account menu" still shows under the avatar and opens the same menu', async () => {
    await openShell();
    await pressButton("Collapse sidebar");

    await pressButton("Account menu");

    expect(sidebar()).toEqual(CLOSED);
    expect(follows(avatar(USERNAME), accountButton())).toBe(true);
    expect(menuItems().map(words)).toEqual(["Log out"]);
  });

  it.each([
    ["is loading", "open", never],
    ["is loading", "collapsed", never],
    ["answers 404", "open", () => failed("login_not_found", 404)],
    ["answers 404", "collapsed", () => failed("login_not_found", 404)],
    ["fails", "open", () => failed("internal", 500)],
    ["fails", "collapsed", () => failed("internal", 500)],
  ])(
    'Given `getMyLogin` %s, then no name or avatar shows in the footer and "Account menu" still opens "Log out" (%s)',
    async (_, menu, answer) => {
      api.answers.getMyLogin = answer;
      await openShell();
      if (menu === "collapsed") await pressButton("Collapse sidebar");

      await pressButton("Account menu");

      expect(sidebar()).toEqual(menu === "collapsed" ? CLOSED : OPEN);
      expect(avatars()).toEqual([BUSINESS]);
      expect(words(nav())).not.toContain(USERNAME);
      expect(menuItems().map(words)).toEqual(["Log out"]);
    },
  );

  it("Given the menu is open while `getMyLogin` loads, when the login arrives, then the menu stays open", async () => {
    const login = later<Answer>();
    api.answers.getMyLogin = () => login.answer;
    await openShell();
    await pressButton("Account menu");
    const [item] = menuItems();

    login.give(ok({ email: EMAIL, username: USERNAME }));
    await settle();

    expect(avatar(USERNAME)).not.toBeNull();
    expect(menuItems().map(words)).toEqual(["Log out"]);
    expect(menuItems()[0]).toBe(item);
  });

  it('Given `ShellLayout`, when "Log out" is picked, then the auth door\'s `useLogOut` log out runs once', async () => {
    await openShell();

    await pickLogOut();

    expect(auth.tries).toBe(1);
    expect(alertText()).toBe("");
  });

  it.each([
    ["open", OPEN],
    ["collapsed", CLOSED],
  ])(
    'Given a log out that fails, then the page stays and an alert says "We couldn\'t log you out. Try again." with the sidebar %s',
    async (menu, look) => {
      auth.logOut = async () => false;
      await openShell();
      if (menu === "collapsed") await pressButton("Collapse sidebar");

      await pickLogOut();

      expect(alertText()).toContain(LOG_OUT_FAILED);
      expect(sidebar()).toEqual(look);
      expect(shownPage()).toBe("Page /");
    },
  );

  it('Given that alert, when "Log out" is picked again, then the alert goes away while it tries', async () => {
    auth.logOut = async () => false;
    await openShell();
    await pickLogOut();
    const first = alertText();
    const second = later<boolean>();
    auth.logOut = () => second.answer;

    await pickLogOut();
    const whileTrying = alertText();
    second.give(false);
    await settle();

    expect(first).toContain(LOG_OUT_FAILED);
    expect(auth.tries).toBe(2);
    expect(whileTrying).toBe("");
    expect(alertText()).toContain(LOG_OUT_FAILED);
  });
});

describe("Small windows (B402)", () => {
  it('Given a window under 900 px, when the shell opens, then the menu is closed: icons only, the button says "Expand sidebar", and New job and the bell show in the toolbar', async () => {
    await openShell(899);

    expect(sidebar()).toEqual(CLOSED);
    expect(linkTo("/jobs")?.querySelector("svg")).not.toBeNull();
    expect(buttonNamed(main(), "New job")).toBeDefined();
    expect(buttonNamed(main(), "Notifications")).toBeDefined();
  });

  it.each([900, 1280])(
    "Given a window of 900 px or more, when the shell opens, then the menu is open, as before (%i px)",
    async (width) => {
      await openShell(width);

      expect(sidebar()).toEqual(OPEN);
    },
  );

  it('Given a window under 900 px, when "Expand sidebar" is pressed, then the labels show; "Collapse sidebar" closes it again', async () => {
    await openShell(700);

    await pressButton("Expand sidebar");
    const expanded = sidebar();
    await pressButton("Collapse sidebar");

    expect(expanded).toEqual(OPEN);
    expect(sidebar()).toEqual(CLOSED);
  });

  it("Given the menu opened on a window under 900 px, when an item is picked, then the menu closes", async () => {
    await openShell(700);
    await pressButton("Expand sidebar");

    await pickItem("/jobs");

    expect(shownPage()).toBe("Page /jobs");
    expect(sidebar()).toEqual(CLOSED);
  });

  it.each([
    ["open", OPEN],
    ["collapsed", CLOSED],
  ])(
    "Given a window of 900 px or more, when an item is picked, then the menu stays as it was (%s)",
    async (menu, look) => {
      await openShell(900);
      if (menu === "collapsed") await pressButton("Collapse sidebar");

      await pickItem("/jobs");

      expect(shownPage()).toBe("Page /jobs");
      expect(sidebar()).toEqual(look);
    },
  );

  it("Given an untouched menu, when the window crosses 900 px, then the menu closes going under and opens going over", async () => {
    const { resize } = await openShell(900);

    await resize(899);
    const under = sidebar();
    await resize(900);

    expect(under).toEqual(CLOSED);
    expect(sidebar()).toEqual(OPEN);
  });

  it("Given the menu collapsed by a press at 900 px or more, when the window goes under 900 px and back, then it is still collapsed", async () => {
    const { resize } = await openShell(900);
    await pressButton("Collapse sidebar");

    await resize(899);
    await resize(900);

    expect(sidebar()).toEqual(CLOSED);
  });

  it("Given a press at 900 px or more and another one under 900 px, when the window crosses 900 px, then each side shows its own last press", async () => {
    const { resize } = await openShell(900);
    await pressButton("Collapse sidebar");
    await resize(899);
    await pressButton("Expand sidebar");

    await resize(900);
    const wide = sidebar();
    await resize(899);

    expect(wide).toEqual(CLOSED);
    expect(sidebar()).toEqual(OPEN);
  });

  it("Given a window under 900 px, when New job is pressed, then the New job drawer opens", async () => {
    await openShell(700);
    // Closed, so the menu does not cover the button (happy-dom has no layout to show it).
    const before = sidebar();

    await press(buttonNamed(main(), "New job"), "New job");

    expect(before).toEqual(CLOSED);
    expect(words(document.querySelector('[role="dialog"]'))).toContain("New job");
  });
});

describe("Permissions", () => {
  it('Given a person whose business gives only `job.view_all`, then "Account menu" and "Log out" show too: log out needs no action', async () => {
    auth.actions = ["job.view_all"];
    await openShell();

    await pressButton("Account menu");

    expect(linkTo("/settings")).toBeNull();
    expect(menuItems().map(words)).toEqual(["Log out"]);
  });
});

// Spec: agent-os/specs/2026-12-22-2010-web-on-phones (B415).
describe("The menu on a phone (B415)", () => {
  const sheet = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const openMenu = () => press(buttonNamed(main(), "Open menu"), "Open menu");

  it('Given a phone, when the shell opens, then no sidebar shows and the toolbar has "Open menu", New job and the bell', async () => {
    await openShell(599);

    expect(nav()).toBeNull();
    for (const name of ["Open menu", "New job", "Notifications"]) {
      expect(buttonNamed(main(), name), name).toBeDefined();
    }
  });

  it('Given a phone, when "Open menu" is pressed, then the whole menu with labels shows in a dialog over the page', async () => {
    await openShell(390);

    await openMenu();

    expect(sheet()?.contains(nav())).toBe(true);
    expect(main()?.contains(nav())).toBe(false);
    expect(words(linkTo("/jobs"))).toBe("Jobs");
    expect(words(linkTo("/settings"))).toBe("Settings");
    expect(words(nav())).toContain(BUSINESS);
  });

  it('Given the open menu on a phone, when "Close menu" is pressed, then it closes', async () => {
    await openShell(390);
    await openMenu();

    await pressButton("Close menu");

    expect(nav()).toBeNull();
  });

  it("Given the open menu on a phone, when Escape is pressed, then it closes", async () => {
    await openShell(390);
    await openMenu();

    await act(async () => {
      sheet()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await settle();

    expect(nav()).toBeNull();
  });

  it("Given the open menu on a phone, when an item is picked, then the page changes and the menu closes", async () => {
    await openShell(390);
    await openMenu();

    await pickItem("/jobs");

    expect(shownPage()).toBe("Page /jobs");
    expect(nav()).toBeNull();
  });

  it('Given the open menu on a phone, when "Log out" is picked in the account menu, then the log out runs once', async () => {
    auth.logOut = async () => false;
    await openShell(390);
    await openMenu();

    await pickLogOut();

    expect(auth.tries).toBe(1);
    // The failure shows on the page, so the menu must not cover it.
    expect(nav()).toBeNull();
    expect(alertText()).toContain(LOG_OUT_FAILED);
  });

  it("Given the open menu on a phone, when the window grows to 600 px or more, then the dialog is gone and the icon strip shows", async () => {
    const { resize } = await openShell(599);
    await openMenu();

    await resize(600);

    expect(sheet()).toBeNull();
    expect(sidebar()).toEqual(CLOSED);
  });

  it('Given a window of 600 to 899 px, then the icon strip shows and there is no "Open menu"', async () => {
    await openShell(600);

    expect(sidebar()).toEqual(CLOSED);
    expect(buttonNamed(main(), "Open menu")).toBeUndefined();
  });

  it("Given a phone, when New job is pressed, then the New job drawer opens", async () => {
    await openShell(390);

    await press(buttonNamed(main(), "New job"), "New job");

    expect(words(sheet())).toContain("New job");
  });

  it("Given a person whose business gives only `job.view_all`, when the menu opens on a phone, then Settings is not in it", async () => {
    auth.actions = ["job.view_all"];
    await openShell(390);

    await openMenu();

    expect(linkTo("/jobs")).not.toBeNull();
    expect(linkTo("/settings")).toBeNull();
  });
});
