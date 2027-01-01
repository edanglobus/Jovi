// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Filters on the web" (B945): the first and the last day.
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type DaySpan, DaySpanPicker } from "./index";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const WORDS = { earlier: "Earlier month", later: "Later month" };
let host: HTMLDivElement;
let now: DaySpan | null;
let root: ReturnType<typeof createRoot>;

function Held({ first }: { first: DaySpan | null }) {
  const [value, setValue] = useState(first);
  now = value;
  return <DaySpanPicker value={value} onValueChange={setValue} today="2027-01-01" words={WORDS} />;
}
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const show = (first: DaySpan | null = null) => act(() => root.render(<Held first={first} />));
const day = (one: string) => host.querySelector<HTMLButtonElement>(`[data-day="${one}"]`);
const press = (one: string) => act(() => day(one)?.click());
const months = () =>
  [...host.querySelectorAll("table")].map((one) => one.ariaLabel ?? one.getAttribute("aria-label"));

describe("DaySpanPicker", () => {
  it("Given no days, then last month and this one show", () => {
    show();
    expect(months()).toEqual(["December 2026", "January 2027"]);
  });

  it("Given one press, then it is that day; the next makes a span in either order, and a third starts again", () => {
    show();
    press("2026-12-20");
    expect(now).toEqual({ from: "2026-12-20", to: "2026-12-20" });
    press("2026-12-14");
    expect(now).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(day("2026-12-16")?.getAttribute("aria-pressed")).toBe("true");
    press("2026-12-29");
    expect(now).toEqual({ from: "2026-12-29", to: "2026-12-29" });
  });

  it("Given the arrows, then both months move, and Tab still reaches one day", () => {
    show({ from: "2026-12-14", to: "2026-12-20" });
    const later = host.querySelector<HTMLButtonElement>('[aria-label="Later month"]');
    act(() => later?.click());
    expect(months()).toEqual(["January 2027", "February 2027"]);
    expect(host.querySelectorAll('[data-day][tabindex="0"]')).toHaveLength(1);
  });

  it("Given an arrow key at the end of the last month, then the next month comes and has the focus", () => {
    show({ from: "2027-01-31", to: "2027-01-31" });
    const key = (name: string) =>
      act(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: name, bubbles: true }),
        );
      });
    act(() => day("2027-01-31")?.focus());
    key("PageDown");
    key("PageDown");
    expect(months()).toEqual(["February 2027", "March 2027"]);
    expect(document.activeElement?.getAttribute("data-day")).toBe("2027-03-28");
  });
});
