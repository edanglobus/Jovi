// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud, textElement } from "../../testing/phone";
import { Checkbox } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

describe("@jovi/ui Checkbox", () => {
  it("Given a press on the box or on its label, then onCheckedChange gets the new value once; given disabled, then it does not run", () => {
    const onCheckedChange = vi.fn();
    const view = mount(<Checkbox label="Paid in cash" onCheckedChange={onCheckedChange} />);

    press(view.one("checkbox"));
    expect(onCheckedChange.mock.calls).toEqual([[true]]);
    press(textElement(view.host, "Paid in cash"));
    expect(onCheckedChange.mock.calls).toEqual([[true], [false]]);

    view.show(<Checkbox label="Paid in cash" onCheckedChange={onCheckedChange} disabled />);
    press(view.one("checkbox"));
    press(textElement(view.host, "Paid in cash"));
    expect(onCheckedChange).toHaveBeenCalledTimes(2);
    expect(view.one("checkbox").getAttribute("aria-disabled")).toBe("true");
    view.done();
  });

  it("Given checked from the caller, then a press does not change the box by itself; given defaultChecked, then it does", () => {
    const held = mount(<Checkbox label="Paid in cash" checked={false} />);
    press(held.one("checkbox"));
    expect(held.one("checkbox").getAttribute("aria-checked")).toBe("false");
    held.show(<Checkbox label="Paid in cash" checked />);
    expect(held.one("checkbox").getAttribute("aria-checked")).toBe("true");
    held.done();

    const free = mount(<Checkbox label="Paid in cash" defaultChecked />);
    expect(free.one("checkbox").getAttribute("aria-checked")).toBe("true");
    press(free.one("checkbox"));
    expect(free.one("checkbox").getAttribute("aria-checked")).toBe("false");
    free.done();
  });

  it("Given indeterminate, then it is announced as mixed with the minus icon, and a press gives true", () => {
    const onCheckedChange = vi.fn();
    const view = mount(
      <Checkbox label="All jobs" indeterminate onCheckedChange={onCheckedChange} />,
    );
    const box = view.one("checkbox");
    const mixed = box.getAttribute("aria-checked");
    const icons = [box.querySelector(".lucide-minus"), box.querySelector(".lucide-check")];

    press(box);

    expect(mixed).toBe("mixed");
    expect(icons[0]).not.toBeNull();
    expect(icons[1]).toBeNull();
    expect(onCheckedChange.mock.calls).toEqual([[true]]);
    view.done();
  });

  it("Given a Checkbox with or without hideLabel, then the label names it", () => {
    const view = mount(<Checkbox label="Paid in cash" />);
    expect(readAloud(view.one("checkbox"))).toBe("Paid in cash");

    view.show(<Checkbox label="Paid in cash" hideLabel />);

    expect(readAloud(view.one("checkbox"))).toBe("Paid in cash");
    expect(view.host.textContent).toBe("");
    view.done();
  });
});
