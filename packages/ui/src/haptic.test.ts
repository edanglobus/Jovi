// B349: haptic(kind) through the phone door, with a fake expo and expo-haptics.
import Module from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { haptic } from "./index";

const phone = vi.hoisted(() => ({
  hasModule: true,
  refuses: false,
  loads: 0,
  tries: 0,
  played: [] as string[],
}));

const fakes = vi.hoisted(() => {
  const play = (what: string) => {
    phone.tries += 1;
    if (phone.refuses) return Promise.reject(new Error("The phone refused the haptic"));
    phone.played.push(what);
    return Promise.resolve();
  };
  return {
    expo: () => ({
      requireOptionalNativeModule: (name: string) =>
        name === "ExpoHaptics" && phone.hasModule ? {} : null,
    }),
    haptics: () => {
      phone.loads += 1;
      return {
        NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
        notificationAsync: (type: string) => play(`notification ${type}`),
        selectionAsync: () => play("selection"),
      };
    },
  };
});

vi.mock("expo", fakes.expo);
vi.mock("expo-haptics", fakes.haptics);

// The app loads expo-haptics with `require` inside a function, which vi.mock does not see.
type Loader = { _load(request: string, ...rest: unknown[]): unknown };
const loader = Module as unknown as Loader;
const realLoad = loader._load;

const unhandled: unknown[] = [];
const onUnhandled = (reason: unknown) => unhandled.push(reason);

/** Long enough for a lazy load, the play and Node's unhandled rejection event. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

beforeEach(() => {
  Object.assign(phone, { hasModule: true, refuses: false, loads: 0, tries: 0, played: [] });
  unhandled.length = 0;
  process.on("unhandledRejection", onUnhandled);
  loader._load = (request, ...rest) =>
    request === "expo-haptics" ? fakes.haptics() : realLoad.call(Module, request, ...rest);
});

afterEach(() => {
  process.off("unhandledRejection", onUnhandled);
  loader._load = realLoad;
});

describe("haptic", () => {
  it('Given haptic("success"), haptic("warning") and haptic("error"), then the phone plays the notification haptic of the same name', async () => {
    for (const kind of ["success", "warning", "error"] as const) {
      haptic(kind);
      await settle();
    }

    expect(phone.played).toEqual([
      "notification success",
      "notification warning",
      "notification error",
    ]);
  });

  it('Given haptic("tick"), then the phone plays the selection haptic', async () => {
    haptic("tick");
    await settle();

    expect(phone.played).toEqual(["selection"]);
  });

  it('Given a build without the haptics native module, when haptic("success") runs, then nothing plays, nothing throws and expo-haptics is not loaded', async () => {
    phone.hasModule = false;
    expect(() => haptic("success")).not.toThrow();
    await settle();

    expect(phone.played).toEqual([]);
    expect(phone.loads).toBe(0);
    expect(unhandled).toEqual([]);
  });

  it("Given the phone refuses a haptic (the call rejects), then haptic throws nothing and leaves no unhandled rejection", async () => {
    phone.refuses = true;
    expect(() => haptic("success")).not.toThrow();
    expect(() => haptic("tick")).not.toThrow();
    await settle();

    expect(phone.tries).toBe(2);
    expect(unhandled).toEqual([]);
  });
});
