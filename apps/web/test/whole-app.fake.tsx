// The whole web app as the browser starts it (main.tsx: the real router, root guard and session) on a
// stubbed fetch, in happy-dom (B672). Each `load` is a new page: fresh modules, so nothing is left in
// memory. Pass the same `browser` again for a reload. No network. Never shipped.
import type { BusinessActions, PhoneE164 } from "@jovi/shared";
import type { Root } from "react-dom/client";
import { expect, vi } from "vitest";
import { API_URL, CODE, CONFIGURED, memoryStorage, stubBrowser } from "./auth.fake";
import { stubWindowWidth } from "./match-media.fake";

export const PAGE_MS = 5000;
const PHONE = "+15552140101" as PhoneE164;
export const LOGIN = { email: "avi@example.com", username: "avi.owner" };

/** What a browser keeps between two loads of the page. */
export const newBrowser = () => ({ tab: memoryStorage(), local: memoryStorage() });
export type Browser = ReturnType<typeof newBrowser>;

let roots: Root[] = [];

export interface Load {
  businesses: BusinessActions;
  browser: Browser;
  /** The computer is set to dark. */
  isDark?: boolean;
  /** More of `/config.json` than CONFIGURED has. */
  config?: Record<string, string>;
}

/** Opens this address. */
export async function load(path: string, { businesses, browser, isDark = false, config }: Load) {
  close();
  document.body.innerHTML = '<div id="root"></div>';
  history.replaceState(null, "", path);
  const { fetch } = stubBrowser({ businesses, ...browser });
  const other = fetch.getMockImplementation();
  fetch.mockImplementation(async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.endsWith("/config.json")) return Response.json({ ...CONFIGURED, ...config });
    if (url === `${API_URL}/v1/me/login`) return Response.json(LOGIN);
    if (!other) throw new Error("No fetch to fall back to");
    return other(input, init);
  });
  const computer = stubWindowWidth(1440, isDark);
  vi.resetModules();
  vi.doMock("react-dom/client", async (importOriginal) => {
    const real = await importOriginal<typeof import("react-dom/client")>();
    const createRoot: typeof real.createRoot = (...args) => {
      const root = real.createRoot(...args);
      roots.push(root);
      return root;
    };
    return { ...real, createRoot };
  });
  await import("../src/main");
  return { fetch, computer };
}

/** Closes the page, as a closed tab. The look on `<html>` goes too, so a test sees who sets it. */
export function close() {
  for (const root of roots) root.unmount();
  roots = [];
  document.body.replaceChildren();
  delete document.documentElement.dataset.look;
  delete document.documentElement.dataset.background;
  delete document.documentElement.dataset.newLook;
}

const auth = async () => (await import("../src/features/auth")).getWebAuth();

/** The person types their code on the page that is open. */
export async function logIn() {
  const { authClient, sessionStore } = await auth();
  await authClient.verifyCode(PHONE, CODE, { remember: false });
  await vi.waitFor(() => expect(sessionStore.state().status).toBe("signed_in"), PAGE_MS);
}

export async function logOut() {
  await (await import("../src/features/auth")).logOut();
}

/** Someone who is logged in opens this address. */
export async function openSignedIn(path: string, options: Load) {
  await load("/log-in", options);
  await logIn();
  return load(path, options);
}

/** The look on the page now, "none" when no one set it. */
export const look = () => document.documentElement.dataset.look ?? "none";

/** The background on the page now (B673), "none" when no one set it. */
export const background = () => document.documentElement.dataset.background ?? "none";

/** The words on the page. */
export const words = (node: Element | null | undefined = document.body) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";

/** Waits until the page at this address shows these words. */
export const shows = (path: string, text: string) =>
  vi.waitFor(() => {
    expect(location.pathname).toBe(path);
    expect(words()).toContain(text);
  }, PAGE_MS);
