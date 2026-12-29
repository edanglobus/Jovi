// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-27-0140-web-getting-around (Calendar).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarDay, type CalendarDayProps } from ".";
import { hourHeightIn } from "./CalendarDay";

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

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look, "The whole window on the web" (B952)
  it("Given `isFull`, then the hours scroll in a box as high as the one around it", () => {
    show({ ...TODAY, isFull: true });

    expect(box().className).toContain("h-full");
    expect(box().className).not.toContain("max-h-");
    expect(box().className).toContain("overflow-auto");
  });

  it("Given a box with room to spare, then a short day has higher hours; a long day keeps them and scrolls", () => {
    expect(hourHeightIn(888, 10)).toBe(80);
    expect(hourHeightIn(500, 10)).toBe(64);
    expect(hourHeightIn(0, 0)).toBe(64);
  });

  it("Given a day scrolled down, then the names stay in view", () => {
    show(TODAY);

    expect(host.querySelector("[data-head]")?.className).toMatch(/sticky top-0/);
  });
});

// Spec: agent-os/specs/2026-12-27-2100-job-pages
describe("CalendarDay's button on a block", () => {
  const callIn = (of: number) => {
    const button = { label: "Call Alexandria", name: "Call Alexandria", href: "tel:+13125550142" };
    const job = {
      id: "a",
      startMinute: 15 * 60,
      minutes: 90,
      title: "Grace Kim",
      line: "Rekey",
      look: "open" as const,
      onOpen: vi.fn(),
      button,
      lane: { lane: 0, of },
    };
    show({ ...TODAY, columns: TODAY.columns.map((column) => ({ ...column, blocks: [job] })) });
    return host.querySelector('[href="tel:+13125550142"]');
  };

  it("Given a job beside another one, then its button has no icon and cuts a long name; alone it has its icon", () => {
    const alone = callIn(1)?.querySelector("svg");
    const beside = callIn(2);

    expect(alone).not.toBeNull();
    expect(beside?.querySelector("svg")).toBeNull();
    expect(beside?.textContent).toBe("Call Alexandria");
    expect(beside?.className).toContain("max-w-full");
  });
});
