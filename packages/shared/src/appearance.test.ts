// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672). Which look shows, the same
// in both apps.
import { SCENES } from "@jovi/tokens";
import { describe, expect, it } from "vitest";
import {
  BACKGROUND_CHOICES,
  BACKGROUND_GROUPS,
  backgroundChoiceOf,
  DEFAULT_BACKGROUND_CHOICE,
  DEFAULT_LOOK_CHOICE,
  dayShare,
  LOOK_CHOICES,
  lookChoiceOf,
  sceneOf,
  shownLook,
  streetScene,
} from "./index";

const ALL_BACKGROUNDS = [
  "clean",
  "sky",
  "sand",
  "sage",
  "street",
  "road",
  "workshop",
  "town",
  "lights",
  "kites",
  "close",
];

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

  it("Given Same as phone or Same as device, when the device turns dark or light, then the look follows; Light and Dark never do", () => {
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

describe("the background (B673)", () => {
  it("Given nothing was chosen, when the app opens, then it is Clean; a saved choice is that choice", () => {
    const read = BACKGROUND_CHOICES.map((choice) => backgroundChoiceOf(choice));

    expect(BACKGROUND_CHOICES).toEqual(ALL_BACKGROUNDS);
    expect(read).toEqual(ALL_BACKGROUNDS);
    expect([DEFAULT_BACKGROUND_CHOICE, backgroundChoiceOf(null)]).toEqual(["clean", "clean"]);
  });

  // Spec: agent-os/specs/2027-01-02-0745-background-groups (B1022)
  it("Given the groups, then Regular has the plain and calm ones, Special every drawn one, and each is in one of them", () => {
    const [regular, special] = BACKGROUND_GROUPS;

    expect(BACKGROUND_GROUPS.map(({ group }) => group)).toEqual(["regular", "special"]);
    expect(regular?.choices).toEqual(["clean", "sky", "sand", "sage"]);
    expect(special?.choices).toEqual(["street", ...SCENES]);
    expect(BACKGROUND_GROUPS.flatMap(({ choices }) => choices)).toEqual(ALL_BACKGROUNDS);
  });

  it.each(["", "Sky", " sky", "beach", "null", "toString", "__proto__"])(
    "Given a saved value this version does not know (`%s`), when the app opens, then it is Clean and nothing breaks",
    (saved) => {
      expect(backgroundChoiceOf(saved)).toBe("clean");
    },
  );
});

describe("the street on Today (B673)", () => {
  const SOME_LEFT = { toDo: 1, closed: 3 };
  const ALL_CLOSED = { toDo: 0, closed: 3 };
  const NO_JOBS = { toDo: 0, closed: 0 };
  // 16 is 16:59 too: the rule gets the hour alone.
  const HOURS = [0, 10, 16, 17, 23];

  it("Given Light, when Today opens before 17:00, then it is morning and he waves; from 17:00, also at 23:00, it is evening with a thumbs up", () => {
    const scenes = HOURS.map((hour) => streetScene({ look: "light", hour, jobs: SOME_LEFT }));

    expect(scenes).toEqual([
      { sky: "morning", pose: "wave" },
      { sky: "morning", pose: "wave" },
      { sky: "morning", pose: "wave" },
      { sky: "evening", pose: "thumbs-up" },
      { sky: "evening", pose: "thumbs-up" },
    ]);
  });

  it("Given Dark, when Today opens at any hour, then it is the night street, and he does the same as in Light", () => {
    const scenes = HOURS.map((hour) => streetScene({ look: "dark", hour, jobs: SOME_LEFT }));

    expect(scenes.map(({ sky }) => sky)).toEqual(HOURS.map(() => "night"));
    expect(scenes.map(({ pose }) => pose)).toEqual([
      "wave",
      "wave",
      "wave",
      "thumbs-up",
      "thumbs-up",
    ]);
  });

  it.each(["light", "dark"] as const)(
    "Given %s and all jobs of the day done or canceled, then he sleeps from 17:00; with one job left or no job at all he does not",
    (look) => {
      const pose = (hour: number, jobs: typeof NO_JOBS) => streetScene({ look, hour, jobs }).pose;

      expect([pose(16, ALL_CLOSED), pose(17, ALL_CLOSED), pose(23, ALL_CLOSED)]).toEqual([
        "wave",
        "asleep",
        "asleep",
      ]);
      expect([pose(17, SOME_LEFT), pose(17, NO_JOBS)]).toEqual(["thumbs-up", "thumbs-up"]);
    },
  );

  it("Given the jobs are not known yet, then the street shows with no mascot", () => {
    const scenes = [10, 18].map((hour) => streetScene({ look: "light", hour, jobs: null }));

    expect(scenes).toEqual([
      { sky: "morning", pose: null },
      { sky: "evening", pose: null },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-26-1800-more-backgrounds (B780).
describe("the scenes on Today (B780)", () => {
  it("Given a background, then only the six with a drawing are a scene; the street has its own", () => {
    const scenes = BACKGROUND_CHOICES.filter((background) => sceneOf(background) !== null);

    expect(scenes).toEqual(["road", "workshop", "town", "lights", "kites", "close"]);
  });

  it.each([
    ["not known yet", null, 0],
    ["none", { toDo: 0, closed: 0 }, 0],
    ["4 to do", { toDo: 4, closed: 0 }, 0],
    ["1 of 4 closed", { toDo: 3, closed: 1 }, 0.25],
    ["all closed", { toDo: 0, closed: 4 }, 1],
  ])("Given the day's jobs are %s, then the closed part is %s", (_, jobs, share) => {
    expect(dayShare(jobs)).toBe(share);
  });
});
