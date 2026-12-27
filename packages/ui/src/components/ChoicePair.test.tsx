// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order (B858): I'll do it and Decide later.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../../testing/phone";
import { ChoicePair } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

describe("@jovi/ui ChoicePair", () => {
  it("Given two choices, then each is a checkbox by its words, the picked one is checked, and a press gives its value", () => {
    const onPick = vi.fn();
    const view = mount(
      <ChoicePair
        label="Who gets it"
        choices={[
          { value: "self", label: "I'll do it", picked: false },
          { value: "none", label: "Decide later", picked: true },
        ]}
        onPick={onPick}
      />,
    );

    const boxes = view.all("checkbox");
    press(boxes[0] as HTMLElement);

    expect(boxes.map(readAloud)).toEqual(["I'll do it", "Decide later"]);
    expect(boxes.map((box) => box.getAttribute("aria-checked"))).toEqual(["false", "true"]);
    expect(onPick).toHaveBeenCalledWith("self");
    view.done();
  });
});
