// The color pairs the v4 design uses, checked in CI (contrast-pairs.test.ts). Add a pair here
// before a screen uses it. Spec: agent-os/specs/2026-12-22-0300-jovi-tokens/shape.md.
import type { ContrastPair } from "./contrast";

const text = (foreground: string, backgrounds: string[]): ContrastPair[] =>
  backgrounds.map((background) => ({ foreground, background, kind: "text" }));

const nonText = (foreground: string, backgrounds: string[]): ContrastPair[] =>
  backgrounds.map((background) => ({ foreground, background, kind: "non-text" }));

const pageBackgrounds = ["bg/surface", "bg/page", "bg/selected"];

export const contrastPairs: readonly ContrastPair[] = [
  ...text("text/primary", pageBackgrounds),
  ...text("text/secondary", pageBackgrounds),
  ...text("text/tertiary", pageBackgrounds),
  ...text("text/link", pageBackgrounds),
  ...text("money/positive", pageBackgrounds),
  // 4.23:1 on bg/page and 3.98:1 on bg/selected: white cards only (question for Edan).
  ...text("text/quaternary", ["bg/surface"]),
  ...text("text/on-action", [
    "action/primary",
    "action/primary-hover",
    "action/destructive",
    "action/destructive-pressed",
  ]),
  ...["success", "warning", "danger", "info", "neutral"].flatMap((status) =>
    nonText(`status/${status}`, ["bg/surface", "bg/page"]),
  ),
];
