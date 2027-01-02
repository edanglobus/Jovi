// @vitest-environment happy-dom
// B1025, spec 2027-01-02-0810-row-button.
import { describe, expect, it, vi } from "vitest";
import { mount, press } from "../../testing/phone";
import { RowButton } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

describe("@jovi/ui RowButton", () => {
  it("Given RowButton, then it is a button that says what it changes, and a press calls onPress", () => {
    const onPress = vi.fn();
    const view = mount(
      <RowButton aria-label="Change the tech" onPress={onPress}>
        Change
      </RowButton>,
    );
    const button = view.one("button");
    press(button);

    expect(button.textContent).toBe("Change");
    expect(button.getAttribute("aria-label")).toBe("Change the tech");
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });

  it("Given it is off, then a press does nothing", () => {
    const onPress = vi.fn();
    const view = mount(
      <RowButton icon="plus" disabled onPress={onPress}>
        Add
      </RowButton>,
    );
    press(view.one("button"));

    expect(onPress).not.toHaveBeenCalled();
    view.done();
  });
});
