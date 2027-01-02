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
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("../brand", () => ({
  MascotStreet: "MascotStreet",
  Scene: "Scene",
}));

/** The app opens: every module is new, and the saved words are read again. */
async function openApp() {
  vi.resetModules();
  const { open, seen, start } = await fake();
  await start("2026-12-26T15:00:00.000Z");
  const door = await import(".");
  const page = await open(() => door.AppearanceScreen({ onBack: () => undefined }));
  const groups = () =>
    page.parts("PictureChoices") as unknown as {
      label: string;
      picked: string;
      choices?: { value: string; label: string }[];
      groups?: { title: string; choices: { value: string; label: string }[] }[];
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

    expect(picked()).toEqual(["light", "12", "clean"]);
    expect(groups().map(({ label }) => label)).toEqual(["Look", "Clock", "Background"]);
    expect(groups()[0]?.choices?.map(({ label }) => label)).toEqual([
      "Light",
      "Dark",
      "Same as phone",
    ]);
    // Regular and Special (B1022).
    const parts = groups()[2]?.groups ?? [];
    expect(parts.map(({ title }) => title)).toEqual(["Regular", "Special"]);
    expect(parts.map(({ choices }) => choices.map(({ label }) => label))).toEqual([
      ["Clean", "Sky", "Sand", "Sage"],
      [
        "Bax's street",
        "The S road",
        "The workshop",
        "Tool town",
        "Lights on",
        "Kites and stars",
        "Bax up close",
      ],
    ]);
    expect(await shownOn(false)).toEqual({ look: "light", background: "clean" });
  });

  it("Given Dark and Sand are pressed, then the app turns at once, and has them again after it opens again", async () => {
    const { groups, shownOn } = await openApp();

    groups()[0]?.onPick("dark");
    groups()[2]?.onPick("sand");
    const now = await shownOn(false);
    const again = await openApp();

    expect(now).toEqual({ look: "dark", background: "sand" });
    expect(again.picked()).toEqual(["dark", "12", "sand"]);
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

    const names = (await openApp())
      .groups()[2]
      ?.groups?.flatMap(({ choices }) => choices.map(({ label }) => label));
    vi.doUnmock("@jovi/shared");

    expect(names).toEqual(expect.arrayContaining(["Rex's street", "Rex up close"]));
  });

  it("Given saved words this version does not know, then it is Light and Clean and nothing breaks", async () => {
    kept.set("jovi.look", "midnight");
    kept.set("jovi.background", "beach");

    expect((await openApp()).picked()).toEqual(["light", "12", "clean"]);
  });
});

// Spec: agent-os/specs/2027-01-02-1000-clock-choice
describe("Clock (B1040)", () => {
  const AT = "2026-12-22T19:30:00Z";
  /** As the app is now: each opening has its own modules. */
  async function shown() {
    const { formatTime } = await import("@jovi/shared");
    return formatTime(AT, { locale: "en-US", timeZone: "America/New_York" });
  }

  it("Given 24-hour is pressed, then times follow at once, and again after the app opens again", async () => {
    const { groups } = await openApp();
    const clock = groups()[1];
    const before = await shown();

    clock?.onPick("24");
    const now = await shown();
    const again = await openApp();

    expect(clock?.choices?.map(({ label }) => label)).toEqual(["AM/PM", "24-hour"]);
    expect(before).toBe("2:30 PM");
    expect(now).toBe("14:30");
    expect([again.picked()[1], await shown()]).toEqual(["24", now]);
  });

  it("Given the tabs, which stay open under Appearance, then a new clock draws them again", async () => {
    const { door, open, groups } = await openApp();
    const keys: unknown[] = [];
    const draw = () =>
      open(() => {
        keys.push((door.InClock({ children: null }) as { key: string | null }).key);
        return null;
      });

    await draw();
    groups()[1]?.onPick("24");
    await draw();

    expect([keys[0], keys.at(-1)]).toEqual(["12", "24"]);
  });
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The switch, B893).
describe("New look (B893)", () => {
  afterEach(() => vi.unstubAllEnvs());

  /** Appearance in an app built with this setting. */
  async function openWith(setting: string) {
    vi.stubEnv("EXPO_PUBLIC_NEW_LOOK", setting);
    const { door, open } = await openApp();
    const { seen } = await fake();
    const page = await open(() => door.AppearanceScreen({ onBack: () => undefined }));
    let isNew: boolean | undefined;
    await open(() => {
      isNew = door.useIsNewLook();
      door.useLookOnPhone(false);
      return null;
    });
    const background = () => seen.showLook.mock.lastCall?.[0].background;
    const logInBackground = async () => {
      await open(() => {
        door.useLookOnPhone(true);
        return null;
      });
      return background();
    };
    const row = () =>
      page.parts("Switch").find((part) => part.accessibilityLabel === "New look") as
        | { value: boolean; onValueChange: (on: boolean) => void }
        | undefined;
    return { row, isNew, background, logInBackground };
  }

  it.each(["", "off"])(
    'Given `EXPO_PUBLIC_NEW_LOOK` is "%s", when the app opens, then every page looks as today and Appearance has no "New look"',
    async (setting) => {
      kept.set("jovi.new-look", "on");

      const { row, isNew } = await openWith(setting);

      expect([row(), isNew]).toEqual([undefined, false]);
    },
  );

  it('Given `choice`, when a person turns "New look" on, then this phone shows it, also after a restart, and off brings today back', async () => {
    const first = await openWith("choice");
    first.row()?.onValueChange(true);
    const turnedOn = await openWith("choice");
    turnedOn.row()?.onValueChange(false);
    const turnedOff = await openWith("choice");

    expect([first, turnedOn, turnedOff].map(({ row, isNew }) => [row()?.value, isNew])).toEqual([
      [false, false],
      [true, true],
      [false, false],
    ]);
  });

  it('Given `on`, then everyone sees the new look and Appearance has no "New look"', async () => {
    kept.set("jovi.new-look", "off");

    const { row, isNew } = await openWith("on");

    expect([row(), isNew]).toEqual([undefined, true]);
  });

  it("Given a page that is not rebuilt, when the new look is on, then it has the new page color, and a background the person picked stays", async () => {
    const shown = [(await openWith("off")).background(), (await openWith("on")).background()];
    kept.set("jovi.background", "sand");
    shown.push((await openWith("on")).background());

    expect(shown).toEqual(["clean", "servlex", "sand"]);
  });

  // Spec: agent-os/specs/2027-01-01-2030-qa-new-look (B993)
  it("Given log in, join or setup, then the page has the new look's gray too, also when a background was picked", async () => {
    const { logInBackground } = await openWith("on");
    kept.set("jovi.background", "sand");

    expect(await logInBackground()).toBe("servlex");
    expect(await (await openWith("off")).logInBackground()).toBe("clean");
  });
});

type Drawn = { type: string; props: { pose?: string | null; [name: string]: unknown } };
const JOBS = { toDo: 2, closed: 1 };
const FOOT = 110;

/** What is behind a tab once Today told its day at this hour of the phone's clock. */
async function drawnAt(
  hour: number,
  background: string,
  {
    isToday = true,
    ...day
  }: Partial<{ jobs: typeof JOBS | null; hasMascot: boolean; isToday: boolean }> = {},
) {
  kept.set("jovi.background", background);
  const { door, open } = await openApp();
  vi.setSystemTime(new Date(2026, 11, 26, hour));
  await open(() => {
    door.useDayOnPage({ jobs: JOBS, hasMascot: false, ...day });
    return null;
  });
  let behind: ReturnType<typeof door.usePageBackground>;
  await open(() => {
    behind = door.usePageBackground({ isToday, foot: FOOT });
    return null;
  });
  const drawn = behind?.picture as Drawn | undefined;
  return drawn && { ...drawn.props, of: drawn.type, isDrawn: behind?.isDrawn };
}

it("Given Appearance, then each background with a picture shows its own small one (B782)", async () => {
  type Part = { type: (props: object) => Drawn | null; props: { scene: Part } };
  const { groups } = await openApp();
  const parts = groups()[2]?.groups ?? [];
  const choices = parts.flatMap((part) => part.choices) as unknown as {
    value: string;
    picture: Part;
  }[];

  const shown = choices.flatMap(({ value, picture: { props } }) => {
    const drawn = props.scene.type(props.scene.props);
    return drawn ? [[value, drawn.type, drawn.props.scene]] : [];
  });

  expect(shown).toEqual([
    ["street", "MascotStreet", undefined],
    ...["road", "workshop", "town", "lights", "kites", "close"].map((scene) => [
      scene,
      "Scene",
      scene,
    ]),
  ]);
});

describe("the street behind the tabs", () => {
  it("Given Clean, then nothing is behind them; given Sky, then its color over the whole page and no drawing", async () => {
    expect(await drawnAt(9, "clean")).toBeUndefined();
    expect(await drawnAt(9, "sky")).toMatchObject({ isDrawn: false, height: "100%" });
  });

  it("Given Bax's street, then it is morning and he waves; from 17:00 evening and a thumbs up; all done, he sleeps", async () => {
    const seenAt = [
      await drawnAt(9, "street"),
      await drawnAt(17, "street"),
      await drawnAt(23, "street", { jobs: { toDo: 0, closed: 3 } }),
    ];

    const street = { of: "MascotStreet", foot: FOOT, isDrawn: true };
    expect(seenAt).toEqual([
      { ...street, sky: "morning", pose: "wave" },
      { ...street, sky: "evening", pose: "thumbs-up" },
      { ...street, sky: "evening", pose: "asleep" },
    ]);
  });

  it("Given he already shows on Today, the jobs are not known, or it is another tab, then the street has no mascot", async () => {
    const poses = [
      (await drawnAt(9, "street", { hasMascot: true }))?.pose,
      (await drawnAt(9, "street", { jobs: null }))?.pose,
      (await drawnAt(9, "street", { isToday: false }))?.pose,
    ];

    expect(poses).toEqual([null, null, null]);
  });
});

describe("a scene behind the tabs (B782)", () => {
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
        size: "narrow",
        foot: FOOT,
        isDrawn: true,
      });
    },
  );

  it("Given another tab, then the scene shows the same part of the day, without him", async () => {
    const jobs = { toDo: 3, closed: 1 };

    const onMoney = await drawnAt(9, "workshop", { jobs, isToday: false });

    expect(onMoney).toMatchObject({ hasMascot: false, share: 0.25 });
  });
});
