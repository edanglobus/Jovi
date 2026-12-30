// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939): the photo of a closed job, big, in the new look.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, start } from "../../../test/screen.fake";
import { PhotoFullScreen } from "./components/PhotoFullScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => ({
  ...(await import("../../../test/screen.fake")).reactNative(),
  PanResponder: { create: () => ({ panHandlers: {} }) },
}));
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

const VIEW = {
  close: "Close",
  title: "Rekey #1042",
  caption: "Close photo · Dana · Nov 30, 3:18 PM",
  taken: "Dana took it Nov 30, 3:18 PM",
  hint: "Pinch to zoom",
  url: "https://files.example/one.jpg",
};

beforeEach(() => start("2026-12-29T15:00:00.000Z"));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given a photo opens big, then the page has what it is, who took it as a sentence, and the zoom", async () => {
  const onClose = vi.fn();
  const page = await open(() =>
    jsx(PhotoFullScreen, { view: VIEW, zoom: 2, onPinch: vi.fn(), onClose }),
  );
  expect(page.parts("PhotoPage")).toEqual([
    expect.objectContaining({
      uri: VIEW.url,
      title: VIEW.title,
      line: VIEW.taken,
      hint: VIEW.hint,
      closeLabel: "Close",
      zoom: 2,
      onClose,
    }),
  ]);
});
