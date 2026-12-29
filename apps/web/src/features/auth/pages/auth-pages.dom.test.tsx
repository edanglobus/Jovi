// B118 acceptance: the "Stay logged in for 30 days" box on the log in page, in a real DOM. The
// box ticked or not at log in: ../password-steps.dom.test.tsx (B134).
// Spec: agent-os/specs/2026-12-15-0135-web-stay-logged-in
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadPage, STAY_LOGGED_IN, stubBrowser, TECH } from "../../../../test/auth.fake";
import { t } from "../../../i18n";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const checkbox = () => host.querySelector<HTMLInputElement>('input[type="checkbox"]');

async function openLogIn() {
  const browser = stubBrowser();
  const { auth } = await loadPage(STAY_LOGGED_IN);
  await act(async () => {
    await auth.getWebAuth().sessionStore.start();
  });
  act(() => root.render(<auth.LogInPage />));
  return { ...browser, auth };
}

// B917, spec 2026-12-28-1400-servlex-look (Log in and the first day on the web)
describe("the picture beside the form", () => {
  const openWith = async (setting: string) => {
    stubBrowser();
    const { auth } = await loadPage({ ...STAY_LOGGED_IN, EXPO_PUBLIC_NEW_LOOK: setting });
    act(() => root.render(<auth.LogInPage />));
    return host.textContent ?? "";
  };

  it("Given the new look, then the logo is on blue with what the app is for, and no mascot", async () => {
    const words = await openWith("on");

    expect(words).toContain("Your day, sorted");
    expect(words).toContain("Welcome back");
    expect(host.querySelector('img[src*="mascot"]')).toBeNull();
  });

  it("Given today's look, then the mascot is there", async () => {
    const words = await openWith("off");

    expect(words).not.toContain("Your day, sorted");
    expect(host.querySelector('img[src*="mascot"]')).not.toBeNull();
  });
});

describe("stay logged in checkbox", () => {
  it("Given the log in page opened again after a log out, when it shows, then the checkbox is unchecked again", async () => {
    const { auth } = await openLogIn();
    act(() => checkbox()?.click());
    const tickedFirst = checkbox()?.checked;
    act(() => root.render(<p>signed in</p>));
    await act(async () => {
      await auth.logOut();
    });

    act(() => root.render(<auth.LogInPage />));

    expect(tickedFirst).toBe(true);
    expect(checkbox()).not.toBeNull();
    expect(checkbox()?.checked).toBe(false);
  });
});

describe("log out of a remembered session", () => {
  it("Given a remembered session, when Log out answers 503, then the page shows the retry error (role=alert) and the person stays signed in", async () => {
    stubBrowser({ businesses: TECH, webSession: { refresh: 200, logOut: 503 } });
    const { auth } = await loadPage(STAY_LOGGED_IN);
    const { sessionStore } = auth.getWebAuth();
    await act(async () => {
      await sessionStore.start();
    });
    act(() => root.render(<auth.UsePhoneAppPage />));

    await act(async () => {
      host.querySelector<HTMLButtonElement>("button")?.click();
    });

    await vi.waitFor(() =>
      expect(host.querySelector('[role="alert"]')?.textContent).toBe(t("logOut.failed")),
    );
    expect(auth.pageFor(sessionStore.state())).toBe("use_phone_app");
  });
});
