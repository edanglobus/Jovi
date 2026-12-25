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
