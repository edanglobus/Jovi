// Spec: agent-os/specs/2026-12-28-0040-same-look-everywhere: the frame of the phone's small sheets.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, start } from "../../../test/screen.fake";
import { BottomSheet } from "./components/BottomSheet";

const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());

beforeEach(() => {
  look.isNew = false;
  return start("2026-12-28T15:00:00.000Z");
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

const pressBoth = async (isBusy: boolean) => {
  const onClose = vi.fn();
  const page = await open(() =>
    BottomSheet({
      title: "Why was the job canceled?",
      closeLabel: "Keep the job",
      isBusy,
      onClose,
    }),
  );
  const { onRequestClose } = page.parts("Modal")[0] as { onRequestClose: () => void };
  const shade = page.all().find(({ props }) => props["aria-label"] === "Keep the job");
  if (!shade) throw new Error("no space above the sheet");
  onRequestClose();
  (shade.props.onPress as () => void)();
  await leave();
  return onClose;
};

it("Given a cancel on its way, then neither the space above the sheet nor the phone's back closes it; before that, both do", async () => {
  expect(await pressBoth(true)).not.toHaveBeenCalled();
  expect(await pressBoth(false)).toHaveBeenCalledTimes(2);
});

// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "Jobs on the phone" (B948)
it("Given the new look, then the sheet has an X that says the same, and both wait for a cancel on its way", async () => {
  look.isNew = true;
  const press = async (isBusy: boolean) => {
    const onClose = vi.fn();
    const page = await open(() =>
      BottomSheet({
        title: "Why was the job canceled?",
        line: "Dani gets a message.",
        closeLabel: "Keep the job",
        isBusy,
        onClose,
      }),
    );
    expect(page.parts("BottomSheet")[0]).toMatchObject({
      title: "Why was the job canceled?",
      line: "Dani gets a message.",
    });
    const [x] = page.parts("IconButton") as unknown as [{ onPress: () => void }];
    expect(x).toMatchObject({ label: "Keep the job", disabled: isBusy });
    x.onPress();
    (page.parts("Modal")[0] as { onRequestClose: () => void }).onRequestClose();
    await leave();
    return onClose;
  };

  expect(await press(true)).not.toHaveBeenCalled();
  expect(await press(false)).toHaveBeenCalledTimes(2);
});
