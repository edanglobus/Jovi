// B458 acceptance, "Against the month before". Spec: agent-os/specs/2026-12-23-0004-owner-insights-api
import { describe, expect, it } from "vitest";
import { sameDayBefore } from "./same-day";

describe("sameDayBefore", () => {
  it("given December 22, when the owner reads December, then the change is against November 1 to 22", () => {
    const before = sameDayBefore({ month: "2026-12", throughDay: 22, isRunning: true });

    expect(before).toEqual({ month: "2026-11", throughDay: 22 });
  });

  it("given a finished month, then the change is against the whole month before", () => {
    const longer = sameDayBefore({ month: "2026-11", throughDay: 30, isRunning: false });
    const overNewYear = sameDayBefore({ month: "2026-01", throughDay: 31, isRunning: false });

    expect(longer).toEqual({ month: "2026-10", throughDay: 31 });
    expect(overNewYear).toEqual({ month: "2025-12", throughDay: 31 });
  });

  it("given March 31, then the change is against February 1 to 28", () => {
    const before = sameDayBefore({ month: "2026-03", throughDay: 31, isRunning: true });

    expect(before).toEqual({ month: "2026-02", throughDay: 28 });
  });
});
