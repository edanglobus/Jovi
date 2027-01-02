// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939): a photo, big, in the new look.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, start } from "../../../test/screen.fake";
import { PhotoPage } from "./components/PhotoPage";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("../appearance", () => ({ LightClock: "LightClock" }));

const VIEW = {
  close: "Close",
  title: "Rekey #1042",
  taken: "Dana took it Nov 30, 3:18 PM",
  hint: "Pinch to zoom",
  url: "https://files.example/one.jpg",
};

beforeEach(() => start("2026-12-29T15:00:00.000Z"));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given a photo opens big, then the X is first, then what it is, the photo, and who took it under it", async () => {
  const onClose = vi.fn();
  const page = await open(() =>
    jsx(PhotoPage, {
      uri: VIEW.url,
      title: VIEW.title,
      line: VIEW.taken,
      hint: VIEW.hint,
      closeLabel: VIEW.close,
      onClose,
    }),
  );
  const order = page
    .all()
    .map(({ type }) => type)
    .filter((type) => ["IconButton", "Image", "LightClock"].includes(type as string));

  expect(order).toEqual(["LightClock", "IconButton", "Image"]);
  expect(page.words()).toEqual(expect.arrayContaining([VIEW.title, VIEW.taken, VIEW.hint]));
  expect(page.parts("Image")[0]?.source).toEqual({ uri: VIEW.url });
  const [x] = page.parts("IconButton") as unknown as [{ onPress: () => void }];
  x.onPress();
  expect(onClose).toHaveBeenCalledOnce();
});
