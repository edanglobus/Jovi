// Spec: agent-os/specs/2026-12-23-0014-web-split-bundle (Build and size check). A real build in a
// folder of its own: `sideEffects` in package.json can drop a stylesheet without any error.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const webDir = fileURLToPath(new URL("..", import.meta.url));
const viteDir = dirname(createRequire(import.meta.url).resolve("vite/package.json"));
const out = mkdtempSync(join(tmpdir(), "jovi-web-build-"));
afterAll(() => rmSync(out, { recursive: true, force: true }));

/** Builds the web once for both tests. `hidden` maps name each file's sources and change no byte of it. */
let done: ReturnType<typeof spawnSync> | undefined;
function buildWeb() {
  done ??= spawnSync(
    process.execPath,
    [
      join(viteDir, "bin/vite.js"),
      "build",
      "--bypass-lock",
      "--outDir",
      out,
      "--emptyOutDir",
      "--sourcemap",
      "hidden",
    ],
    { cwd: webDir, encoding: "utf8", env: { PATH: dirname(process.execPath) } },
  );
  return done;
}

/** The source files in the scripts `index.html` names: the first load. */
function firstLoadSources(): string[] {
  const page = readFileSync(join(out, "index.html"), "utf8");
  const scripts = [...page.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((one) => one[1]);
  return scripts.flatMap((script) => {
    const file = join(out, `${script}.map`);
    // The bundler's own small runtime file has no source.
    if (!existsSync(file)) return [];
    const map = JSON.parse(readFileSync(file, "utf8")) as {
      sources: string[];
    };
    return map.sources;
  });
}

describe("web build", () => {
  it("Given the web build, then its CSS still holds the rules of `features/ui/ui.css` (`[data-skeleton]`)", () => {
    const build = buildWeb();
    const files = build.status === 0 ? readdirSync(join(out, "assets")) : [];
    const css = files
      .filter((name) => name.endsWith(".css"))
      .map((name) => readFileSync(join(out, "assets", name), "utf8"))
      .join("\n");

    expect(build.status, String(build.stderr)).toBe(0);
    expect(css).toMatch(/\[data-skeleton\]\s*\{\s*animation:/);
    expect(css).toContain("@keyframes jovi-pulse");
  }, 120_000);

  // Spec: agent-os/specs/2026-12-23-0044-web-setup-first-steps (First load). The size is the
  // budget check's, `scripts/web-bundle.mjs` in CI.
  it("Given a build, then steps 1 and 2 and their hooks are not in the entry, nor a trade pack or `JobTypeIcon`", () => {
    const build = buildWeb();
    const sources = firstLoadSources();
    const heavy = sources.filter((source) =>
      /trade-packs\/(?!index|schema)|JobTypeIcon|features\/setup\/(pages|components|hooks)\//.test(
        source,
      ),
    );

    expect(build.status, String(build.stderr)).toBe(0);
    expect(sources.length).toBeGreaterThan(100);
    expect(heavy).toEqual([]);
  }, 120_000);

  // Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672).
  it("Given a build, then its CSS holds both looks, and the page asks for look.js in `<head>`", () => {
    const build = buildWeb();
    const page = readFileSync(join(out, "index.html"), "utf8");
    const css = readdirSync(join(out, "assets"))
      .filter((name) => name.endsWith(".css"))
      .map((name) => readFileSync(join(out, "assets", name), "utf8"))
      .join("\n");

    expect(build.status, String(build.stderr)).toBe(0);
    expect(css).toMatch(/\[data-look="?light"?\]\s*\{[^}]*--color-bg-page:\s*\Wf7f6f3/i);
    expect(css).toMatch(/\[data-look="?dark"?\]\s*\{[^}]*--color-bg-page:\s*\W0b1420/i);
    expect(existsSync(join(out, "look.js"))).toBe(true);
    expect(page.split("</head>")[0]).toMatch(/<script src="\/look\.js">/);
  }, 120_000);
});
