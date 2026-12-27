// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-27-0140-web-getting-around (Calendar).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CalendarDay, type CalendarDayProps } from ".";

const HOUR = 64;
const HOURS = Array.from({ length: 16 }, (_, i) => `hour ${8 + i}`);
const TODAY: CalendarDayProps = {
  label: "Saturday, December 26",
  fromHour: 8,
  hours: HOURS,
  now: { minute: 18 * 60 + 18, label: "6:18 PM" },
  columns: [{ id: "chris", name: "Chris Walker", line: "2 jobs", isPerson: true, blocks: [] }],
};
const { now: _now, ...WITHOUT_NOW } = TODAY;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (props: CalendarDayProps) => act(() => root.render(<CalendarDay {...props} />));
const box = () => host.querySelector(`[role="group"]`) as HTMLElement;

describe("CalendarDay opens at the current time", () => {
  it("Given today at 6:18 PM, then it opens on 4 PM, and earlier hours are a scroll up", () => {
    show(TODAY);

    const fourPm = (16 - 8) * HOUR;
    expect(box().scrollTop).toBeGreaterThan(fourPm - HOUR / 2);
    expect(box().scrollTop).toBeLessThan(fourPm);
  });

  it("Given today soon after the first hour, or a time outside the hours, then it opens at the first hour", () => {
    show({ ...TODAY, now: { minute: 9 * 60, label: "9:00 AM" } });
    expect(box().scrollTop).toBe(0);

    show({ ...TODAY, label: "Sunday", now: { minute: 5 * 60, label: "5:00 AM" } });
    expect(box().scrollTop).toBe(0);
  });

  it("Given the same day read again or a later minute, then it stays where the person scrolled", () => {
    show(TODAY);
    box().scrollTop = 100;

    show({ ...TODAY, columns: [], now: { minute: 19 * 60 + 40, label: "7:40 PM" } });

    expect(box().scrollTop).toBe(100);
  });

  it("Given a read that adds earlier hours, or drops them, then the same hours stay in view", () => {
    show(TODAY);
    const atNow = box().scrollTop;

    show({ ...TODAY, fromHour: 6, hours: ["hour 6", "hour 7", ...HOURS] });
    const wider = box().scrollTop;
    show(TODAY);

    expect(wider).toBe(atNow + 2 * HOUR);
    expect(box().scrollTop).toBe(atNow);
  });

  it("Given another day, then it opens at its first hour, and today opens at now again", () => {
    show(TODAY);
    const atNow = box().scrollTop;

    show({ ...WITHOUT_NOW, label: "Sunday, December 27" });
    const next = box().scrollTop;
    show(TODAY);

    expect(next).toBe(0);
    expect(box().scrollTop).toBe(atNow);
  });

  it("Given a day scrolled down, then the names stay in view", () => {
    show(TODAY);

    expect(host.querySelector("[data-head]")?.className).toMatch(/sticky top-0/);
  });
});
