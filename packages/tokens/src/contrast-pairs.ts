// The color pairs the v4 design uses, checked in CI (contrast-pairs.test.ts). Add a pair here
// before a screen uses it. Spec: agent-os/specs/2026-12-22-0300-jovi-tokens/shape.md.
import type { ContrastPair } from "./contrast";

const text = (foreground: string, backgrounds: string[]): ContrastPair[] =>
  backgrounds.map((background) => ({ foreground, background, kind: "text" }));

const nonText = (foreground: string, backgrounds: string[]): ContrastPair[] =>
  backgrounds.map((background) => ({ foreground, background, kind: "non-text" }));

const pageBackgrounds = ["bg/surface", "bg/page", "bg/selected"];

const STEPS = ["needs-tech", "waiting", "accepted", "on-the-way", "arrived", "done", "late"];

export const contrastPairs: readonly ContrastPair[] = [
  ...text("text/primary", pageBackgrounds),
  ...text("text/secondary", pageBackgrounds),
  ...text("text/tertiary", pageBackgrounds),
  // bg/brand-subtle: a hovered Tertiary button (B364). bg/brand-selected: the picked tab (B351).
  ...text("text/link", [...pageBackgrounds, "bg/brand-subtle", "bg/brand-selected"]),
  ...text("money/positive", pageBackgrounds),
  // 4.23:1 on bg/page and 3.98:1 on bg/selected: white cards only (question for Edan).
  ...text("text/quaternary", ["bg/surface"]),
  ...text("text/on-action", [
    "action/primary",
    "action/primary-hover",
    "action/destructive",
    "action/destructive-pressed",
  ]),
  // The main button while it is off (spec 2026-12-27-0140).
  ...text("text/tertiary", ["border/default"]),
  // A chosen chip.
  ...text("text/link", ["status/info-bg"]),
  ...["success", "warning", "danger", "info", "neutral"].flatMap((status) =>
    nonText(`status/${status}`, ["bg/surface", "bg/page"]),
  ),
  // B342 web primitives: avatar tints (neutral is text/secondary on bg/selected, above),
  // the checked box and its check, the input's error line.
  ...["success", "warning", "info"].flatMap((tone) =>
    text(`status/${tone}`, [`status/${tone}-bg`]),
  ),
  ...nonText("fg/brand", ["bg/surface"]),
  // The line around the field being typed in.
  ...nonText("border/focus", ["bg/surface", "bg/page"]),
  ...nonText("text/on-action", ["fg/brand"]),
  // B372: the DataTable's rows, also hovered and open; danger is a late job, warning unpaid money.
  ...["text/primary", "text/secondary", "text/tertiary"].flatMap((name) =>
    text(name, ["bg/hover", "bg/brand-subtle"]),
  ),
  ...["status/danger", "status/warning"].flatMap((name) =>
    text(name, ["bg/surface", "bg/hover", "bg/brand-subtle"]),
  ),
  // B460: the tinted Insights card, and the best number of a column.
  ...["text/primary", "text/secondary"].flatMap((name) => text(name, ["chart/card-tint"])),
  ...text("chart/best", ["status/info-bg", "bg/surface"]),
  // B462: a day's amount on every shade of the phone's calendar; a settle-up day's weekday.
  ...text("text/primary", [
    "chart/busy-2",
    "chart/busy-3",
    "chart/busy-4",
    "chart/kept",
    "chart/none",
  ]),
  ...text("text/tertiary", ["chart/none"]),
  ...text("status/danger", ["bg/selected"]),
  // B672: the web's old v3 names in Dark (apps/web/src/styles/dark.css).
  ...text("status/danger", ["status/danger-bg"]),
  ...text("text/tertiary", ["bg/brand-selected"]),
  // B545: the headline over the mascot. Yellow in every look, so its words stay dark (B671).
  ...text("text/on-mascot", ["bg/mascot"]),
  // B465: the counts inside a column's parts, with chart/kept above.
  ...text("text/primary", ["chart/parts"]),
  // B913: in the new look a card is `bg/hover`.
  ...["text/link", "money/positive", "chart/best"].flatMap((name) => text(name, ["bg/hover"])),
  // The Servlex look (B894): a step's cell and its words, also as a title on the page; the blue card.
  ...STEPS.flatMap((step) => [
    ...text("step/on", [`step/${step}`]),
    ...text(`step/${step}-text`, ["bg/surface", "bg/page", "bg/hover"]),
    ...nonText(`step/${step}`, ["bg/surface"]),
  ]),
  ...["day/text", "day/soft"].flatMap((name) => text(name, ["day/from", "day/middle", "day/to"])),
  ...text("day/action-text", ["day/action"]),
  // The dark words over a column.
  ...text("text/on-action", ["text/primary"]),
];
