// Spec: agent-os/specs/2026-12-23-2345-web-v4-last-parts (Failed log out).
import { Button, FormNote } from "@jovi/ui/web";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LogOutCard } from ".";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

const hook = vi.hoisted(() => ({ logOut: vi.fn(async () => undefined) }));
vi.mock("./hooks/use-log-out", () => ({
  useLogOut: () => ({ failed: false, logOut: hook.logOut }),
}));

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  hook.logOut.mockClear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (isLeaving: boolean) => act(() => root.render(<LogOutCard isLeaving={isLeaving} />));
const logOutButton = () =>
  [...host.querySelectorAll("button")].find((one) => one.textContent === "Log out");
const lineWith = (words: string) =>
  [...host.querySelectorAll("p")].find((one) => one.textContent === words);
const classOf = (markup: string) => markup.match(/class="([^"]*)"/)?.[1]?.replaceAll("&amp;", "&");

const FAILED = "We couldn't log you out. Try again.";
const STILL_IN = "You are still logged in on this browser.";

describe("Failed log out", () => {
  it('Given the log out failed, then the page shows the logo, the h1 "Log out", "We couldn\'t log you out. Try again." as an alert, "You are still logged in on this browser." and a Log out button that tries again', () => {
    show(false);
    act(() => logOutButton()?.click());

    expect(host.querySelector('img[src="/app-mark.svg"]')).not.toBeNull();
    expect(host.querySelector("h1")?.textContent).toBe("Log out");
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(FAILED);
    expect(lineWith(STILL_IN)).toBeDefined();
    expect(hook.logOut).toHaveBeenCalledTimes(1);
    // As log in: the v4 FormNote lines and the 48 px Button.
    expect(lineWith(FAILED)?.className).toBe(
      classOf(renderToString(<FormNote tone="error">x</FormNote>)),
    );
    expect(lineWith(STILL_IN)?.className).toBe(classOf(renderToString(<FormNote>x</FormNote>)));
    expect(logOutButton()?.className).toBe(classOf(renderToString(<Button size="xl">x</Button>)));
  });

  it("Given the log out is on its way, then the button is off and neither line shows", () => {
    show(true);

    expect(logOutButton()?.disabled).toBe(true);
    expect(host.textContent).not.toContain(FAILED);
    expect(host.textContent).not.toContain(STILL_IN);
  });

  it("Given that page, then no mascot shows", () => {
    show(false);

    const pictures = [...host.querySelectorAll("img")].map((one) => one.getAttribute("src"));
    expect(host.querySelector("h1")).not.toBeNull();
    expect(pictures.filter((src) => src !== "/app-mark.svg")).toEqual([]);
  });
});
