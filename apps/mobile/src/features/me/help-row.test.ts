// Spec: agent-os/specs/2026-12-22-2308-help-screens (B328): the Me tab's Help row and the Help route.
import { describe, expect, it } from "vitest";
import { meLinks } from "./me-links";

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const appDir = new URL("../../app/", import.meta.url);
/** The file's text; a file that is not there yet is empty. */
const read = (path: string, dir: URL) => {
  const url = new URL(path, dir);
  return fs.existsSync(url) ? fs.readFileSync(url, "utf8") : "";
};

describe("Getting there (B328)", () => {
  it("Given the phone's Me tab, when Help is tapped, then Help opens, and Back returns to Me", () => {
    const link = (meLinks as { label: string; href: string }[]).find((one) => one.label === "Help");
    const route = read("help.tsx", appDir);
    const screen = read("screens/HelpScreen.tsx", new URL("../help/", import.meta.url));
    const layout = read("_layout.tsx", appDir);
    const signedIn = layout.slice(layout.indexOf('guard={screen === "tabs"}'));

    expect(link?.href).toBe("/help");
    expect(route).toMatch(/features\/help/);
    expect(signedIn).toContain('name="help"');
    // What the way back says and does: features/shell/way-back.test.ts.
    expect(screen).toContain('parent={{ label: t("tabs.me"), href: "/me" }}');
  });
});
