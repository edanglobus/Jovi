// Spec: agent-os/specs/2026-12-26-2200-no-location-question (B801)
import { afterEach, expect, it, vi } from "vitest";
import type * as StatusPoint from "./status-point";
import { planMove } from "./status-point";

const loads = vi.hoisted(() => vi.fn());

// A new build: the location library is there, and the person allowed it before.
vi.mock("expo", () => ({ requireOptionalNativeModule: () => ({}) }));
vi.mock("./status-point", async (original) => {
  const real = await original<typeof StatusPoint>();
  const allowed: StatusPoint.PhoneLocation = {
    status: async () => "granted",
    ask: async () => "granted",
    current: async () => ({ lat: 40.7, lng: -74 }),
  };
  return {
    ...real,
    pickPhoneLocation: (hasModule: boolean) =>
      real.pickPhoneLocation(hasModule, () => {
        loads();
        return allowed;
      }),
  };
});

afterEach(() => loads.mockClear());

it("Given a phone that allowed location before, when the app starts, then the library is never loaded, and On my way and Arrived go with no question and no point", async () => {
  const { phoneLocation } = await import("./hooks/phone-location");

  const plans = [
    await planMove("on_the_way", phoneLocation),
    await planMove("arrived", phoneLocation),
  ];

  expect(loads).not.toHaveBeenCalled();
  expect(await phoneLocation.status()).toBe("unavailable");
  expect(plans).toEqual([{ kind: "send" }, { kind: "send" }]);
});
