// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672). `text/primary` is white in
// Dark, so a veil or a shadow made of it must have a dark look of its own.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FLOAT_SHADOW, LINE_SHADOW, RAISED_SHADOW, SCRIM } from "./layer";

const here = new URL(".", import.meta.url).pathname;

/** The door's shipped files, by name. */
const sources = readdirSync(here)
  .filter((name) => /\.tsx?$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name))
  .map((name) => ({ name, code: readFileSync(join(here, name), "utf8") }));

describe("layers in Dark (B672)", () => {
  it("Given Dark, when a dialog or sheet opens, then the page behind it gets darker, no white veil", () => {
    const classes = SCRIM.split(" ");

    expect(classes).toContain("dark:bg-bg-page/70");
    expect(classes).toContain("bg-text-primary/40");
  });

  it.each([
    ["FLOAT_SHADOW", FLOAT_SHADOW],
    ["RAISED_SHADOW", RAISED_SHADOW],
    ["LINE_SHADOW", LINE_SHADOW],
  ])(
    "Given Dark, when a card, menu or toast shows with %s, then it has no white glow",
    (_, shadow) => {
      expect(shadow.split(" ")).toContain("dark:shadow-none");
    },
  );

  it("Given Dark, then every shadow made of `text/primary` in the door has a dark look in the same file", () => {
    const glowing = sources
      .map(({ name, code }) => ({
        name,
        shadows: code.match(/shadow-\[[^\]]*--color-text-primary[^\]]*\]/g)?.length ?? 0,
        darkLooks: code.match(/dark:(?:[\w-]+:)*shadow-none/g)?.length ?? 0,
      }))
      .filter(({ shadows, darkLooks }) => darkLooks < shadows)
      .map(({ name }) => name);

    expect(glowing).toEqual([]);
  });

  it("Given Dark, when setup shows a phone, then its edge is not white", () => {
    const frame = sources.find(({ name }) => name === "PhoneFrame.tsx")?.code;

    expect(frame).toContain("dark:border-border-strong");
  });
});
