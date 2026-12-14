// Turns the shared design tokens into CSS variables (ADR 0016). The output is committed as
// tokens.css (pnpm --filter @jovi/web tokens) and a test fails when the two differ.
import type { colors, radius, space, TextStyle, textStyles, typography } from "@jovi/shared";

export type Tokens = {
  colors: typeof colors;
  space: typeof space;
  radius: typeof radius;
  textStyles: typeof textStyles;
  typography: typeof typography;
};

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

// Figma values are px.
const px = (value: number) => `${value}px`;

function textLines(name: string, style: TextStyle): string[] {
  const prefix = `--text-${kebab(name)}`;
  const lines = [`${prefix}-font-size: ${px(style.fontSize)};`];
  lines.push(`${prefix}-font-weight: ${style.fontWeight};`);
  if (style.lineHeight !== undefined) lines.push(`${prefix}-line-height: ${px(style.lineHeight)};`);
  if (style.letterSpacing !== undefined) {
    lines.push(`${prefix}-letter-spacing: ${px(style.letterSpacing)};`);
  }
  return lines;
}

/** One `:root { ... }` block: colors, space, radius, text styles and font families. */
export function toCssVariables(tokens: Tokens): string {
  const lines = [
    ...Object.entries(tokens.colors).map(([name, value]) => `--color-${kebab(name)}: ${value};`),
    ...Object.entries(tokens.space).map(([name, value]) => `--space-${kebab(name)}: ${px(value)};`),
    ...Object.entries(tokens.radius).map(
      ([name, value]) => `--radius-${kebab(name)}: ${px(value)};`,
    ),
    ...Object.entries(tokens.textStyles).flatMap(([name, style]) => textLines(name, style)),
    `--font-family: "${tokens.typography.fontFamily}";`,
    `--font-mono: "${tokens.typography.monoFamily}";`,
  ];
  return [
    "/* Written by pnpm --filter @jovi/web tokens from @jovi/shared. Do not edit. */",
    ":root {",
    ...lines.map((line) => `  ${line}`),
    "}",
    "",
  ].join("\n");
}
