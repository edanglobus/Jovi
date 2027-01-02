// Spec: agent-os/specs/2026-12-24-0400-phone-business-settings (B476), acceptance.md "Kept" and "Size and text".
// "Money" guards what works today, so it passes before the change. Get started's line is in board/get-started.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, router } from "../../../testing/fake-react";
import { A, bodies, NOW, reset } from "./fake-business";
import { useSettleUpSave, useSettleUpWeekday } from "./hooks/use-settle-up-day";

vi.mock("react", async () => (await import("../../../testing/fake-react")).react);
vi.mock("@tanstack/react-query", async (real) =>
  (await import("../../../testing/fake-react")).reactQuery(await real()),
);
vi.mock("expo-router", async () => (await import("../../../testing/fake-react")).expoRouter);
vi.mock("expo-crypto", async () => (await import("./fake-business")).crypto);
vi.mock("../auth", async () => (await import("./fake-business")).auth);
vi.mock("../shell", async () => (await import("./fake-business")).shell);
// Team's read comes through the team door, which also exports screens: only its plain parts here.
vi.mock("../team", async () => ({
  ...(await vi.importActual<object>("../team/team")),
  ...(await vi.importActual<object>("../team/hooks/use-team")),
}));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  router.back.mockClear();
  reset();
});
afterEach(() => {
  vi.useRealTimers();
});

interface Entry {
  name: string;
  isDirectory(): boolean;
}
// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const src = new URL("../../", import.meta.url);
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, src);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};

/** Every code file of a folder, without its tests and fakes; none when it is not there yet. */
const files = (dir: string): string[] => {
  const url = new URL(`${dir}/`, src);
  if (!fs.existsSync(url)) return [];
  return fs.readdirSync(url, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.ts$|^fake-/.test(entry.name) ? [path] : [];
  });
};

describe("Kept", () => {
  it("Given Money, then its settle-up day is read as today, and shows the new day after a save", async () => {
    const screen = await mount(() => ({
      weekday: useSettleUpWeekday(A),
      day: useSettleUpSave(A, 5),
    }));
    const before = screen.current.weekday;
    screen.current.day.pick(1);
    await screen.settle();

    void screen.current.day.save();
    await screen.settle();

    expect(before).toBe(5);
    expect(screen.current.weekday).toBe(1);
    expect(bodies("updateBusinessDetails")).toEqual([{ settleUpWeekday: 1 }]);
    expect(read("features/money/screens/MoneyScreen.tsx")).toMatch(
      /useSettleUpWeekday\(settleDayBusiness\(businesses\)\)/,
    );
  });
});

describe("Size and text", () => {
  it("Given the new screens, then every word comes from `t()` and every color and space from tokens", () => {
    const screens = [
      "features/business-settings/components/BusinessRows.tsx",
      "features/business-settings/screens/BusinessScreen.tsx",
      "features/business-settings/screens/BusinessEditScreen.tsx",
    ];
    const all = [...files("features/business-settings"), ...files("app/business")];
    const tsx = all.filter((path) => path.endsWith(".tsx"));
    const having = (pattern: RegExp) => tsx.filter((path) => pattern.test(read(path)));

    expect(screens.filter((path) => read(path) === "")).toEqual([]);
    expect(having(/>[ \t\n]*[A-Za-z][A-Za-z ,.'!?]*[ \t\n]*<\//)).toEqual([]);
    expect(having(/\b(?:title|label|placeholder|accessibilityLabel|aria-label)="/)).toEqual([]);
    expect(having(/#[0-9a-fA-F]{3,8}\b|rgba?\(/)).toEqual([]);
    expect(having(/\b(?:padding|margin|gap)\w*:\s*[1-9]/)).toEqual([]);
    expect(having(/className=/)).toEqual([]);
  });

  it("Given the app bundle, then this change adds at most 45,000 bytes (measured 44,656; autopilot default, was 25,000) and the cap is not raised", () => {
    const limit = JSON.parse(read("../bundle-limit.json")) as { maxBytes: number };

    // Only the cap can be checked here; the added bytes are measured with `expo export`.
    // 280 KB more since B640: the mascot in sharp frames.
    // 80 KB more since B563: invoices on the phone.
    // 30 KB less since B715: small doors, no JSON Schema writer, no SVG text reader.
    // 70 KB more since phones of any country: the list, and room for the pilot screens.
    // 50 KB more since B786 to B788: change the tech, pick a map app, copy a job.
    // 150 KB more since B782: six drawn backgrounds take 80, the rest is room.
    // 50 KB more since past jobs from a file: shown on the phone, and the shared contract grew.
    // 50 KB more since B866 and B867: the note for next time and "Nice work".
    // 100 KB more since the design pass of Dec 27: every page again, on parts of @jovi/ui.
    // 300 KB more until B920: the new Today and job page stand beside the old ones (ADR 0028), which go then.
    // 600 KB more until B920: ten 3D pictures (312 KB, as on the web), and the rest of the new pages beside the old ones.
    // 100 KB more until B920: the last parts of this release; the old pages that go in B920 are still inside.
    expect(limit.maxBytes).toBe(7_400_000);
  });
});
