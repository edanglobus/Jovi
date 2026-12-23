// Spec: agent-os/specs/2026-12-19-0240-shared-warning-dialog (B253), 2026-12-23-1433-phone-money-v4 (B381).
// File guard (the mobile tests are node only, so we read files instead of rendering). It sits in
// shell (the folder needs a door for `pnpm structure`) but checks every feature folder.
import { describe, expect, it } from "vitest";

interface Entry {
  name: string;
  isDirectory(): boolean;
}
interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
}
const nodeProcess = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process;
const fs = nodeProcess.getBuiltinModule("node:fs") as Fs;

const mobileRoot = new URL("../../../", import.meta.url);
const uiRoot = new URL("../../../../../packages/ui/", import.meta.url);
const read = (root: URL, path: string) => fs.readFileSync(new URL(path, root), "utf8");

const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(new URL(`${dir}/`, mobileRoot), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });

const featureFiles = sourceFiles("src/features");

describe("shared warning Dialog", () => {
  it("given @jovi/ui, when it is imported, then it exports Dialog, and its story sets parameters.design to Figma node 62-842", () => {
    const index = read(uiRoot, "src/index.ts");

    const story = read(uiRoot, "src/components/Dialog.stories.tsx");

    expect(index).toMatch(/export \{[^}]*\bDialog\b[^}]*\} from "\.\/components\/Dialog"/);
    expect(story).toMatch(/design:\s*"[^"]*node-id=62-842"/);
  });

  it("given the mobile feature folders, when their files are read, then SettleDialog.tsx, OverlapDialog.tsx and SignOutDialog.tsx no longer exist", () => {
    const names = featureFiles.map((path) => path.split("/").pop());

    const left = names.filter((name) =>
      ["SettleDialog.tsx", "OverlapDialog.tsx", "SignOutDialog.tsx"].includes(name ?? ""),
    );

    expect(left).toEqual([]);
  });

  it("given the mobile feature folders, when their files are read, then no file draws its own warning dialog (a Modal with a warningSoft icon circle)", () => {
    const own = featureFiles.filter((path) => {
      const text = read(mobileRoot, path);
      return /<Modal\b/.test(text) && text.includes("warningSoft");
    });

    expect(own).toEqual([]);
  });

  it("given the mobile feature folders, when their files are read, then SettleConfirm (Money and a tech's balance), BusyDialog (New job) and TabScreen import Dialog from @jovi/ui", () => {
    const screens = ["SettleConfirm", "BusyDialog", "TabScreen"].map((name) => {
      const path = featureFiles.find((file) => file.endsWith(`/${name}.tsx`));
      return {
        name,
        imports: path
          ? /import \{[^}]*\bDialog\b[^}]*\} from "@jovi\/ui"/.test(read(mobileRoot, path))
          : false,
      };
    });

    expect(screens.filter((screen) => !screen.imports).map((screen) => screen.name)).toEqual([]);
  });
});
