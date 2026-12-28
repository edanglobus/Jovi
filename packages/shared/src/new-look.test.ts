// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The switch, B893). Which look a person sees, the
// same in both apps.
import { describe, expect, it } from "vitest";
import {
  isNewLookOn,
  type NewLookPick,
  newLookPickOf,
  newLookSetting,
  parseAppConfig,
} from "./index";

const PICKS: NewLookPick[] = ["on", "off"];
const settingOf = (value?: string) =>
  newLookSetting(parseAppConfig(value === undefined ? {} : { EXPO_PUBLIC_NEW_LOOK: value }));

describe("the new look's switch (B893)", () => {
  it("Given `EXPO_PUBLIC_NEW_LOOK` is not set, empty or `off`, then every page looks as today, whatever was picked", () => {
    const settings = [settingOf(), settingOf(""), settingOf("off")];

    expect(settings).toEqual(["off", "off", "off"]);
    expect(PICKS.map((picked) => isNewLookOn("off", picked))).toEqual([false, false]);
  });

  it("Given `choice`, then the person's pick decides, and it is off until they turn it on", () => {
    const first = newLookPickOf(null);

    expect(settingOf("choice")).toBe("choice");
    expect(first).toBe("off");
    expect(PICKS.map((picked) => isNewLookOn("choice", picked))).toEqual([true, false]);
  });

  it("Given `on`, then everyone sees the new look, also who had turned it off", () => {
    expect(settingOf("on")).toBe("on");
    expect(PICKS.map((picked) => isNewLookOn("on", picked))).toEqual([true, true]);
  });

  it("Given another value, when an app starts, then it stops and names the variable, never the value", () => {
    const run = () => settingOf("maybe-xyz");

    expect(run).toThrow(/EXPO_PUBLIC_NEW_LOOK/);
    expect(run).not.toThrow(/maybe-xyz/);
  });

  it("Given a saved word this version does not know, then it is off", () => {
    expect(["", "true", "ON"].map(newLookPickOf)).toEqual(["off", "off", "off"]);
  });
});
