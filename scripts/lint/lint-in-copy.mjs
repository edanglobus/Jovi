// Lints one made-up file with the repo's real Biome rules, for the lint rule tests.
// Biome skips plugins on stdin and picks rules by path, so the file sits at its real path inside a
// throwaway copy of the config. Never in the repo itself: Biome reads the folders around a file, so
// two test files at once broke each other when one removed its folder.
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = fileURLToPath(new URL("../..", import.meta.url));

export function lintInCopy(folder, name, code) {
  const root = mkdtempSync(join(tmpdir(), "jovi-lint-"));
  try {
    for (const config of ["biome.json", ".gitignore"]) {
      copyFileSync(join(REPO, config), join(root, config));
    }
    cpSync(join(REPO, "scripts/lint"), join(root, "scripts/lint"), { recursive: true });
    const file = resolve(root, folder, name);
    mkdirSync(resolve(root, folder), { recursive: true });
    writeFileSync(file, code);
    const run = spawnSync(
      "pnpm",
      [
        "--dir",
        REPO,
        "exec",
        "biome",
        "lint",
        `--config-path=${root}`,
        "--max-diagnostics=50",
        file,
      ],
      { encoding: "utf8" },
    );
    const out = `${run.stdout}${run.stderr}`;
    // A run that never read the file must not look like "nothing flagged".
    if (!out.includes("Checked 1 file")) {
      throw new Error(`Biome did not lint ${folder}/${name}: ${out}`, { cause: run.error });
    }
    return { status: run.status, out };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
