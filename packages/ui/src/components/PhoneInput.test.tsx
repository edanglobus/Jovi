// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes (Phone, B621). The rule itself: @jovi/shared phone.test.ts.
import { act, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { PhoneInput } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

function Field() {
  const [phone, setPhone] = useState("");
  return <PhoneInput label="Phone" value={phone} onChangeText={setPhone} />;
}

describe("@jovi/ui PhoneInput", () => {
  it("Given digits typed or a number pasted, then the field shows 718-555-0142", () => {
    const view = mount(<Field />);
    const input = view.host.querySelector("input") as HTMLInputElement;
    const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") ?? {};
    const type = (text: string) => {
      act(() => {
        set?.call(input, text);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      return input.value;
    };

    expect(type("7185")).toBe("718-5");
    expect(type("+1 (718) 555-0142")).toBe("718-555-0142");
    view.done();
  });
});
