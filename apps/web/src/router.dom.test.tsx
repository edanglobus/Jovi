// Spec: agent-os/specs/2026-12-25-1947-help-and-email-limit (B493). The ways to Help in the whole web
// app as the browser starts it (main.tsx: the real router and its root guard) on a stubbed fetch.
// No network.
import { type BusinessActions, type PhoneE164, PRODUCT_NAME } from "@jovi/shared";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  API_URL,
  CODE,
  CONFIGURED,
  type memoryStorage,
  OWNER_ACTIONS,
  stubBrowser,
} from "../test/auth.fake";
// First load is slow: here, not in the first test's time (B362).
import "./router";

const made = vi.hoisted(() => ({ roots: [] as unknown[] }));
vi.mock("react-dom/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("react-dom/client")>();
  const createRoot: typeof real.createRoot = (...args) => {
    const root = real.createRoot(...args);
    made.roots.push(root);
    return root;
  };
  return { ...real, createRoot };
});

// The whole page starts in each test, slower than a unit test on a busy machine.
vi.setConfig({ testTimeout: 20_000 });
const PAGE_MS = 5000;

const PHONE = "+15552140101" as PhoneE164;
const LOGIN = { email: "avi@example.com", username: "avi.owner" };
const TECH = { [A]: ["job.accept", "balance.view_own"] } as const satisfies BusinessActions;

const json = (body: unknown) => Response.json(body);

/** Loads the web app at this address; the same `tab` again is a reload. */
async function load(
  path: string,
  businesses: BusinessActions,
  tab?: ReturnType<typeof memoryStorage>,
) {
  for (const root of made.roots.splice(0) as Root[]) root.unmount();
  document.body.innerHTML = '<div id="root"></div>';
  history.replaceState(null, "", path);
  const browser = stubBrowser({ businesses, ...(tab ? { tab } : {}) });
  const other = browser.fetch.getMockImplementation();
  browser.fetch.mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.endsWith("/config.json")) return json(CONFIGURED);
    if (url === `${API_URL}/v1/me/login`) return json(LOGIN);
    if (!other) throw new Error("No fetch to fall back to");
    return other(input, init);
  });
  vi.resetModules();
  await import("./main");
  return browser.tab;
}

/** A signed-in person types this address: the log in comes first, then the page loads there. */
async function openAt(path: string, businesses: BusinessActions) {
  const tab = await load("/log-in", businesses);
  const { getWebAuth } = await import("./features/auth");
  await getWebAuth().authClient.verifyCode(PHONE, CODE, { remember: false });
  await vi.waitFor(
    () => expect(getWebAuth().sessionStore.state().status).toBe("signed_in"),
    PAGE_MS,
  );
  await load(path, businesses, tab);
}

const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const tabs = () => [
  ...document.querySelectorAll<HTMLAnchorElement>('nav[aria-label="Settings"] a[href]'),
];
const currentTabs = () =>
  tabs()
    .filter((one) => one.getAttribute("aria-current") === "page")
    .map(words);
/** The page is there: its address, its words and its tab, the only current one. */
const shows = (path: string, text: string, tab: string) =>
  vi.waitFor(() => {
    expect(location.pathname).toBe(path);
    expect(words(document.body)).toContain(text);
    expect(currentTabs()).toEqual([tab]);
  }, PAGE_MS);
const pressHelp = () =>
  tabs()
    .find((one) => words(one) === "Help")
    ?.click();

beforeEach(() => {
  document.body.replaceChildren();
});
afterEach(() => {
  for (const root of made.roots.splice(0) as Root[]) root.unmount();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("The ways to Help (B493)", () => {
  it("Given an owner on web `/settings/account`, when the Help tab is pressed, then the address is `/settings/help`, the help page shows and Help is the only current tab", async () => {
    await openAt("/settings/account", { [A]: OWNER_ACTIONS });
    await shows("/settings/account", LOGIN.email, "My account");

    pressHelp();

    await shows("/settings/help", "Common questions", "Help");
    expect(document.querySelector("textarea")).not.toBeNull();
  });

  it("Given that owner, when the browser goes back, then My account shows again with its own tab current", async () => {
    await openAt("/settings/account", { [A]: OWNER_ACTIONS });
    await shows("/settings/account", LOGIN.email, "My account");
    pressHelp();
    await shows("/settings/help", "Common questions", "Help");

    history.back();

    await shows("/settings/account", LOGIN.email, "My account");
    expect(words(document.body)).not.toContain("Common questions");
  });
});

describe("Permissions (B493)", () => {
  it('Given a tech with no owner business on the web, when they open `/settings/help` in the real router, then "use the phone app" shows, and no Help tab, question or feedback field', async () => {
    await openAt("/settings/help", TECH);

    await vi.waitFor(
      () => expect(words(document.body)).toContain(`Use the ${PRODUCT_NAME} phone app`),
      PAGE_MS,
    );

    expect(location.pathname).toBe("/settings/help");
    expect(tabs()).toEqual([]);
    expect(document.querySelector("button[aria-expanded]")).toBeNull();
    expect(words(document.body)).not.toContain("Common questions");
    expect(document.querySelector("textarea")).toBeNull();
  });
});
