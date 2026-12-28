// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, Background, Appearance page; B675, B676)
// and agent-os/specs/2026-12-26-1800-more-backgrounds (B782).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** What the phone keeps while the app is closed. */
const { kept, fake } = vi.hoisted(() => {
  // One for the whole file, also after `resetModules`: the mocked packages hold it too.
  let loaded: Promise<typeof import("../../../test/screen.fake")> | undefined;
  return {
    kept: new Map<string, string>(),
    fake: () => (loaded ??= import("../../../test/screen.fake")),
  };
});

vi.mock("react", async () => (await fake()).react());
vi.mock("react-native", async () => (await fake()).reactNative());
vi.mock("react-native-safe-area-context", async () => (await fake()).safeArea());
vi.mock("@jovi/ui", async () => (await fake()).ui());
vi.mock("expo-secure-store", () => ({
  AFTER_FIRST_UNLOCK: 0,
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, word: string) => void kept.set(key, word),
}));
vi.mock("expo-router", async () => (await fake()).expoRouter());
vi.mock("../brand", () => ({
  MascotStreet: "MascotStreet",
  SmallMascotStreet: "SmallMascotStreet",
  Scene: "Scene",
  SmallScene: "SmallScene",
  scenePlace: (_: string, width: number, wordsEnd: number) => `${wordsEnd} of ${width}`,
  streetPlace: (width: number, wordsEnd: number) => `${wordsEnd} of ${width}`,
  sceneRoom: () => 0,
  streetRoom: () => 0,
}));
vi.mock("../shell", () => ({ backOr: () => undefined }));

/** The app opens: every module is new, and the saved words are read again. */
async function openApp() {
  vi.resetModules();
  const { open, seen, start } = await fake();
  await start("2026-12-26T15:00:00.000Z");
  const door = await import(".");
  const page = await open(door.AppearanceScreen);
  const groups = () =>
    page.parts("PictureChoices") as unknown as {
      label: string;
      picked: string;
      choices: { value: string; label: string }[];
      onPick: (value: string) => void;
    }[];
  /** What the root of the app turns to, on a page that is always light or not. */
  const shownOn = async (isLightPage: boolean) => {
    await open(() => {
      door.useLookOnPhone(isLightPage);
      return null;
    });
    return seen.showLook.mock.lastCall?.[0];
  };
  return { door, open, groups, shownOn, picked: () => groups().map((group) => group.picked) };
}

beforeEach(() => kept.clear());
afterEach(async () => {
  await (await fake()).leave();
  vi.useRealTimers();
});

describe("Appearance", () => {
  it("Given nothing was chosen, then it is Light and Clean, and each choice has its name", async () => {
    const { groups, picked, shownOn } = await openApp();

    expect(picked()).toEqual(["light", "clean"]);
    expect(groups().map(({ label }) => label)).toEqual(["Look", "Background"]);
    expect(groups().map(({ choices }) => choices.map(({ label }) => label))).toEqual([
      ["Light", "Dark", "Same as phone"],
      [
        "Clean",
        "Bax's street",
        "The S road",
        "The workshop",
        "Tool town",
        "Lights on",
        "Kites and stars",
        "Bax up close",
        "Sky",
        "Sand",
        "Sage",
      ],
    ]);
    expect(await shownOn(false)).toEqual({ look: "light", background: "clean" });
  });

  it("Given Dark and Sand are pressed, then the app turns at once, and has them again after it opens again", async () => {
    const { groups, shownOn } = await openApp();

    groups()[0]?.onPick("dark");
    groups()[1]?.onPick("sand");
    const now = await shownOn(false);
    const again = await openApp();

    expect(now).toEqual({ look: "dark", background: "sand" });
    expect(again.picked()).toEqual(["dark", "sand"]);
  });

  it("Given Dark was chosen, when log in or join shows, then it is Light and Clean, and Dark is back after it", async () => {
    kept.set("jovi.look", "dark");
    const { shownOn } = await openApp();

    const logIn = await shownOn(true);
    const inside = await shownOn(false);

    expect(logIn).toEqual({ look: "light", background: "clean" });
    expect(inside).toEqual({ look: "dark", background: "clean" });
  });

  it("Given a join link, log in or the setup of a new business, then the page is always light; inside it is not", async () => {
    const { door } = await openApp();

    expect(door.isAlwaysLight({ path: "/join", screen: "tabs" })).toBe(true);
    expect(door.isAlwaysLight({ path: "/set-up", screen: "tabs" })).toBe(true);
    expect(door.isAlwaysLight({ path: "/", screen: "welcome" })).toBe(true);
    expect(door.isAlwaysLight({ path: "/", screen: "tabs" })).toBe(false);
    expect(door.isAlwaysLight({ path: "/appearance", screen: "loading" })).toBe(false);
  });

  it("Given Dark is picked, then Me says so", async () => {
    kept.set("jovi.look", "dark");
    const { door, open } = await openApp();
    let word = "";

    await open(() => {
      word = door.useLookWord();
      return null;
    });

    expect(word).toBe("Dark");
  });

  it("Given another mascot name, then his street and his close-up have the new name", async () => {
    vi.doMock("@jovi/shared", async (real) => ({
      ...(await real<object>()),
      MASCOT_NAME: "Rex",
    }));

    const names = (await openApp()).groups()[1]?.choices.map(({ label }) => label);
    vi.doUnmock("@jovi/shared");

    expect(names).toEqual(expect.arrayContaining(["Rex's street", "Rex up close"]));
  });

  it("Given saved words this version does not know, then it is Light and Clean and nothing breaks", async () => {
    kept.set("jovi.look", "midnight");
    kept.set("jovi.background", "beach");

    expect((await openApp()).picked()).toEqual(["light", "clean"]);
  });
});

type Drawn = { type: string; props: { pose?: string | null; [name: string]: unknown } };
const JOBS = { toDo: 2, closed: 1 };

/** What Today draws behind its title at this hour. */
async function drawnAt(
  hour: number,
  background: string,
  rest: Partial<{ jobs: typeof JOBS | null; hasMascot: boolean }> = {},
) {
  kept.set("jovi.background", background);
  const { door, open } = await openApp();
  let drawn: Drawn | undefined;
  await open(() => {
    const backdrop = door.useTodayPicture({ hour, jobs: JOBS, hasMascot: false, ...rest });
    drawn = backdrop?.(186).picture as Drawn | undefined;
    return null;
  });
  return drawn && { ...drawn.props, of: drawn.type };
}

it("Given Appearance, then each background with a picture shows its own small one (B782)", async () => {
  type Part = { type: (props: object) => Drawn | null; props: { scene: Part } };
  const { groups } = await openApp();
  const choices = (groups()[1]?.choices ?? []) as unknown as { value: string; picture: Part }[];

  const shown = choices.flatMap(({ value, picture: { props } }) => {
    const drawn = props.scene.type(props.scene.props);
    return drawn ? [[value, drawn.type, drawn.props.scene]] : [];
  });

  expect(shown).toEqual([
    ["street", "SmallMascotStreet", undefined],
    ...["road", "workshop", "town", "lights", "kites", "close"].map((scene) => [
      scene,
      "SmallScene",
      scene,
    ]),
  ]);
});

describe("the street on Today", () => {
  it("Given another background, then there is no picture", async () => {
    expect(await drawnAt(9, "sky")).toBeUndefined();
  });

  it("Given Bax's street, then it is morning and he waves; from 17:00 evening and a thumbs up; all done, he sleeps", async () => {
    const seenAt = [
      await drawnAt(9, "street"),
      await drawnAt(17, "street"),
      await drawnAt(23, "street", { jobs: { toDo: 0, closed: 3 } }),
    ];

    expect(seenAt).toEqual([
      { of: "MascotStreet", sky: "morning", pose: "wave", place: "186 of 390" },
      {
        of: "MascotStreet",
        sky: "evening",
        pose: "thumbs-up",
        place: "186 of 390",
      },
      { of: "MascotStreet", sky: "evening", pose: "asleep", place: "186 of 390" },
    ]);
  });

  it("Given he already shows on Today, or the jobs are not known, then the street has no mascot", async () => {
    const poses = [
      (await drawnAt(9, "street", { hasMascot: true }))?.pose,
      (await drawnAt(9, "street", { jobs: null }))?.pose,
    ];

    expect(poses).toEqual([null, null]);
  });
});

describe("a scene on Today (B782)", () => {
  it.each(["road", "workshop", "town", "lights", "kites", "close"])(
    "Given %s in Dark, then that scene shows with the closed part of the day",
    async (scene) => {
      (await fake()).seen.look = "dark";

      expect(await drawnAt(9, scene, { jobs: { toDo: 3, closed: 1 } })).toEqual({
        of: "Scene",
        scene,
        look: "dark",
        share: 0.25,
        hasMascot: true,
        place: "186 of 390",
      });
    },
  );

  it("Given he already shows on Today, or the jobs are not known, then the scene has no mascot", async () => {
    const already = await drawnAt(9, "workshop", { hasMascot: true });
    const unknown = await drawnAt(9, "workshop", { jobs: null });

    expect(already).toMatchObject({ hasMascot: false });
    expect(unknown).toMatchObject({ hasMascot: false, share: 0 });
  });
});
