// Spec: agent-os/specs/2027-01-02-0100-steady-forms (B1001): the phone's own clock can be read on every page.
import { describe, expect, it, vi } from "vitest";
import app from "../../../app.json";

vi.mock("react", async (load) => ({
  ...(await load<object>()),
  useSyncExternalStore: (_: unknown, read: () => unknown) => read(),
}));

describe("the phone's clock", () => {
  it("Given two pages ask for a white clock, then it is white until both are gone", async () => {
    const { askLightClock, useIsLightClock } = await import("./clock-store");
    const seen = [useIsLightClock()];
    const first = askLightClock();
    const second = askLightClock();

    first();
    seen.push(useIsLightClock());
    second();
    seen.push(useIsLightClock());

    expect(seen).toEqual([false, true, false]);
  });

  it("Given the iPhone app, then its pages may set the clock's color (iOS 27 takes it only so)", () => {
    expect(app.expo.ios.infoPlist.UIViewControllerBasedStatusBarAppearance).toBe(true);
  });
});
