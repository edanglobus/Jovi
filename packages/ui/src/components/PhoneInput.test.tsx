// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes (Phone, B621). The rule itself: @jovi/shared phone.test.ts.
import { act, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { mount, press, textElement } from "../../testing/phone";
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

const words = { label: "Country code", search: "Search", none: "No country.", close: "Cancel" };
let saved = "";
function AnyCountry({ start }: { start: string }) {
  const [phone, setPhone] = useState(start);
  saved = phone;
  return <PhoneInput label="Phone" value={phone} onChangeText={setPhone} countries={words} />;
}

// Spec: agent-os/specs/2026-12-26-1615-phone-any-country
describe("@jovi/ui PhoneInput with countries", () => {
  const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") ?? {};
  const type = (input: HTMLInputElement, text: string) =>
    act(() => {
      set?.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  function show(start = "") {
    const view = mount(<AnyCountry start={start} />);
    const field = () => view.host.querySelector("input") as HTMLInputElement;
    const code = () => view.host.querySelector('[role="button"]') as HTMLElement;
    const search = () => document.querySelector('input[placeholder="Search"]') as HTMLInputElement;
    return { ...view, field, code, search };
  }

  it("Given a number typed, when Israel is found by its code and pressed, then the number stays, the code shows and the list is gone", () => {
    const view = show();
    expect(view.code().getAttribute("aria-label")).toBe("Country code, +1");
    type(view.field(), "050-123-4567");

    press(view.code());
    type(view.search(), "972");
    press(textElement(document.body, "Israel"));

    expect(saved).toBe("+972 050-123-4567");
    expect(view.field().value).toBe("050-123-4567");
    expect(view.code().getAttribute("aria-label")).toBe("Country code, +972");
    expect(view.search()).toBeNull();
    view.done();
  });

  it("Given a search that finds nothing, then the list says so", () => {
    const view = show();
    press(view.code());
    type(view.search(), "xyz");

    expect(document.body.textContent).toContain("No country.");
    view.done();
  });

  it("Given a saved phone abroad, then its code and number show apart; a US one shows as before", () => {
    const abroad = show("+972501234567");
    expect(abroad.field().value).toBe("501234567");
    expect(abroad.code().textContent).toContain("+972");
    abroad.done();

    const home = show("718-555-0142");
    expect(home.field().value).toBe("718-555-0142");
    home.done();
  });
});
