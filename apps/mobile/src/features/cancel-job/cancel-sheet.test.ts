// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939): the cancel sheet in the new look. What is sent: cancel.test.ts.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, settle, start } from "../../../test/screen.fake";
import { CancelJobSheet } from "./components/CancelJobSheet";
import type { CancelView } from "./hooks/use-cancel-job";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
const look = vi.hoisted(() => ({ isNew: true }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

beforeEach(() => start("2026-12-29T15:00:00.000Z"));
afterEach(async () => {
  look.isNew = true;
  await leave();
  vi.useRealTimers();
});

async function openCancel() {
  const send = vi.fn(async () => undefined);
  const cancel = {
    job: { id: "j1", businessId: "b1", techId: null, techName: null, status: "new" },
    sending: false,
    card: null,
    send,
    again: vi.fn(),
    keep: vi.fn(),
  } as unknown as CancelView;
  const page = await open(() => jsx(CancelJobSheet, { cancel }));
  return { page, send };
}

it("Given the new look, then the reasons are one radio group, the note is a white card, and the red button sends both", async () => {
  const { page, send } = await openCancel();
  const [, second] = page.rows();
  expect(page.parts("GroupCard")[0]?.role).toBe("radiogroup");
  expect(page.has("Input")).toBe(false);
  await page.press(second?.title ?? "");
  expect(page.row(second?.title ?? "")?.picked).toBe(true);
  const [note] = page.parts("InputRow") as unknown as [{ onChangeText: (text: string) => void }];
  note.onChangeText("They called back");
  await settle();
  const red = page.parts("Button").find(({ variant }) => variant === "destructive");
  await page.press(red?.children as string);
  expect(send).toHaveBeenCalledWith(expect.any(String), "They called back");
});

it("Given today's look, then the note is today's field", async () => {
  look.isNew = false;
  const { page } = await openCancel();
  expect([page.has("Input"), page.has("InputRow")]).toEqual([true, false]);
});
