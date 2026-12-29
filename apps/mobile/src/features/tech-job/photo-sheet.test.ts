// Spec: agent-os/specs/2026-12-26-1600-phone-offer-pages-v4 (B642), "Photo sheets": the row of the close page
// with its sheet and the full photo. What a pick does with the picture: close-photo.test.ts.

import { jsx } from "react/jsx-runtime";
import { Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, type Page, settle, start } from "../../../test/screen.fake";
import type { ClosePhotoState } from "./close-photo";
import { PhotoRow } from "./components/ClosePhoto";
import { PhotoSheet } from "./components/PhotoSheet";
import type { ClosePage } from "./hooks/use-close-page";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());

const URI = "file://photos/one.jpg";
const none: ClosePhotoState = { kind: "none" };
const added = { kind: "added", uri: URI, sizeBytes: 204_800 } as ClosePhotoState;

/** The photo row of the close page. */
async function openRow(state: ClosePhotoState) {
  const pick = vi.fn(async () => undefined);
  const remove = vi.fn(async () => undefined);
  const close = {
    photo: { state, listed: false, pick, remove },
    preview: { view: { kind: "ready" } },
    sending: false,
  } as unknown as ClosePage;
  const page = await open(() => jsx(PhotoRow, { page: close }));
  return { page, pick, remove };
}

/** The sheet itself, held open, so what it does after it has gone can be asked. */
async function openSheet() {
  const onClose = vi.fn();
  const onPick = vi.fn();
  const rows = ["take", "choose", "remove"] as const;
  const page = await open(() => jsx(PhotoSheet, { rows: [...rows], open: true, onClose, onPick }));
  return { page, onClose, onPick };
}
const hasGone = async (page: Page) => {
  (page.parts("Modal")[0]?.onDismiss as (() => void) | undefined)?.();
  await settle();
};
/** The room over the sheet: a button with a name and no words. */
const pressBeside = async (page: Page) => {
  const shade = page
    .all()
    .find(
      ({ type, props, kids }) =>
        type === "Pressable" &&
        kids.length === 0 &&
        (props.accessibilityLabel ?? props["aria-label"]) === "Cancel",
    );
  if (!shade) throw new Error(`nothing beside the sheet: ${page.text()}`);
  (shade.props.onPress as () => void)();
  await settle();
};
const pressCancel = async (page: Page) => {
  const press = page.button("Cancel")?.onPress as () => void;
  press();
  await settle();
};

beforeEach(() => start("2026-12-22T15:41:00.000Z"));
afterEach(async () => {
  Platform.OS = "ios";
  look.isNew = false;
  await leave();
  vi.useRealTimers();
});

describe("Photo sheets", () => {
  it("Given no photo, then the sheet has Take a photo, Choose from photos and Cancel, all from v4 parts", async () => {
    const { page } = await openRow(none);

    await page.press("Add");

    expect(page.words()).toEqual(expect.arrayContaining(["Add a photo", "Cancel"]));
    expect([page.row("Take a photo"), page.row("Choose from photos")]).toEqual([
      expect.objectContaining({ onPress: expect.any(Function) }),
      expect.objectContaining({ onPress: expect.any(Function) }),
    ]);
    expect(page.words()).not.toContain("Remove photo");
    expect(page.oldKit()).toEqual([]);
  });

  it("Given a photo, then the sheet has Remove photo too, in red, all from v4 parts", async () => {
    const { page } = await openRow(added);

    await page.press("Change");

    expect([page.row("Take a photo"), page.row("Choose from photos")]).not.toContain(undefined);
    expect(page.canPress("Remove photo")).toBe(true);
    expect(page.red()).toEqual(["Remove photo"]);
    expect(page.button("Cancel")).toBeDefined();
    expect(page.oldKit()).toEqual([]);
  });

  it.each([
    ["Take a photo", "take"],
    ["Choose from photos", "choose"],
    ["Remove photo", "remove"],
  ])(
    "Given a row is pressed on an iPhone, then the sheet closes first and the row's action runs once it has gone (%s)",
    async (label, action) => {
      const { page, onClose, onPick } = await openSheet();

      await page.press(label);
      const first = { closed: onClose.mock.calls.length, ran: onPick.mock.calls.length };
      await hasGone(page);
      await hasGone(page);

      expect(first).toEqual({ closed: 1, ran: 0 });
      expect(onPick.mock.calls).toEqual([[action]]);
    },
  );

  it("Given a row is pressed on Android, then the sheet closes and the row's action runs at once", async () => {
    Platform.OS = "android";
    const { page, pick, remove } = await openRow(added);
    await page.press("Change");

    await page.press("Choose from photos");
    const isOpen = page.has("Modal");
    await page.press("Change");
    await page.press("Remove photo");

    expect(isOpen).toBe(false);
    expect(pick.mock.calls).toEqual([["choose"]]);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Cancel", pressCancel],
    ["a press beside the sheet", pressBeside],
  ])("Given %s, then it closes and nothing runs", async (_what, press) => {
    const { page, pick, remove } = await openRow(added);
    await page.press("Change");
    const wasOpen = page.has("Modal");

    await press(page);

    expect([wasOpen, page.has("Modal")]).toEqual([true, false]);
    expect([pick.mock.calls, remove.mock.calls]).toEqual([[], []]);
  });

  it.each(["a press on it", "Close"])(
    "Given an added photo, when its row is pressed, then it shows full size, and %s leaves",
    async (way) => {
      const { page } = await openRow(added);

      await page.press("Photo added");
      const shown = page.parts("Image").map(({ source }) => source);
      const kit = page.oldKit();
      const press =
        way === "Close"
          ? page.button("Close")?.onPress
          : page
              .all()
              .find(
                ({ type, kids }) =>
                  type === "Pressable" &&
                  kids.some((kid) => typeof kid !== "string" && kid.type === "Image"),
              )?.props.onPress;
      (press as () => void)();
      await settle();

      expect(shown).toEqual([{ uri: URI }]);
      expect(page.has("Image")).toBe(false);
      expect(kit).toEqual([]);
    },
  );
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939)
it("Given the new look, then the added photo opens on the black page, named, and its X closes it", async () => {
  look.isNew = true;
  const { page } = await openRow(added);
  await page.press("Photo added");
  expect(page.parts("PhotoPage")[0]).toMatchObject({
    uri: URI,
    title: "Photo of the finished work",
    closeLabel: "Close",
  });
  const close = page.parts("PhotoPage")[0]?.onClose as () => void;
  close();
  await settle();
  expect(page.has("PhotoPage")).toBe(false);
});
