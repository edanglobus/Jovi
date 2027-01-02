// Spec: agent-os/specs/2027-01-02-0100-steady-forms (B1001): a new part doesn't make the page jump.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leave, open, settle, start } from "../../../test/screen.fake";
import type { PreviewView } from "./close-preview";
import { SplitCard } from "./components/SplitCard";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("./close-preview", () => ({
  splitCard: ({ kind, lines }: { kind: string; lines?: string }) =>
    kind === "ready"
      ? { kind: "split", lines, note: "" }
      : { kind: kind === "waiting" ? "none" : kind },
}));

const SPLIT = { kind: "ready", lines: "You keep $70" } as unknown as PreviewView;
const LOADING = { kind: "loading" } as PreviewView;
const WAITING = { kind: "waiting" } as PreviewView;

beforeEach(() => start("2027-01-02T01:00:00.000Z"));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

it("Given a split is shown, when a part is added, then its lines stay until the new ones come; given no price any more, then they go", async () => {
  let view = LOADING;
  const page = await open(() => jsx(SplitCard, { view, techName: null, onRetry: vi.fn() }));
  const shown = () => page.parts("MoneyLines").map(({ lines }) => lines);
  const show = async (next: PreviewView) => {
    view = next;
    await settle();
    return shown();
  };

  const seen = [
    shown(),
    await show(SPLIT),
    await show(LOADING),
    await show(WAITING),
    await show(LOADING),
  ];

  expect(seen).toEqual([[], ["You keep $70"], ["You keep $70"], [], []]);
});
