// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Appearance page, B672): one pick from
// small pictures with a name under each. Same props as ChoiceTiles, with `picture`.
import { readFileSync } from "node:fs";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PictureChoices } from "./index";

const choices = [
  { value: "light", label: "Light", picture: <span data-picture="light">Aa</span> },
  { value: "dark", label: "Dark", picture: <span data-picture="dark">Aa</span> },
  { value: "device", label: "Same as device", picture: <span data-picture="device">Aa</span> },
] as const;

let done: (() => void) | undefined;
afterEach(() => {
  done?.();
  done = undefined;
});

function mount(node: React.ReactElement) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  done = () => {
    act(() => root.unmount());
    host.remove();
  };
  act(() => root.render(node));
  return { host, radios: () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')] };
}

/** What a screen reader says for a part: its label, else its words without the hidden ones. */
function nameOf(node: Element | null | undefined): string {
  const label = node?.getAttribute("aria-label");
  if (label) return label;
  const by = node?.getAttribute("aria-labelledby");
  if (by)
    return by
      .split(/\s+/)
      .map((id) => nameOf(document.getElementById(id)))
      .join(" ");
  const copy = node?.cloneNode(true) as Element | undefined;
  for (const hidden of copy?.querySelectorAll('[aria-hidden="true"]') ?? []) hidden.remove();
  return copy?.textContent?.trim() ?? "";
}

describe("@jovi/ui/web PictureChoices", () => {
  it("Given a screen reader, when Look is used, then it is one group of radio choices and the picked one is said", () => {
    const view = mount(
      <PictureChoices label="Look" choices={choices} picked="dark" onPick={() => undefined} />,
    );

    const groups = [...view.host.querySelectorAll('[role="radiogroup"]')];

    expect(groups.map(nameOf)).toEqual(["Look"]);
    expect(view.radios().map(nameOf)).toEqual(["Light", "Dark", "Same as device"]);
    expect(view.radios().map((one) => one.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
      "false",
    ]);
  });

  it("Given the small pictures, then each shows and none is read out", () => {
    const view = mount(
      <PictureChoices label="Look" choices={choices} picked="light" onPick={() => undefined} />,
    );

    const pictures = [...view.host.querySelectorAll("[data-picture]")];

    expect(pictures.map((one) => one.getAttribute("data-picture"))).toEqual([
      "light",
      "dark",
      "device",
    ]);
    expect(pictures.every((one) => one.closest('[aria-hidden="true"]') !== null)).toBe(true);
  });

  it("Given a press on a picture, then onPick gets its value; a press on the picked one does nothing", () => {
    const onPick = vi.fn();
    const view = mount(
      <PictureChoices label="Look" choices={choices} picked="light" onPick={onPick} />,
    );

    act(() => view.radios()[0]?.click());
    act(() => view.radios()[1]?.click());

    expect(onPick.mock.calls).toEqual([["dark"]]);
  });

  it("Given a keyboard, when an arrow key is pressed on the picked one, then the pick moves to the next", async () => {
    const onPick = vi.fn();
    const view = mount(
      <PictureChoices label="Look" choices={choices} picked="light" onPick={onPick} />,
    );
    act(() => view.radios()[0]?.focus());

    // Base UI moves the focus, and the pick with it, a moment after the key.
    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
      );
    });

    expect(onPick.mock.calls).toEqual([["dark"]]);
  });

  // Spec: agent-os/specs/2027-01-02-0745-background-groups (B1022)
  it("Given two parts, then each has its title, it is still one group of radio choices, and a press in the other part is picked", () => {
    const onPick = vi.fn();
    const groups = [
      { title: "Regular", choices: choices.slice(0, 2) },
      { title: "Special", choices: choices.slice(2) },
    ];
    const view = mount(
      <PictureChoices label="Look" groups={groups} picked="dark" onPick={onPick} />,
    );

    act(() => view.radios()[2]?.click());

    expect(view.host.querySelectorAll('[role="radiogroup"]')).toHaveLength(1);
    expect([...view.host.querySelectorAll("h3")].map(nameOf)).toEqual(["Regular", "Special"]);
    expect(view.radios().map(nameOf)).toEqual(["Light", "Dark", "Same as device"]);
    expect(onPick.mock.calls).toEqual([["device"]]);
  });

  it("Given the design system, then PictureChoices has a Web/PictureChoices story", () => {
    const story = readFileSync(`${import.meta.dirname}/PictureChoices.stories.tsx`, "utf8");

    expect(story).toContain('title: "Web/PictureChoices"');
  });
});
