// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-27-2000-little-things (A)
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NavItem, Tooltip } from "./index";

const tips = () =>
  [...document.querySelectorAll('[data-tooltip=""]')].map((tip) =>
    [...tip.querySelectorAll("p")].map((line) => line.textContent),
  );

let clean: () => void = () => undefined;
afterEach(() => clean());

/** The timer and the words' own file. */
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 60))));

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  clean = () => {
    act(() => root.unmount());
    host.remove();
  };
  return host;
}

/** Reached with the keyboard, which shows it at once. */
async function reach(host: HTMLElement) {
  const target = host.querySelector<HTMLElement>("button, a");
  if (!target) throw new Error("Nothing to reach");
  vi.spyOn(target, "matches").mockImplementation((selector) => selector === ":focus-visible");
  act(() => target.focus());
  await settle();
  return target;
}

const cutTo = (host: HTMLElement, clientWidth: number, scrollWidth: number) => {
  const target = host.querySelector("button");
  Object.defineProperty(target, "clientWidth", { value: clientWidth });
  Object.defineProperty(target, "scrollWidth", { value: scrollWidth });
};

// The words come from their own file: read once here, so no test waits for it.
beforeAll(async () => {
  await import("./TooltipWords");
});

describe("@jovi/ui/web Tooltip", () => {
  it("Given an icon button, when the keyboard reaches it, then its words show; when it leaves, they go", async () => {
    const host = mount(
      <Tooltip words="Copy the address">
        <button type="button" aria-label="Copy the address" />
      </Tooltip>,
    );
    const before = tips();

    const target = await reach(host);
    const during = tips();
    act(() => target.blur());

    expect(before).toEqual([]);
    expect(during).toEqual([["Copy the address"]]);
    expect(tips()).toEqual([]);
  });

  it("Given a second line, then it shows under the first", async () => {
    const host = mount(
      <Tooltip words="Kevin Brooks" more="1:00 PM · 14 Park Row">
        <button type="button">Kevin</button>
      </Tooltip>,
    );

    await reach(host);

    expect(tips()).toEqual([["Kevin Brooks", "1:00 PM · 14 Park Row"]]);
  });

  it("Given `onlyIfCut`, then the words show when the text doesn't fit, and not when it does", async () => {
    const button = (
      <Tooltip words="Alexandria Montgomery" onlyIfCut>
        <button type="button">Alexandria Montgomery</button>
      </Tooltip>
    );
    const fits = mount(button);
    cutTo(fits, 200, 200);
    await reach(fits);
    const whenItFits = tips();
    clean();

    const cut = mount(button);
    cutTo(cut, 80, 200);
    await reach(cut);

    expect(whenItFits).toEqual([]);
    expect(tips()).toEqual([["Alexandria Montgomery"]]);
  });

  it("Given the menu folded to icons, then an item shows its name, and the browser's own slow tip is gone", async () => {
    const host = mount(<NavItem label="Customers" icon="users" href="/customers" collapsed />);

    const link = await reach(host);

    expect(tips()).toEqual([["Customers"]]);
    expect(link.hasAttribute("title")).toBe(false);
  });

  it("Given a mouse, then the words wait a moment, and go on a press; given a finger, then none", async () => {
    const press = vi.fn();
    const host = mount(
      <Tooltip words="Next day" delay={10}>
        <button type="button" onPointerDown={press} />
      </Tooltip>,
    );
    const button = host.querySelector("button");
    const point = (type: string, pointerType: string) =>
      act(() => {
        button?.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType }));
      });

    point("pointerover", "touch");
    await settle();
    const byFinger = tips();
    point("pointerout", "touch");
    point("pointerover", "mouse");
    const first = tips();
    await settle();
    const later = tips();
    point("pointerdown", "mouse");

    expect([byFinger, first]).toEqual([[], []]);
    expect(later).toEqual([["Next day"]]);
    expect(tips()).toEqual([]);
    expect(press).toHaveBeenCalledOnce();
  });

  it("Given Enter on a button the keyboard reached, then the words go: what it opened is not covered", async () => {
    const host = mount(
      <Tooltip words="Notifications">
        <button type="button" />
      </Tooltip>,
    );
    const button = await reach(host);
    const before = tips();
    act(() => button.click());

    expect([before, tips()]).toEqual([[["Notifications"]], []]);
  });

  it("Given Escape, then it closes", async () => {
    const host = mount(
      <Tooltip words="Next day">
        <button type="button" />
      </Tooltip>,
    );
    await reach(host);

    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(tips()).toEqual([]);
  });
});
