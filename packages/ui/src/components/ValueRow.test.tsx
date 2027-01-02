// @vitest-environment happy-dom
// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes (B1033), pictures 133 and 134.
import { describe, expect, it, vi } from "vitest";
import { mount, press } from "../../testing/phone";
import { SideField, ValueRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

describe("@jovi/ui ValueRow", () => {
  it("Given nothing is filled in, when its name or its Add is pressed, then it opens once, and a screen reader hears one button", () => {
    const open = vi.fn();
    const view = mount(<ValueRow icon="tag" label="Source" value="" add="Add" onPress={open} />);
    const name = [...view.host.querySelectorAll<HTMLElement>('[dir="auto"]')][0] as HTMLElement;

    press(name);
    const byName = open.mock.calls.length;
    press(view.one("button"));

    expect(name.textContent).toBe("Source");
    expect(byName).toBe(1);
    expect(open).toHaveBeenCalledTimes(2);
    view.done();
  });
});

describe("@jovi/ui SideField", () => {
  it("Given a note of more lines, then its first line stands beside its name", () => {
    const view = mount(<SideField label="Note" placeholder="Add" multiline />);

    expect(view.host.querySelector("textarea")?.getAttribute("data-class")).toContain("py-2");
    view.done();
  });
});
