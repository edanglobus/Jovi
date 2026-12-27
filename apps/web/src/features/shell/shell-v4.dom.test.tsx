// Spec: agent-os/specs/2026-12-22-0800-web-shell-v4 (Shell sections, Business card and user
// footer, Toolbar, Permissions). Design: design/v4/screens-ledger.png (303:1709, 303:1937).
// The shell in happy-dom. No network: getApi is a fake that answers by route id.
// Assumed markup: the sidebar is `<nav aria-label="Main">` (Logo and business card on top, the
// items, then Settings and the user footer at the bottom); items are `<a>` links; avatars are
// `role="img"` named by the name they show; the toolbar (New job, bell) is inside `<main>`.
import { Drawer } from "@jovi/ui/web";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board } from "../../../test/board.fake";
import { createFakeLiveJobs } from "../../../test/live-jobs.fake";
import { DashboardPage } from "../dashboard";
import { loadNewJob } from "../new-job";
import { PageHeader } from "../ui";
import { AppShell } from ".";
import { NAV_SECTIONS } from "./nav";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const EMAIL = "dana@rossi.test";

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

const api = vi.hoisted(() => ({
  calls: [] as string[],
  answers: {} as Record<string, () => unknown>,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }) => {
      api.calls.push(route.id);
      const answer = api.answers[route.id];
      return answer ? answer() : { ok: false, error: { code: "internal", message: "internal" } };
    },
  }),
}));
/** Only a page that listens for live jobs (Today) needs a port. */
const live = vi.hoisted(() => ({ jobs: undefined as unknown }));
vi.mock("../auth", () => ({
  useBusinesses: () => ({ [A]: OWNER_ALL }),
  useUserId: () => "user-1",
  getWebAuth: () => ({ liveJobs: live.jobs }),
}));

const ok = (value: unknown): Answer => ({ ok: true, value });
const failed = (code: string, status?: number): Answer => ({
  ok: false,
  ...(status === undefined ? {} : { status }),
  error: { code, message: code },
});
const never = () => new Promise<Answer>(() => undefined);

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

async function mount(
  pathname = "/",
  businesses: Record<string, string[]> = { [A]: OWNER_ALL },
  page: ReactNode = <p data-testid="page">The page</p>,
) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <AppShell pathname={pathname} businesses={businesses as never}>
          {page}
        </AppShell>
      </QueryClientProvider>,
    );
  });
  await settle();
}

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const nav = () => document.querySelector<HTMLElement>('nav[aria-label="Main"]');
const main = () => document.querySelector<HTMLElement>("main");
const links = () => [...(nav()?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? [])];
const linkTo = (href: string) => links().find((one) => one.getAttribute("href") === href);
const avatars = () =>
  [...(nav()?.querySelectorAll<HTMLElement>('[role="img"]') ?? [])].map((one) =>
    one.getAttribute("aria-label"),
  );
const buttonNamed = (scope: Element | null | undefined, name: string) =>
  [...(scope?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  await act(async () => target.click());
  await settle();
}

const LABELS = ["Today", "Calendar", "Jobs", "Money", "Insights", "Customers", "Team", "Settings"];

// The New job form is a file of its own; the shell has it by the time a person presses.
beforeAll(loadNewJob);

beforeEach(() => {
  live.jobs = undefined;
  api.calls.length = 0;
  api.answers = {
    listNotifications: () => ok({ items: [], nextCursor: null }),
    listMyBusinesses: () =>
      ok({
        businesses: [
          { id: B, name: "Bravo Keys", owner: false, features: [] },
          { id: A, name: "Rossi Locksmith", owner: true, features: [] },
        ],
      }),
    getMyLogin: () => ok({ email: EMAIL, username: "dana" }),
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
  vi.restoreAllMocks();
});

describe("shell sections", () => {
  it("Given the sidebar, when it shows, then it lists Today, Calendar, Jobs, Money, Insights, Customers and Team in that order, and Settings at the bottom", async () => {
    await mount("/");

    const shown = links()
      .map((one) => words(one))
      .filter((label) => LABELS.includes(label));
    const team = linkTo("/team");
    const settings = linkTo("/settings");
    expect(shown).toEqual(LABELS);
    // Bottom: Settings is not in the list's box, it sits in the pinned bottom part.
    expect(settings?.parentElement?.contains(team ?? null)).toBe(false);
    expect(settings && team ? team.compareDocumentPosition(settings) : 0).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('Given the path `/insights/compare`, when the sidebar shows, then Insights is the active item (`aria-current="page"`); `/` makes only Today active', async () => {
    await mount("/insights/compare");
    const compare = links().filter((one) => one.getAttribute("aria-current") === "page");
    act(() => root.unmount());
    root = createRoot(host);

    await mount("/");
    const today = links().filter((one) => one.getAttribute("aria-current") === "page");

    expect(compare.map((one) => one.getAttribute("href"))).toEqual(["/insights"]);
    expect(today.map((one) => one.getAttribute("href"))).toEqual(["/"]);
    expect(words(today[0])).toBe("Today");
  });

  it('Given the sidebar open, when the collapse button is pressed, then items show icons only and the button says "Expand sidebar"; pressed again, labels come back', async () => {
    await mount("/");

    await press(buttonNamed(document.body, "Collapse sidebar"));
    const collapsed = {
      words: links().map((one) => words(one)),
      names: links().map((one) => one.getAttribute("aria-label")),
      icons: links().every((one) => one.querySelector("svg") !== null),
      expand: buttonNamed(document.body, "Expand sidebar"),
    };
    await press(collapsed.expand);

    expect(collapsed.words.every((word) => word === "")).toBe(true);
    expect(collapsed.names).toEqual(expect.arrayContaining(LABELS));
    expect(collapsed.icons).toBe(true);
    expect(collapsed.expand).toBeDefined();
    expect(
      links()
        .map((one) => words(one))
        .filter((label) => LABELS.includes(label)),
    ).toEqual(LABELS);
    expect(buttonNamed(document.body, "Collapse sidebar")).toBeDefined();
  });
});

describe("business card and user footer", () => {
  it('Given `listMyBusinesses` answers the shown business (first with `job.view_all`) with `owner: true`, then the card shows its name and "Owner"', async () => {
    await mount("/");

    expect(api.calls).toContain("listMyBusinesses");
    expect(words(nav())).toContain("Rossi Locksmith");
    expect(words(nav())).toContain("Owner");
    expect(avatars()).toContain("Rossi Locksmith");
    expect(words(nav())).not.toContain("Bravo Keys");
  });

  it.each([
    ["still loading", never],
    ["failed", () => failed("internal", 500)],
  ])(
    "Given `listMyBusinesses` %s, then the card shows no name and the page still renders",
    async (_, answer) => {
      api.answers.listMyBusinesses = answer;

      await mount("/");

      expect(api.calls).toContain("listMyBusinesses");
      expect(nav()).not.toBeNull();
      expect(words(nav())).not.toContain("Rossi Locksmith");
      expect(words(nav())).not.toContain("Owner");
      expect(document.querySelector('[data-testid="page"]')?.textContent).toBe("The page");
    },
  );

  it("Given `getMyLogin` answers an email and a username, then the footer shows an avatar, the username and the email; with no username, the email shows on one line only", async () => {
    await mount("/");
    const named = { text: words(nav()), avatars: avatars() };
    act(() => root.unmount());
    root = createRoot(host);
    client.clear();
    api.answers.getMyLogin = () => ok({ email: EMAIL, username: null });

    await mount("/");

    expect(api.calls).toContain("getMyLogin");
    expect(named.text).toContain("dana");
    expect(named.text).toContain(EMAIL);
    expect(named.avatars.length).toBe(2);
    const lines = [...(nav()?.querySelectorAll("*") ?? [])].filter(
      (one) => one.children.length === 0 && words(one) === EMAIL,
    );
    expect(lines).toHaveLength(1);
    expect(avatars().length).toBe(2);
  });

  it.each([
    ["404 `login_not_found`", () => failed("login_not_found", 404)],
    ["a failed read", () => failed("internal", 500)],
  ])(
    "Given `getMyLogin` answers 404 `login_not_found` or fails, then no footer shows (%s)",
    async (_, answer) => {
      api.answers.getMyLogin = answer;

      await mount("/");

      expect(api.calls).toContain("getMyLogin");
      expect(words(nav())).not.toContain("@");
      expect(avatars()).toEqual(["Rossi Locksmith"]);
      expect(document.querySelector('[data-testid="page"]')).not.toBeNull();
    },
  );
});

describe("toolbar", () => {
  // Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 12
  it.each([
    ["/", "main"],
    ["/jobs", "main"],
    ["/calendar", "main"],
    ["/customers", "main"],
    ["/money", "second"],
    ["/team", "second"],
    ["/settings/job-types", "second"],
  ])(
    'Given the page %s, then "New job" is its %s button: one blue button per page',
    async (path, kind) => {
      await mount(path);

      const isBlue = buttonNamed(main(), "New job")?.classList.contains("bg-action-primary");

      expect(isBlue ? "main" : "second").toBe(kind);
    },
  );

  it('Given a business gives `job.create`, then the toolbar\'s "New job" is the blue main button and still opens the New job drawer; none gives it, then no button', async () => {
    await mount("/");
    const newJob = buttonNamed(main(), "New job");
    const inSidebar = buttonNamed(nav(), "New job");

    await press(newJob);
    const drawer = document.querySelector('[role="dialog"]');
    act(() => root.unmount());
    root = createRoot(host);
    await mount("/", { [A]: OWNER_ALL.filter((action) => action !== "job.create") });

    expect(newJob).toBeDefined();
    expect(newJob?.classList).toContain("bg-action-primary");
    expect(inSidebar).toBeUndefined();
    expect(drawer).not.toBeNull();
    expect(words(drawer)).toContain("New job");
    expect(buttonNamed(document.body, "New job")).toBeUndefined();
  });

  it("Given the shell, then the notifications bell still shows in the toolbar", async () => {
    await mount("/");

    expect(main()?.querySelector('button[aria-label="Notifications"]')).not.toBeNull();
    expect(nav()?.querySelector('button[aria-label="Notifications"]')).toBeNull();
  });
});

describe("shell permissions", () => {
  it("Given a person whose business gives only `job.view_all`, then Money, Insights, Customers, Team and Settings do not show (display only; the API checks every call)", async () => {
    await mount("/", { [A]: ["job.view_all"] });

    const hrefs = links().map((one) => one.getAttribute("href"));
    expect(hrefs).toEqual(expect.arrayContaining(["/", "/calendar", "/jobs"]));
    for (const hidden of ["/money", "/insights", "/customers", "/team", "/settings"]) {
      expect(hrefs, hidden).not.toContain(hidden);
    }
    expect(words(nav())).toContain("Today");
  });

  it("Given a person in business A and B, then the card names only the shown business, never another business's data", async () => {
    api.answers.listMyBusinesses = () =>
      ok({
        businesses: [
          { id: A, name: "Alpha Locks", owner: true, features: [] },
          { id: B, name: "Bravo Keys", owner: false, features: [] },
        ],
      });

    await mount("/", { [A]: ["team.manage"], [B]: ["job.view_all"] });

    expect(words(nav())).toContain("Bravo Keys");
    expect(words(nav())).not.toContain("Alpha Locks");
    expect(words(nav())).not.toContain("Owner");
    expect(avatars()).not.toContain("Alpha Locks");
  });
});

// Spec: agent-os/specs/2026-12-23-0010-web-design-polish
describe("design polish", () => {
  const withHeader = async (pathname: string) => {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <AppShell pathname={pathname} businesses={{ [A]: OWNER_ALL } as never}>
            <PageHeader title="Jobs" />
          </AppShell>
        </QueryClientProvider>,
      );
    });
    await settle();
  };

  it("Given a job open beside the page, when Escape is pressed in New job, then only New job closes", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        ({
          matches: query.includes("min-width"),
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    const onOpenChange = vi.fn();
    await mount(
      "/jobs",
      { [A]: OWNER_ALL },
      <Drawer open modal={false} title="Kevin Brooks" closeLabel="Close" {...{ onOpenChange }} />,
    );
    const newJob = () => document.querySelector<HTMLElement>('[role="dialog"]');

    await press(buttonNamed(main(), "New job"));
    const opened = words(newJob()?.querySelector("h2"));
    await act(async () => {
      newJob()?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    });
    await settle();

    expect(opened).toBe("New job");
    expect(newJob()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(words(document.querySelector('[role="region"] h2'))).toBe("Kevin Brooks");
  });

  it("Given a wide window, when a page shows, then New job and the bell are in the page's header, once", async () => {
    await withHeader("/jobs");

    const header = main()?.querySelector("header");
    expect(buttonNamed(header, "New job")).toBeDefined();
    expect(buttonNamed(header, "Notifications")).toBeDefined();
    expect(main()?.querySelectorAll('[aria-label="Notifications"]').length).toBe(1);
    expect(words(main()).split("New job").length).toBe(2);
  });

  it("Given a phone's window and a page with a header, then New job and the bell stay on the menu's line, once", async () => {
    const wide = window.innerWidth;
    window.innerWidth = 599;
    await withHeader("/jobs");

    const header = main()?.querySelector("header");
    expect(buttonNamed(header, "New job")).toBeUndefined();
    expect(buttonNamed(header, "Notifications")).toBeUndefined();
    expect(main()?.querySelectorAll('[aria-label="Notifications"]').length).toBe(1);
    window.innerWidth = wide;
  });

  it("Given a section or a page under it, then the browser tab says the section and the app; elsewhere the app alone", async () => {
    await withHeader("/jobs");
    expect(document.title).toBe("Jobs · Servlex");
    await withHeader("/insights/history");
    expect(document.title).toBe("Insights · Servlex");
    await withHeader("/nope");
    expect(document.title).toBe("Servlex");
  });

  it("Given the sidebar, then its logo is the app icon's picture and Jobs has the briefcase", async () => {
    await withHeader("/");
    expect(nav()?.querySelector('img[src="/app-mark.svg"]')).not.toBeNull();
    expect(NAV_SECTIONS.find((one) => one.key === "jobs")?.icon).toBe("briefcase");
  });
});

// Spec: agent-os/specs/2026-12-23-0042-login-person-name (Web sidebar)
describe("the person's name in the footer (B483)", () => {
  /** The words of each innermost element of the sidebar, in order. */
  const navLines = () =>
    [...(nav()?.querySelectorAll("*") ?? [])]
      .filter((one) => one.children.length === 0)
      .map((one) => words(one))
      .filter((line) => line !== "");

  it('Given a name, then the footer shows the avatar, "Avi Cohen" and the email under it, and no username', async () => {
    api.answers.getMyLogin = () => ok({ email: EMAIL, username: "keys_77", name: "Avi Cohen" });

    await mount("/");

    const lines = navLines();
    expect(avatars()).toContain("Avi Cohen");
    expect(lines).toContain("Avi Cohen");
    expect(lines.indexOf(EMAIL)).toBe(lines.indexOf("Avi Cohen") + 1);
    expect(words(nav())).not.toContain("keys_77");
  });

  it.each([
    ["null", { name: null }],
    ["missing", {}],
    ["blank", { name: "   " }],
  ])(
    "Given no name (%s), then the footer shows the username over the email; with no username, the email on one line",
    async (_, parts) => {
      api.answers.getMyLogin = () => ok({ email: EMAIL, username: "keys_77", ...parts });
      await mount("/");
      const named = { lines: navLines(), avatars: avatars() };
      act(() => root.unmount());
      root = createRoot(host);
      client.clear();
      api.answers.getMyLogin = () => ok({ email: EMAIL, username: null, ...parts });

      await mount("/");

      expect(named.avatars).toContain("keys_77");
      expect(named.lines).toContain("keys_77");
      expect(named.lines.indexOf(EMAIL)).toBe(named.lines.indexOf("keys_77") + 1);
      expect(avatars()).toContain(EMAIL);
      expect(navLines().filter((line) => line === EMAIL)).toHaveLength(1);
    },
  );

  it("Given Today inside the shell, then the login is read once for both", async () => {
    api.answers.getMyLogin = () => ok({ email: EMAIL, username: "keys_77", name: "Avi Cohen" });
    api.answers.getBoard = () => ok(board());
    live.jobs = createFakeLiveJobs("live").liveJobs;

    await mount("/", { [A]: OWNER_ALL }, <DashboardPage />);

    // The clock is real here, so any part of the day.
    expect(words(main()?.querySelector("h1"))).toMatch(/^Good (morning|afternoon|evening), Avi$/);
    expect(navLines()).toContain("Avi Cohen");
    expect(api.calls.filter((route) => route === "getMyLogin")).toHaveLength(1);
  });
});

// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673).
describe("the color at the top of a page (B673)", () => {
  it("Given a background, when any page opens, then its top color fades into the page color in 260 px, and with none it is the page color", () => {
    // As text: happy-dom drops a gradient it can't read.
    const page = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <AppShell pathname="/jobs" businesses={{ [A]: OWNER_ALL } as never}>
          <p>The page</p>
        </AppShell>
      </QueryClientProvider>,
    );

    const style = page.match(/<main[^>]*style="([^"]*)"/)?.[1]?.replace(/\s+/g, " ") ?? "";
    expect(style).toMatch(
      /linear-gradient\((?:to bottom, |180deg, )?var\(--color-bg-top, ?var\(--color-bg-page\)\)(?: 0(?:px|%)?)?, ?var\(--color-bg-page\) 260px\)/,
    );
    // The street of Today is placed from the top of `<main>`.
    expect(style).toContain("position:relative");
    expect(style).not.toContain("overflow");
  });

  it("Given a header with no room for the toolbar, when Today draws its street, then the toolbar's own line stands over it", () => {
    const page = renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <AppShell pathname="/" businesses={{ [A]: OWNER_ALL } as never}>
          <p>The page</p>
        </AppShell>
      </QueryClientProvider>,
    );
    const inMain = page.slice(page.indexOf("<main"));

    const line = inMain.slice(0, inMain.indexOf("New job")).match(/<div style="[^"]*"/g) ?? [];

    expect(line.filter((one) => /position:relative;z-index:1\b/.test(one))).toHaveLength(1);
  });
});
