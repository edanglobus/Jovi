// @vitest-environment happy-dom
// B621, spec 2026-12-25-1700-qa-form-fixes: a phone takes its shape while it is typed.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PhoneInput } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

function Field({ start = "" }: { start?: string }) {
  const [value, setValue] = useState(start);
  return <PhoneInput label="Phone" value={value} onValueChange={setValue} />;
}
const field = () => host.querySelector("input") as HTMLInputElement;

/** What the browser does: the new text, the caret, then the event. */
function change(text: string, caret = text.length) {
  const write = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    write?.call(field(), text);
    field().setSelectionRange(caret, caret);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("@jovi/ui/web PhoneInput", () => {
  it("Given digits typed one after the other, then the field shows them as 718-555-0142 with the caret at the end", () => {
    act(() => root.render(<Field />));

    for (const digit of "7185550142") change(field().value + digit);

    expect(field().value).toBe("718-555-0142");
    expect(field().selectionStart).toBe(12);
    expect(field().type).toBe("tel");
  });

  it("Given a whole number, when a digit in the middle is deleted, then the caret stays there", () => {
    act(() => root.render(<Field start="718-555-0142" />));

    // 718-|55-0142: the first 5 went.
    change("718-55-0142", 4);

    expect(field().value).toBe("718-550-142");
    expect(field().selectionStart).toBe(3);
  });

  it("Given a pasted +1 (718) 555-0142, then it shows as 718-555-0142", () => {
    act(() => root.render(<Field />));

    change("+1 (718) 555-0142");

    expect(field().value).toBe("718-555-0142");
    expect(field().selectionStart).toBe(12);
  });
});

let saved = "";
function AnyCountry({ start = "" }: { start?: string }) {
  const [value, setValue] = useState(start);
  saved = value;
  return (
    <PhoneInput
      label="Phone"
      value={value}
      onValueChange={setValue}
      countries={{ label: "Country code" }}
    />
  );
}

// Spec: agent-os/specs/2026-12-26-1615-phone-any-country
describe("@jovi/ui/web PhoneInput with countries", () => {
  const list = () => host.querySelector("select") as HTMLSelectElement;
  const pick = (country: string) =>
    act(() => {
      list().value = country;
      list().dispatchEvent(new Event("change", { bubbles: true }));
    });

  it("Given a number typed, when Israel is picked in the list named Country code, then the number stays", () => {
    act(() => root.render(<AnyCountry />));
    expect(list().getAttribute("aria-label")).toBe("Country code");
    expect(list().value).toBe("United States");
    change("050-123-4567");

    pick("Israel");

    expect(saved).toBe("+972 050-123-4567");
    expect(field().value).toBe("050-123-4567");
    expect(host.textContent).toContain("+972");
  });

  it("Given a whole number pasted, then its country is picked and the rest stays, with the caret at the end", () => {
    act(() => root.render(<AnyCountry />));

    change("+972 50-123-4567");

    expect(list().value).toBe("Israel");
    expect(field().value).toBe("50-123-4567");
    expect(field().selectionStart).toBe(11);
  });

  it("Given a number abroad, when a digit in the middle is deleted, then the caret stays there", () => {
    act(() => root.render(<AnyCountry start="+972 050-123-4567" />));

    change("050-13-4567", 5);

    expect(field().value).toBe("050-13-4567");
    expect(field().selectionStart).toBe(5);
  });

  it("Given a US number, then it takes its shape as before", () => {
    act(() => root.render(<AnyCountry />));
    for (const digit of "7185550142") change(field().value + digit);

    expect(saved).toBe("718-555-0142");
    expect(field().value).toBe("718-555-0142");
  });
});
