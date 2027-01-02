// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1646-phone-jobs-v4 (B505), "Shared parts". Sizes and the row: visual/phone-jobs.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { FilterChips } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const chips = [
  { id: "all", label: "All", on: true },
  { id: "needs_you", label: "Needs you 3", on: false },
];

/** `aria-selected` or `aria-pressed`: what the chip says about being on. */
const saysOn = (chip: HTMLElement) =>
  chip.getAttribute("aria-selected") ?? chip.getAttribute("aria-pressed");

describe("@jovi/ui FilterChips", () => {
  it("Given `FilterChips`, then each chip is a button that says if it is on, in a row with a name", () => {
    const view = mount(<FilterChips label="Show" chips={chips} onPress={() => undefined} />);

    const buttons = view.all("button");

    expect(buttons.map(readAloud)).toEqual(["All", "Needs you 3"]);
    expect(buttons.map(saysOn)).toEqual(["true", "false"]);
    expect(view.host.querySelector('[aria-label="Show"]')).not.toBeNull();
    view.done();
  });

  it("Given a chip, when it is pressed, then `onPress` gets its id", () => {
    const onPress = vi.fn();
    const view = mount(<FilterChips label="Show" chips={chips} onPress={onPress} />);

    press(view.all("button")[1] as HTMLElement);

    expect(onPress.mock.calls).toEqual([["needs_you"]]);
    view.done();
  });

  it("Given a picked chip, then it is read as what a press does, and a press gives its id (B1002)", () => {
    const onPress = vi.fn();
    const picked = [{ id: "rekey", label: "Rekey", on: true, removeLabel: "Remove Rekey" }];
    const view = mount(<FilterChips label="Picked" chips={picked} onPress={onPress} />);

    const chip = view.all("button")[0] as HTMLElement;
    press(chip);

    expect(chip.getAttribute("aria-label")).toBe("Remove Rekey");
    expect(chip.textContent).toBe("Rekey");
    expect(onPress.mock.calls).toEqual([["rekey"]]);
    view.done();
  });
});
