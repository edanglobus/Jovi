// @vitest-environment happy-dom
// B859: PickCard and MatchList of the New job form. Spec: agent-os/specs/2026-12-27-1120-new-job-any-order
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MatchList, PickCard, PickRows } from "./index";

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const show = (node: ReactElement) => act(() => root.render(node));
const all = (role: string) => [...host.querySelectorAll<HTMLElement>(`[role="${role}"]`)];
const checked = (one: HTMLElement) => one.getAttribute("aria-checked");
const press = (target: HTMLElement | undefined) => act(() => target?.click());

describe("PickCard", () => {
  const card = (onPress = vi.fn(), onChoose = vi.fn()) => (
    <PickCard
      title="Who gets it"
      aside="Bo is busy then"
      isAsideWarning
      onChoose={onChoose}
      choices={[
        { value: "me", label: "I'll do it", picked: false },
        { value: "none", label: "Decide later", picked: true },
      ]}
    >
      <PickRows
        onPress={onPress}
        rows={[
          { id: "all", title: "Nobody is free now", icon: "users", checked: null },
          { id: "mike", title: "Mike Tan", line: "Free", checked: true },
          { id: "bo", title: "Bo Lind", line: "On a job now", tone: "warning", checked: false },
        ]}
      />
    </PickCard>
  );

  it("Given rows, then each that can be picked is a checkbox with its line, and words alone are not", () => {
    show(card());

    expect(all("checkbox").map(checked)).toEqual(["true", "false"]);
    expect(all("checkbox")[1]?.textContent).toContain("Bo Lind On a job now");
    expect(host.textContent).toContain("Nobody is free now");
    expect(all("status")[0]?.textContent).toBe("Bo is busy then");
  });

  it("Given a press on a row or a choice, also a picked one, then it is told which", () => {
    const [onPress, onChoose] = [vi.fn(), vi.fn()];
    show(card(onPress, onChoose));

    press(all("checkbox")[0]);
    press(all("radio")[1]);

    expect(all("radio").map(checked)).toEqual(["false", "true"]);
    expect(onPress.mock.calls).toEqual([["mike"]]);
    expect(onChoose.mock.calls).toEqual([["none"]]);
  });

  it("Given a screen reader, then the card and its choices are named by the title", () => {
    show(card());

    const title = host.querySelector("h3")?.id;
    expect(host.querySelector("section")?.getAttribute("aria-labelledby")).toBe(title);
    expect(all("radiogroup")[0]?.getAttribute("aria-labelledby")).toBe(title);
  });
});

describe("MatchList", () => {
  it("Given matches, then each is a button that tells its id, with what is left under them", () => {
    const onPick = vi.fn();
    show(
      <MatchList
        label="Customers"
        items={[
          { id: "maria", title: "Maria Lopez", line: "4 jobs" },
          { id: "sam", title: "Sam Reed" },
        ]}
        onPick={onPick}
        more="2 more"
      />,
    );

    const buttons = [...host.querySelectorAll("button")];
    press(buttons[1]);

    expect(host.querySelector("ul")?.getAttribute("aria-label")).toBe("Customers");
    expect(buttons.map((one) => one.textContent)).toEqual(["Maria Lopez 4 jobs", "Sam Reed "]);
    expect(host.textContent).toContain("2 more");
    expect(onPick.mock.calls).toEqual([["sam"]]);
  });
});
