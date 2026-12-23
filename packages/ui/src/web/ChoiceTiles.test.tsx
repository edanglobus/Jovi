// @vitest-environment happy-dom
// B322, spec 2026-12-23-0044-web-setup-first-steps: one pick from tiles with an icon (a radio group).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { ChoiceTiles } from "./index";

const choices = [
  { value: "locksmith", label: "Locksmith", icon: <svg data-icon="key" /> },
  { value: "plumbing", label: "Plumbing", icon: <svg data-icon="droplets" /> },
] as const;

function mount(node: React.ReactElement) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    radios: () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')],
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

describe("@jovi/ui/web ChoiceTiles", () => {
  it("Given ChoiceTiles, then a named radio group holds a radio per choice with its icon, and only the picked one is checked", () => {
    const view = mount(
      <ChoiceTiles
        label="Your work"
        choices={choices}
        picked="plumbing"
        onPick={() => undefined}
      />,
    );

    const group = view.host.querySelector('[role="radiogroup"]');
    const name =
      group?.getAttribute("aria-label") ??
      document.getElementById(group?.getAttribute("aria-labelledby") ?? "")?.textContent;

    expect(name).toBe("Your work");
    expect(view.radios().map((one) => one.textContent)).toEqual(["Locksmith", "Plumbing"]);
    expect(view.radios().map((one) => one.getAttribute("aria-checked"))).toEqual(["false", "true"]);
    expect(view.radios()[0]?.querySelector('[data-icon="key"]')).not.toBeNull();
    view.done();
  });

  it("Given a press on a tile, then onPick gets its value; a press on the picked one keeps it", () => {
    const onPick = vi.fn();
    const view = mount(
      <ChoiceTiles label="Your work" choices={choices} picked="plumbing" onPick={onPick} />,
    );

    act(() => view.radios()[1]?.click());
    const again = onPick.mock.calls.length;
    act(() => view.radios()[0]?.click());

    expect(again).toBe(0);
    expect(onPick.mock.calls).toEqual([["locksmith"]]);
    view.done();
  });

  it("Given an error, then its line shows and the group points to it", () => {
    const view = mount(
      <ChoiceTiles
        label="Your work"
        choices={choices}
        picked={null}
        onPick={() => undefined}
        error="Pick the work you do most."
      />,
    );

    const group = view.host.querySelector('[role="radiogroup"]');
    const line = document.getElementById(group?.getAttribute("aria-describedby") ?? "");

    expect(line?.textContent).toBe("Pick the work you do most.");
    view.done();
  });

  // B472, spec 2026-12-23-1430-web-setup-last-steps (Step 4).
  it("Given a tile with a line and no icon, then both are its name, with a space between", () => {
    const view = mount(
      <ChoiceTiles
        label="Do you work with techs?"
        choices={[{ value: "alone", label: "I work alone", line: "Everything stays with you" }]}
        picked={null}
        onPick={() => undefined}
      />,
    );

    expect(view.radios()[0]?.textContent).toBe("I work alone Everything stays with you");
    expect(view.radios()[0]?.querySelector("[aria-hidden]")).toBeNull();
    view.done();
  });
});
