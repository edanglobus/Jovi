// Spec: agent-os/specs/2026-12-26-1800-more-backgrounds (B782): a scene never takes room from Today and
// never stands under its words.
import { drawScene, SCENES, sceneNeeds } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, start } from "../../../test/screen.fake";
import { Scene, SmallScene, scenePlace, sceneRoom } from "./Scene";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => ({
  ...(await import("../../../test/screen.fake")).ui(),
  TopFade: "TopFade",
}));
vi.mock("react-native-svg", () => ({ SvgXml: "SvgXml" }));
vi.mock("./Mascot", () => ({ Mascot: "Mascot" }));

/** The screen of the stand-in. */
const SCREEN = 390;
const GAP = 12;
const DAY = { look: "light", share: 0.25, hasMascot: true } as const;

beforeEach(() => start("2026-12-26T15:00:00.000Z"));
afterEach(leave);

describe("a scene behind Today's title", () => {
  it.each(SCENES)(
    "Given %s, then it draws the phone's drawing, and none of it takes room",
    async (scene) => {
      const page = await open(() =>
        Scene({ scene, ...DAY, place: scenePlace(scene, SCREEN, 120) }),
      );

      const styles = page.parts("View").map(({ style }) => style);
      expect(page.parts("SvgXml").map(({ xml }) => xml)).toEqual([
        drawScene({ scene, size: "narrow", ...DAY }),
      ]);
      // The fade under the title's part, and all the rest inside that part.
      const below = expect.objectContaining({ position: "absolute", top: "100%" });
      const behind = {
        position: "absolute",
        top: 0,
        bottom: 0,
        start: 0,
        end: 0,
        overflow: "hidden",
      };
      expect(styles).toEqual(expect.arrayContaining([below, behind]));
    },
  );

  it.each(SCENES)(
    "Given %s and longer words, then the wide drawing stands whole under them, and not measured there is none",
    async (scene) => {
      const last = SCREEN - sceneNeeds[scene].narrow - GAP;
      const drawn = async (wordsEnd: number | null) => {
        const place = scenePlace(scene, SCREEN, wordsEnd);
        const page = await open(() => Scene({ scene, ...DAY, place }));
        return { xml: page.parts("SvgXml").map(({ xml }) => xml), hasRoom: sceneRoom(place) > 0 };
      };

      expect([await drawn(last), await drawn(last + 1), await drawn(null)]).toEqual([
        { xml: [drawScene({ scene, size: "narrow", ...DAY })], hasRoom: false },
        { xml: [drawScene({ scene, size: "wide", ...DAY })], hasRoom: true },
        { xml: [], hasRoom: false },
      ]);
    },
  );

  it("Given he may not show, then no scene has him; else only the workshop and the close-up do", async () => {
    const poses = async (hasMascot: boolean) => {
      const found: unknown[] = [];
      for (const scene of SCENES) {
        const page = await open(() =>
          Scene({ scene, ...DAY, hasMascot, place: scenePlace(scene, SCREEN, 120) }),
        );
        found.push(...page.parts("Mascot").map(({ pose }) => pose));
      }
      return found;
    };

    expect(await poses(true)).toEqual(["lean", "peek"]);
    expect(await poses(false)).toEqual([]);
  });

  it("Given Appearance, then the small one is the same drawing", async () => {
    const page = await open(() => SmallScene({ scene: "road", ...DAY }));

    expect(page.parts("SvgXml").map(({ xml }) => xml)).toEqual([
      drawScene({ scene: "road", size: "narrow", ...DAY }),
    ]);
  });
});
