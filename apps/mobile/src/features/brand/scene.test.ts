// Spec: agent-os/specs/2026-12-28-1000-full-page-backgrounds: a drawing stands at its page's end, as wide as it.
import { drawScene, SCENES, sceneBox } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, start } from "../../../test/screen.fake";
import { MascotStreet } from "./MascotStreet";
import { Scene } from "./Scene";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => ({
  ...(await import("../../../test/screen.fake")).ui(),
  TopFade: "TopFade",
}));
vi.mock("react-native-svg", () => ({
  default: "Svg",
  SvgXml: "SvgXml",
  Circle: "Circle",
  Ellipse: "Ellipse",
  G: "G",
  Path: "Path",
  Rect: "Rect",
}));
vi.mock("./Mascot", () => ({ Mascot: "Mascot" }));

const DAY = { look: "light", share: 0.25, hasMascot: true } as const;
/** Behind the tab bar. */
const FOOT = 110;
const WHOLE = { position: "absolute", top: 0, start: 0, end: 0 };

beforeEach(() => start("2026-12-26T15:00:00.000Z"));
afterEach(leave);

type Page = Awaited<ReturnType<typeof open>>;
const styles = (page: Page) => page.parts("View").map(({ style }) => style as object);
const poses = (page: Page) => page.parts("Mascot").map(({ pose }) => pose);

describe("a scene behind a page", () => {
  it.each(SCENES)(
    "Given %s, then its sky fills the page to its ground, and the drawing is as wide as the page",
    async (scene) => {
      const page = await open(() => Scene({ scene, ...DAY, size: "narrow", foot: FOOT }));

      const { width, height, lead } = sceneBox("narrow");
      expect(page.parts("SvgXml")).toEqual([
        expect.objectContaining({
          xml: drawScene({ scene, size: "narrow", ...DAY }),
          width: "100%",
          height: "100%",
        }),
      ]);
      expect(styles(page)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ...WHOLE, bottom: 0 }),
          // The close-up looks out from behind the page's end.
          expect.objectContaining({ ...WHOLE, bottom: scene === "close" ? 0 : FOOT }),
          expect.objectContaining({
            bottom: 0,
            start: 0,
            end: 0,
            aspectRatio: (width - lead) / height,
          }),
        ]),
      );
    },
  );

  it("Given he may not show, then no scene has him; else only the workshop and the close-up do", async () => {
    const inAll = async (hasMascot: boolean) => {
      const found: unknown[] = [];
      for (const scene of SCENES) {
        const page = await open(() =>
          Scene({ scene, ...DAY, hasMascot, size: "narrow", foot: FOOT }),
        );
        found.push(...poses(page));
      }
      return found;
    };

    expect(await inAll(true)).toEqual(["lean", "peek"]);
    expect(await inAll(false)).toEqual([]);
  });
});

it("Given the street, then it is as wide as the page, with him on it only when he may show", async () => {
  const on = await open(() => MascotStreet({ sky: "evening", pose: "asleep", foot: FOOT }));
  const off = await open(() => MascotStreet({ sky: "evening", pose: null, foot: FOOT }));

  expect([poses(on), poses(off)]).toEqual([["asleep"], []]);
  expect(on.parts("Svg")).toEqual([
    expect.objectContaining({ width: "100%", height: "100%", viewBox: "0 0 271 147" }),
  ]);
});
