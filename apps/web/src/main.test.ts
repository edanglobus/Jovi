// Spec: agent-os/specs/2026-12-23-0014-web-split-bundle (Build and size check). A real build in a
// folder of its own: `sideEffects` in package.json can drop a stylesheet without any error.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const webDir = fileURLToPath(new URL("..", import.meta.url));
const viteDir = dirname(createRequire(import.meta.url).resolve("vite/package.json"));
const out = mkdtempSync(join(tmpdir(), "jovi-web-build-"));
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("web build", () => {
  it("Given the web build, then its CSS still holds the rules of `features/ui/ui.css` (`[data-skeleton]`)", () => {
    const build = spawnSync(
      process.execPath,
      [join(viteDir, "bin/vite.js"), "build", "--bypass-lock", "--outDir", out, "--emptyOutDir"],
      { cwd: webDir, encoding: "utf8", env: { PATH: dirname(process.execPath) } },
    );
    const files = build.status === 0 ? readdirSync(join(out, "assets")) : [];
    const css = files
      .filter((name) => name.endsWith(".css"))
      .map((name) => readFileSync(join(out, "assets", name), "utf8"))
      .join("\n");

    expect(build.status, build.stderr).toBe(0);
    expect(css).toMatch(/\[data-skeleton\]\s*\{\s*animation:/);
    expect(css).toContain("@keyframes jovi-pulse");
    expect(css).toContain("[data-phone-rows]");
  }, 120_000);
});
