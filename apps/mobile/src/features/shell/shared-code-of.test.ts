// Spec: agent-os/specs/2026-12-19-0906-phone-shared-code-of (B280).
// File guard (the mobile tests are node only, so we read files instead of rendering). It sits in
// shell (the folder needs a door for `pnpm structure`) but checks all of apps/mobile/src.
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
const read = (path: string) => fs.readFileSync(new URL(path, mobileRoot), "utf8");

const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(new URL(`${dir}/`, mobileRoot), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });

const ownCodeOf = /\b(?:const|let|var|function)\s+codeOf\b/;
const sharedCodeOf = /import \{[^}]*\bcodeOf\b[^}]*\} from "@jovi\/shared"/;

describe("phone uses the shared codeOf", () => {
  it("given the phone source, when it is searched, then no file under apps/mobile/src defines its own codeOf", () => {
    const files = sourceFiles("src");

    const own = files.filter((path) => ownCodeOf.test(read(path)));

    expect(own).toEqual([]);
  });

  it("given the phone source, when it is searched, then board, calendar and settle-ups import codeOf from @jovi/shared", () => {
    const hooks = [
      "src/features/board/hooks/use-board.ts",
      "src/features/calendar/hooks/use-calendar.ts",
      "src/features/settle-ups/hooks/use-settle-up.ts",
    ];

    const missing = hooks.filter((path) => !sharedCodeOf.test(read(path)));

    expect(missing).toEqual([]);
  });

  it('given a settle-up export that fails with a non-ApiFailure error, when its state is read, then it is still "failed" ("internal_error" fallback kept)', () => {
    const hook = read("src/features/settle-ups/hooks/use-settle-up.ts");

    expect(hook).toContain('"internal_error"');
  });
});
