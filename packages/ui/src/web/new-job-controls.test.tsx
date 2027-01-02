// @vitest-environment happy-dom
// B380: the controls of the New job form: ChoiceChips, Select and the drawer's form
// parts. Spec: agent-os/specs/2026-12-23-0017-web-new-job-short
import { act, type ReactElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChoiceChips, DrawerMore, DrawerPicks, Input, Select } from "./index";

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
const radios = () => [...host.querySelectorAll<HTMLElement>('[role="radio"]')];
const button = (name: string) =>
  [...host.querySelectorAll("button")].find((one) => one.textContent === name);
const press = (target: HTMLElement | undefined) => act(() => target?.click());

const WORDS = ["Google", "Yelp", "Repeat"];
const choices = WORDS.map((label) => ({ value: label.toLowerCase(), label }));

function Types() {
  const [isAll, setIsAll] = useState(false);
  const more = isAll ? undefined : { label: "More", onMore: () => setIsAll(true) };
  return (
    <ChoiceChips
      label="Job type"
      choices={isAll ? choices : choices.slice(0, 2)}
      picked={null}
      onPick={() => undefined}
      more={more}
    />
  );
}

function Form() {
  const [open, setOpen] = useState(false);
  const words = { label: "Add price", title: "Price", hideLabel: "Hide" };
  return (
    <DrawerMore open={open} onOpenChange={setOpen} {...words}>
      <Input label="Amount" />
    </DrawerMore>
  );
}

describe("ChoiceChips", () => {
  it("Given `hideLabel`, then the words are for screen readers only and still name the group", () => {
    show(<ChoiceChips label="Source" hideLabel choices={choices} picked={null} onPick={vi.fn()} />);

    const group = host.querySelector('[role="radiogroup"]');
    const label = document.getElementById(group?.getAttribute("aria-labelledby") ?? "");
    expect(label?.textContent).toBe("Source");
    expect(label?.className).toContain("sr-only");
  });

  it("Given a picked chip, when another is pressed, then onPick gets it; when the picked one is pressed, then it gets null", () => {
    const onPick = vi.fn();
    show(<ChoiceChips label="Source" choices={choices} picked="yelp" onPick={onPick} />);

    press(radios()[0]);
    press(radios()[1]);

    expect(radios().map((one) => one.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
      "false",
    ]);
    expect(onPick.mock.calls).toEqual([["google"], [null]]);
  });

  it("Given More, when it is pressed and the rest shows, then the focus is on the first chip it brought", () => {
    show(<Types />);

    press(button("More"));

    expect(document.activeElement?.textContent).toBe("Repeat");
    expect(button("More")).toBeUndefined();
  });

  it("Given an error with its path, then it is read out, names its field and describes the group", () => {
    const words = { label: "Job type", error: "Required", errorPath: "jobTypeId" };
    show(<ChoiceChips {...words} choices={choices} picked={null} onPick={() => undefined} />);

    const line = host.querySelector('[role="alert"]');

    expect(line?.getAttribute("data-error")).toBe("jobTypeId");
    expect(host.querySelector('[role="radiogroup"]')?.getAttribute("aria-describedby")).toBe(
      line?.id,
    );
  });
});

describe("Select", () => {
  it("Given a label, options and an error, then the browser's list is named by the label, holds the options and is marked wrong", () => {
    show(<Select label="Length" options={choices} defaultValue="yelp" error="Required" />);
    const list = host.querySelector("select");

    expect(list?.labels?.[0]?.textContent).toBe("Length");
    expect([...(list?.options ?? [])].map((one) => one.text)).toEqual(WORDS);
    expect(list?.value).toBe("yelp");
    expect(list?.getAttribute("aria-invalid")).toBe("true");
    expect(host.querySelector('[role="alert"]')?.id).toBe(list?.getAttribute("aria-describedby"));
  });
});

describe("DrawerMore", () => {
  it("Given the link, when it is pressed, then the first field has the focus; when Hide is pressed, then the link has it", () => {
    show(<Form />);

    press(button("Add price"));
    const first = document.activeElement;
    press(button("Hide"));

    expect(first?.tagName).toBe("INPUT");
    expect(document.activeElement).toBe(button("Add price"));
  });
});

describe("DrawerPicks", () => {
  const items = [
    { id: "1", name: "Mike Tan", line: "Free" },
    { id: "2", name: "Dani Reyes" },
  ];

  it("Given onPick, then each person is a choice; without it, they are a plain list", () => {
    const onPick = vi.fn();
    show(<DrawerPicks label="Pick a tech" items={items} picked="1" onPick={onPick} />);
    press(radios()[1]);
    const names = radios().map((one) => one.textContent);

    show(<DrawerPicks label="Free techs" items={items} />);

    expect(onPick).toHaveBeenCalledWith("2");
    expect(names).toEqual(["Mike Tan Free", "Dani Reyes "]);
    expect(radios()).toEqual([]);
    expect(host.querySelectorAll("li")).toHaveLength(2);
  });
});
