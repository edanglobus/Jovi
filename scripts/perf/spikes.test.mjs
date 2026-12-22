import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const reportPath = join(root, "agent-os/specs/2026-12-22-0200-ui-v4-spikes/spike-report.md");
const spikeNames = ["Uniwind free", "One theme.css", "Sheet pick", "Inter embed"];

/**
 * The report as { name: section text }, one section per "## Spike: <name>" heading.
 * Each section has "Verdict:", "Reason:", "Versions:" and "Commands:" lines.
 */
function readSpikes() {
  assert.ok(existsSync(reportPath), "spike-report.md is missing: run the spikes and write it");
  const text = readFileSync(reportPath, "utf8");
  const spikes = {};
  for (const part of text.split(/^## Spike: /m).slice(1)) {
    const name = part.split("\n")[0].trim();
    spikes[name] = part.split(/^## /m)[0];
  }
  return { text, spikes };
}

const verdictOf = (section) => section.match(/^Verdict:\s*`?(pass|fail|needs phone)`?\s*$/im)?.[1];

describe("spike report", () => {
  it("given the spike report, when it is read, then it has exactly four spikes (Uniwind free, one theme.css, sheet pick, Inter embed), each with a verdict pass, fail or needs phone, a reason, the versions tried and the commands run", () => {
    const { spikes } = readSpikes();

    assert.deepEqual(Object.keys(spikes), spikeNames);
    for (const name of spikeNames) {
      const section = spikes[name];
      assert.ok(verdictOf(section), `${name}: Verdict`);
      assert.match(section, /^Reason:\s*\S/m, `${name}: Reason`);
      assert.match(section, /^Versions:/m, `${name}: Versions`);
      assert.match(section, /^Commands:/m, `${name}: Commands`);
      assert.match(section, /```[\s\S]+?```/, `${name}: commands in a code block`);
    }
  });

  it("given a throwaway copy of apps/mobile with the free uniwind and Tailwind v4 on Expo SDK 58 / RN 0.88, when expo export --platform ios --platform android runs on a test screen with className, then the Uniwind verdict is pass only if both bundles build and hold the theme's hex values, else fail with the error (run)", () => {
    const section = readSpikes().spikes["Uniwind free"];

    const verdict = verdictOf(section);

    assert.ok(verdict === "pass" || verdict === "fail", `Uniwind verdict is ${verdict}`);
    assert.match(section, /expo export --platform ios --platform android/);
    assert.match(section, /uniwind/i);
    assert.match(section, /tailwindcss[^\n]*\b4\./i);
    assert.match(section, /SDK 58|expo[^\n]*\b58\./i);
    assert.match(section, /0\.88/);
    assert.match(section, /className/);
    if (verdict === "pass") {
      assert.match(section, /ios/i);
      assert.match(section, /android/i);
      assert.match(section, /#[0-9a-f]{6}\b/i);
    } else {
      assert.match(section, /error/i);
    }
  });

  it("given one theme.css (@theme, hex and px only, no oklch, no rem), when a Vite web build and the native export both use it, then the theme.css verdict is pass only if both hold the same color and space values (run)", () => {
    const section = readSpikes().spikes["One theme.css"];

    const verdict = verdictOf(section);

    assert.ok(verdict === "pass" || verdict === "fail", `theme.css verdict is ${verdict}`);
    assert.match(section, /@theme/);
    assert.match(section, /vite build/i);
    assert.match(section, /expo export/);
    if (verdict === "pass") {
      assert.match(section, /#[0-9a-f]{6}\b/i);
      assert.match(section, /\b\d+px\b/);
    }
  });

  it("given a fail verdict for Uniwind or theme.css, when the report is read, then it says B349-B354 use the tokens.ts + StyleSheet fallback and no row is blocked", () => {
    const { text, spikes } = readSpikes();

    const failed = ["Uniwind free", "One theme.css"].some(
      (name) => verdictOf(spikes[name] ?? "") === "fail",
    );

    if (failed) {
      assert.match(text, /B349-B354/);
      assert.match(text, /tokens\.ts/);
      assert.match(text, /StyleSheet/);
      assert.match(text, /no row is blocked/i);
    }
  });

  it("given the four sheet options (Expo Router formSheet, @gorhom/bottom-sheet 5, TrueSheet, @expo/ui BottomSheet), when the report is read, then each has peer deps on RN 0.88 + Reanimated 4, whether it bundles in the export, detents + grabber, Cancel on the left, and new dependency count, and one option is named the pick (run)", () => {
    const section = readSpikes().spikes["Sheet pick"];
    const options = ["formSheet", "@gorhom/bottom-sheet", "TrueSheet", "@expo/ui"];

    const rows = options.map((option) =>
      section.split("\n").find((line) => line.startsWith("|") && line.includes(option)),
    );
    const header = section.split("\n").find((line) => line.startsWith("|") && /peer/i.test(line));
    const pick = section.match(/^Pick:\s*(.+)$/m)?.[1] ?? "";

    assert.ok(header, "a table with a peer deps column");
    for (const words of [/peer/i, /bundles/i, /detents/i, /grabber/i, /cancel/i, /new dep/i]) {
      assert.match(header, words);
    }
    for (const [index, row] of rows.entries()) {
      assert.ok(row, `${options[index]} has a row`);
      assert.equal(
        row.split("|").length,
        header.split("|").length,
        `${options[index]} fills every column`,
      );
    }
    assert.match(section, /0\.88/);
    assert.match(section, /Reanimated 4/i);
    assert.equal(options.filter((option) => pick.includes(option)).length, 1, `Pick: ${pick}`);
  });

  it("given Inter files in the expo-font config plugin of the throwaway copy, when expo prebuild --no-install --clean runs, then the Inter verdict is pass only if Android assets/fonts holds them and iOS Info.plist UIAppFonts lists them (run)", () => {
    const section = readSpikes().spikes["Inter embed"];

    const verdict = verdictOf(section);

    assert.ok(verdict === "pass" || verdict === "fail", `Inter verdict is ${verdict}`);
    assert.match(section, /expo prebuild --no-install --clean/);
    assert.match(section, /expo-font/);
    if (verdict === "pass") {
      assert.match(section, /assets\/fonts/);
      assert.match(section, /UIAppFonts/);
      assert.match(section, /Inter[^\n]*\.(ttf|otf)/);
    }
  });

  it("given this PR, when its files are listed, then none is under apps/mobile, apps/web/src or packages/ui (spike code stays in the throwaway copy)", () => {
    const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });

    const committed = git("diff", "--name-only", "origin/pre-develop...HEAD").split("\n");
    const working = git("status", "--porcelain", "--untracked-files=all")
      .split("\n")
      .map((line) => line.slice(3));
    const files = [...committed, ...working].filter(Boolean);

    const inApps = files.filter((file) =>
      /^(apps\/mobile\/|apps\/web\/src\/|packages\/ui\/)/.test(file),
    );
    assert.deepEqual(inApps, []);
  });
});
