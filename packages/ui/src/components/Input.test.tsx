// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { mount, textElement } from "../../testing/phone";
import { Input } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const field = (host: HTMLElement) => host.querySelector("input") as HTMLInputElement;

/** Types the way a browser does: React listens to the native setter. */
function type(input: HTMLInputElement, text: string) {
  const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") ?? {};
  act(() => {
    set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

// Text comes from a value, as with `t()`: lint refuses raw text outside a <Text>.
const FORGOT = "Forgot?";
const SHOW = "Show";

describe("@jovi/ui Input", () => {
  it("Given an Input, then its label is above it and names it; given hideLabel, then the label is not drawn and still names it", () => {
    const view = mount(<Input label="Client name" />);
    const label = textElement(view.host, "Client name");

    const order = label.compareDocumentPosition(field(view.host));

    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // aria-label, not aria-labelledby: iOS reads only the first.
    expect(field(view.host).getAttribute("aria-label")).toBe("Client name");

    view.show(<Input label="Client name" hideLabel />);
    expect(view.host.textContent).toBe("");
    expect(field(view.host).getAttribute("aria-label")).toBe("Client name");
    view.done();
  });

  // Spec: agent-os/specs/2026-12-24-0643-phone-estimates (B485)
  it("Given an Input with an accessibilityLabel, then the short label is drawn and the longer one names the field", () => {
    const view = mount(<Input label="Price" accessibilityLabel="Price of Smart lock" />);

    expect(view.host.textContent).toBe("Price");
    expect(field(view.host).getAttribute("aria-label")).toBe("Price of Smart lock");
    view.done();
  });

  it("Given error, then the text is under the field and the error is read with the field, after the caller's own hint", () => {
    const view = mount(
      <Input label="Phone" accessibilityHint="Ten digits" error="Enter a phone number" />,
    );
    const error = textElement(view.host, "Enter a phone number");

    const order = field(view.host).compareDocumentPosition(error);

    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(field(view.host).dataset.hint).toMatch(/^Ten digits\b.*\bEnter a phone number$/);

    view.show(<Input label="Phone" error="Enter a phone number" />);
    expect(field(view.host).dataset.hint).toBe("Enter a phone number");
    view.done();
  });

  it("Given a value typed, then onChangeText gets it; given disabled, then it cannot be edited and is announced as disabled", () => {
    const onChangeText = vi.fn();
    const view = mount(<Input label="Client name" onChangeText={onChangeText} />);

    type(field(view.host), "Dana");
    expect(onChangeText.mock.calls).toEqual([["Dana"]]);

    view.show(<Input label="Client name" onChangeText={onChangeText} disabled />);
    const input = field(view.host);
    expect(input.readOnly || input.disabled).toBe(true);
    expect(input.getAttribute("aria-disabled")).toBe("true");
    view.done();
  });

  // B450, spec 2026-12-22-2330-log-in-v4.
  it("Given hint, then it shows under the field and is read with it; with an error too, then the error replaces it", () => {
    const view = mount(<Input label="Phone" hint="For your team to call you." />);
    expect(textElement(view.host, "For your team to call you.")).toBeTruthy();
    expect(field(view.host).dataset.hint).toBe("For your team to call you.");

    view.show(<Input label="Phone" hint="For your team to call you." error="Too short" />);
    expect(view.host.textContent).not.toContain("For your team");
    expect(field(view.host).dataset.hint).toBe("Too short");
    view.done();
  });

  it("Given labelEnd and end, then both show, and labelEnd stands on the label's row, never over the field", () => {
    const view = mount(<Input label="Password" labelEnd={<b>{FORGOT}</b>} end={<i>{SHOW}</i>} />);
    const forgot = textElement(view.host, FORGOT);

    const order = field(view.host).compareDocumentPosition(forgot);

    expect(order & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(view.host.textContent).toContain(SHOW);
    view.done();
  });

  it("Given hintEnd, then it stands across from the line under the field and stays with an error", () => {
    const view = mount(<Input label="Phone" hint="Too short" hintEnd={<b>{FORGOT}</b>} />);

    const withHint = view.host.textContent;
    view.show(<Input label="Phone" error="Required" hintEnd={<b>{FORGOT}</b>} />);

    expect(withHint).toBe(`PhoneToo short${FORGOT}`);
    expect(view.host.textContent).toBe(`PhoneRequired${FORGOT}`);
    view.done();
  });

  // B328, spec 2026-12-22-2308-help-screens.
  it("Given multiline, then the field takes more than one line and keeps its label", () => {
    const view = mount(<Input label="Send feedback" hideLabel multiline />);

    const area = view.host.querySelector("textarea");

    expect(area?.getAttribute("aria-label")).toBe("Send feedback");
    view.done();
  });
});
