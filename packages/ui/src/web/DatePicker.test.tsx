// @vitest-environment happy-dom
// B625, spec 2026-12-25-1700-qa-form-fixes: a day picked from a month, never typed.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatePicker } from "./index";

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

const picked = vi.fn();
function Field({ start = "", min }: { start?: string; min?: string }) {
  const [day, setDay] = useState(start);
  return (
    <DatePicker
      label="Day"
      name="day"
      placeholder="Pick a day"
      today="2026-12-25"
      min={min}
      value={day}
      onValueChange={(next) => {
        picked(next);
        setDay(next);
      }}
      words={{ earlier: "Earlier month", later: "Later month", today: "Today" }}
    />
  );
}
const trigger = () => host.querySelector('[name="day"]') as HTMLButtonElement;
const day = (name: string) =>
  document.querySelector<HTMLButtonElement>(`[data-day="${name}"]`) as HTMLButtonElement;
const month = () => document.querySelector("table")?.getAttribute("aria-label");
const named = (name: string) =>
  document.querySelector(`[aria-label="${name}"]`) as HTMLButtonElement;
const open = async () => {
  await act(async () => trigger().click());
};
const press = async (key: string) => {
  await act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
  });
};

describe("@jovi/ui/web DatePicker", () => {
  it("Given no day, then the field says Pick a day; when a day of the month is pressed, then it says it in words and the month closes", async () => {
    act(() => root.render(<Field />));
    expect(trigger().textContent).toBe("Pick a day");

    await open();
    expect(month()).toBe("December 2026");
    await act(async () => day("2026-12-27").click());

    expect(picked).toHaveBeenLastCalledWith("2026-12-27");
    expect(trigger().textContent).toBe("Sun, Dec 27");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    await open();
    await act(async () => day("2026-12-25").click());
    expect(trigger().textContent).toBe("Today, Dec 25");
  });

  it("Given a first day, then the days before it are off and there is no earlier month; Later month goes on, over the year too", async () => {
    act(() => root.render(<Field min="2026-12-25" />));
    await open();

    expect(day("2026-12-24").disabled).toBe(true);
    expect(day("2026-12-25").disabled).toBe(false);
    expect(named("Earlier month").getAttribute("aria-disabled")).toBe("true");
    await act(async () => named("Later month").click());
    expect(month()).toBe("January 2027");
    await act(async () => day("2027-01-04").click());

    expect(trigger().textContent).toBe("Mon, Jan 4, 2027");
  });

  it("Given the open month, when keys are pressed, then the focus moves by day, week and month, and never before the first day", async () => {
    act(() => root.render(<Field start="2026-12-30" min="2026-12-25" />));
    await open();
    act(() => day("2026-12-30").focus());
    const now = () => (document.activeElement as HTMLElement).dataset.day;

    await press("ArrowRight");
    expect(now()).toBe("2026-12-31");
    await press("ArrowDown");
    expect(now()).toBe("2027-01-07");
    await press("ArrowUp");
    expect(now()).toBe("2026-12-31");
    await press("PageDown");
    await press("PageDown");
    expect(now()).toBe("2027-02-28");
    await press("Home");
    expect(now()).toBe("2027-02-22");
    await press("PageUp");
    await press("PageUp");
    expect(now()).toBe("2026-12-25");
  });

  it("Given the first day, when an arrow key can't go back and Later month is pressed, then the focus stays on that button", async () => {
    act(() => root.render(<Field start="2026-12-25" min="2026-12-25" />));
    await open();
    act(() => day("2026-12-25").focus());
    await press("ArrowLeft");

    act(() => named("Later month").focus());
    await act(async () => named("Later month").click());

    expect(month()).toBe("January 2027");
    expect(document.activeElement).toBe(named("Later month"));
  });

  it("Given the open month, when Escape is pressed, then it closes and nothing is picked", async () => {
    act(() => root.render(<Field />));
    await open();
    act(() => day("2026-12-27").focus());

    await press("Escape");

    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(trigger().textContent).toBe("Pick a day");
  });
});
