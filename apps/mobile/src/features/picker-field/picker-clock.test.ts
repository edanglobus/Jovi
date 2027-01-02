// Spec: agent-os/specs/2027-01-02-1000-clock-choice
import { createClockStore } from "@jovi/shared";
import { afterEach, describe, expect, it } from "vitest";
import { androidClock, iosClock } from "./picker-clock";

const pick = (saved: string) =>
  void createClockStore({ getItem: () => saved, setItem: () => undefined });
afterEach(() => pick("12"));

describe("the phone's own pickers (B1040)", () => {
  it("Given a clock is picked, then an iPhone's wheels and Android's dialog have that clock, whatever the phone is set to", () => {
    const shown = ["12", "24"].map((clock) => {
      pick(clock);
      return [iosClock().locale, androidClock().is24Hour];
    });

    expect(shown).toEqual([
      ["en-US", false],
      ["en-GB", true],
    ]);
  });
});
