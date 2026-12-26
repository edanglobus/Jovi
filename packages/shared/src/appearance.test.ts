// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672). Which look shows, the same
// in both apps.
import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK_CHOICE, LOOK_CHOICES, lookChoiceOf, shownLook } from "./index";

describe("the look (B672)", () => {
  it("Given nothing was chosen, when the app opens, then it is Light, also on a phone or computer set to dark", () => {
    const choice = lookChoiceOf(null);

    expect(choice).toBe("light");
    expect(DEFAULT_LOOK_CHOICE).toBe("light");
    expect([shownLook(choice, false), shownLook(choice, true)]).toEqual(["light", "light"]);
  });

  it("Given a saved choice, when the app opens again, then it is that choice", () => {
    const read = LOOK_CHOICES.map((choice) => lookChoiceOf(choice));

    expect(LOOK_CHOICES).toEqual(["light", "dark", "device"]);
    expect(read).toEqual(["light", "dark", "device"]);
  });

  it.each([
    "",
    "Dark",
    " dark",
    "midnight",
    "null",
    "0",
    "toString",
    "__proto__",
    '{"look":"dark"}',
  ])(
    "Given a saved value this version does not know (`%s`), when the app opens, then it is Light and nothing breaks",
    (saved) => {
      expect(lookChoiceOf(saved)).toBe("light");
    },
  );

  it("Given Same as phone or Same as computer, when the device turns dark or light, then the look follows; Light and Dark never do", () => {
    const shown = LOOK_CHOICES.map((choice) => [
      choice,
      shownLook(choice, false),
      shownLook(choice, true),
    ]);

    expect(shown).toEqual([
      ["light", "light", "light"],
      ["dark", "dark", "dark"],
      ["device", "light", "dark"],
    ]);
  });
});
