// Spec: agent-os/specs/2026-12-26-1930-job-page-actions (B772), "Copy, phone". The real card on the stand-in screen.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, settle, start } from "../../../test/screen.fake";
import { canCopy, copyText } from "./clipboard";
import { CopyCard } from "./components/CopyCard";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("./clipboard", () => ({ canCopy: vi.fn(), copyText: vi.fn() }));

const ALL = "Lockout #1042\n12 Oak St";
type Parts = Partial<Parameters<typeof CopyCard>[0]>;
const openCard = (parts: Parts = {}) =>
  open(() => jsx(CopyCard, { phone: "+15551234567", address: "12 Oak St", all: ALL, ...parts }));
type Page = Awaited<ReturnType<typeof openCard>>;

const copyOf = (page: Page, value: string) =>
  page.parts("InfoRow").find((row) => row.value === value)?.copy as
    | { spoken: string; onPress: () => void; done: string | null }
    | undefined;

beforeEach(async () => {
  await start("2026-12-26T16:00:00.000Z");
  vi.mocked(canCopy).mockReturnValue(true);
  vi.mocked(copyText).mockReset().mockResolvedValue(true);
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("copy", () => {
  it("Given a job, then its phone and address are rows that copy when pressed, and say Copied for 2 seconds", async () => {
    const page = await openCard();
    const spoken = page.parts("InfoRow").map(({ copy }) => (copy as { spoken: string }).spoken);

    copyOf(page, "12 Oak St")?.onPress();
    await settle();
    const atOnce = copyOf(page, "12 Oak St")?.done;
    await settle(2_000);

    expect(spoken).toEqual(["Copy the address", "Copy the phone number"]);
    expect(vi.mocked(copyText).mock.calls).toEqual([["12 Oak St"]]);
    expect([atOnce, copyOf(page, "12 Oak St")?.done]).toEqual(["Copied", null]);
  });

  it("Given the phone is copied, then it is the whole number, and only its row says Copied", async () => {
    const page = await openCard();

    copyOf(page, "555-123-4567")?.onPress();
    await settle();

    expect(vi.mocked(copyText).mock.calls).toEqual([["+15551234567"]]);
    expect(copyOf(page, "555-123-4567")?.done).toBe("Copied");
    expect(copyOf(page, "12 Oak St")?.done).toBeNull();
  });

  it("Given Copy all, then the job as text is copied and the button says Copied", async () => {
    const page = await openCard();

    await page.press("Copy all");

    expect(vi.mocked(copyText).mock.calls).toEqual([[ALL]]);
    expect(page.words()).toContain("Copied");
  });

  it("Given the phone refuses to copy, then nothing says Copied", async () => {
    vi.mocked(copyText).mockResolvedValue(false);
    const page = await openCard();

    await page.press("Copy all");

    expect(page.words()).not.toContain("Copied");
  });

  it("Given an app built before the clipboard, then the rows show with no copy and nothing breaks", async () => {
    vi.mocked(canCopy).mockReturnValue(false);

    const page = await openCard();

    expect(page.parts("InfoRow").map(({ value, copy }) => [value, copy])).toEqual([
      ["12 Oak St", undefined],
      ["555-123-4567", undefined],
    ]);
    expect(page.canPress("Copy all")).toBe(false);
  });

  it("Given no phone, then only the address shows; given neither, then there is no card", async () => {
    const noPhone = await openCard({ phone: null });
    const rows = noPhone.parts("InfoRow").map(({ value }) => value);
    await leave();
    const neither = await openCard({ phone: null, address: null });

    expect(rows).toEqual(["12 Oak St"]);
    expect(neither.words()).toEqual([]);
  });
});
