// Turns the DTCG JSON into the committed files: theme.css (Tailwind v4, web and phone) and tokens.ts
// (plain data for code), and looks.css and looks.ts with what Dark and each background change.
// Pure; scripts/write-tokens.ts writes the files.
import { colorsUnder, flattenTokens, resolve, resolveColors, type Token } from "./dtcg";
import { phoneFont } from "./phone-font";

type Dimension = { value: number; unit: "px" | "em" };
type Typography = {
  fontSize: Dimension;
  fontWeight: number;
  lineHeight: number;
  letterSpacing?: Dimension;
};

export type TextStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: string;
  letterSpacing?: number;
};

const header = "Written by pnpm --filter @jovi/tokens tokens from src/json. Do not edit.";

/** "on-action" -> "onAction", "heading-1" -> "heading1". */
function camel(name: string): string {
  return name.replace(/-([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
}

/** Tokens under one group ("radius"), by their last name, values resolved. */
function groupOf(tokens: Map<string, Token>, group: string): [string, unknown][] {
  return [...tokens]
    .filter(([path]) => path.startsWith(`${group}.`))
    .map(([path, token]) => [path.slice(group.length + 1), resolve(tokens, token.value)]);
}

// Names CSS or the browser gives a meaning to. In quotes they would be a plain font name.
const cssFontNames = new Set([
  "-apple-system",
  "BlinkMacSystemFont",
  "ui-sans-serif",
  "system-ui",
  "sans-serif",
]);

/** ["system-ui", "Inter"] -> `system-ui, "Inter"`, a CSS font-family value. */
function fontStack(families: string[]): string {
  return families.map((name) => (cssFontNames.has(name) ? name : `"${name}"`)).join(", ");
}

function textStyle(style: Typography): TextStyle {
  const size = style.fontSize.value;
  return {
    fontFamily: phoneFont,
    fontSize: size,
    lineHeight: Math.round(size * style.lineHeight),
    fontWeight: String(style.fontWeight),
    // React Native takes px: font size x em, 2 places.
    ...(style.letterSpacing && {
      letterSpacing: Math.round(size * style.letterSpacing.value * 100) / 100,
    }),
  };
}

/** Puts "text/on-action" -> hex into { text: { onAction: hex } }; a name with no group stays flat. */
function nest(colors: Record<string, string>): Record<string, string | Record<string, string>> {
  const nested: Record<string, string | Record<string, string>> = {};
  for (const [name, hex] of Object.entries(colors)) {
    const [group = "", key] = name.split("/");
    if (key === undefined) nested[group] = hex;
    else nested[group] = { ...(nested[group] as Record<string, string>), [camel(key)]: hex };
  }
  return nested;
}

export function toTokens(files: unknown[]) {
  const tokens = flattenTokens(files);
  const colors = resolveColors(files);
  const px = (entries: [string, unknown][]) =>
    Object.fromEntries(entries.map(([name, value]) => [camel(name), (value as Dimension).value]));
  return {
    color: { primitive: nest(colors.primitive), semantic: nest(colors.semantic) },
    radius: px(groupOf(tokens, "radius")),
    space: px(groupOf(tokens, "space")),
    text: Object.fromEntries(
      groupOf(tokens, "text").map(([name, style]) => [camel(name), textStyle(style as Typography)]),
    ),
    font: Object.fromEntries(
      groupOf(tokens, "font").map(([name, family]) => [camel(name), fontStack(family as string[])]),
    ),
  };
}

type LookColors = {
  light: Record<string, string>;
  dark: Record<string, string>;
  /** By background ("sky"), then look: only the colors it changes. */
  background: Record<string, { light: Record<string, string>; dark: Record<string, string> }>;
};

function lookColors(files: unknown[]): LookColors {
  const tokens = flattenTokens(files);
  const dark = colorsUnder(tokens, "dark");
  const light = colorsUnder(tokens, "semantic");
  const missing = Object.keys(light).filter((name) => !dark[name]);
  if (missing.length > 0) throw new Error(`No dark value for ${missing.join(", ")}`);
  const names = new Set(groupOf(tokens, "background").map(([path]) => path.split(".")[0] ?? ""));
  return {
    light,
    dark,
    background: Object.fromEntries(
      [...names].map((name) => [
        name,
        {
          light: colorsUnder(tokens, `background.${name}.light`),
          dark: colorsUnder(tokens, `background.${name}.dark`),
        },
      ]),
    ),
  };
}

function colorLines(colors: Record<string, string>): string[] {
  return Object.entries(colors).map(([name, hex]) => `--color-${name.replace("/", "-")}: ${hex};`);
}

export function toThemeCss(files: unknown[]): string {
  const tokens = flattenTokens(files);
  const colors = resolveColors(files);
  const spacing = resolve(tokens, tokens.get("spacing")?.value) as Dimension;
  const lines = ["--*: initial;", `--spacing: ${spacing.value}${spacing.unit};`];
  for (const [name, families] of groupOf(tokens, "font")) {
    lines.push(`--font-${name}: ${fontStack(families as string[])};`);
  }
  lines.push(...colorLines(colors.primitive), ...colorLines(colors.semantic));
  for (const [name, value] of groupOf(tokens, "radius")) {
    lines.push(`--radius-${name}: ${(value as Dimension).value}px;`);
  }
  for (const [name, value] of groupOf(tokens, "text")) {
    const style = value as Typography;
    const px = textStyle(style);
    lines.push(`--text-${name}: ${px.fontSize}px;`);
    lines.push(`--text-${name}--line-height: ${px.lineHeight}px;`);
    lines.push(`--text-${name}--font-weight: ${px.fontWeight};`);
    if (style.letterSpacing) {
      lines.push(`--text-${name}--letter-spacing: ${style.letterSpacing.value}em;`);
    }
  }
  return `/* ${header} */\n@theme {\n${lines.map((line) => `  ${line}`).join("\n")}\n}\n`;
}

/** One constant for each group: a page that names only the text sizes must not load every color. */
export function toTokensTs(files: unknown[]): string {
  const groups = Object.entries(toTokens(files));
  // The styles name the imported `phoneFont`, not its value: an iPhone has another one.
  const written = groups.map(([name, group]) => {
    const data = JSON.stringify(group, null, 2).replaceAll(
      `"fontFamily": ${JSON.stringify(phoneFont)}`,
      `"fontFamily": phoneFont`,
    );
    return `export const ${name} = ${data} as const;\n`;
  });
  const names = groups.map(([name]) => name).join(", ");
  return `// ${header}\nimport { phoneFont } from "./phone-font";\n\n${written.join("\n")}\nexport const tokens = { ${names} } as const;\n`;
}

/** What `data-look` and `data-background` on <html> change. Load it after theme.css. */
export function toLooksCss(files: unknown[]): string {
  const { light, dark, background } = lookColors(files);
  const darkLook = '[data-look="dark"]';
  // A color that Dark and the backgrounds leave alone needs no line: it is in every visitor's first load.
  const changed = new Set(Object.values(background).flatMap((one) => Object.keys(one.light)));
  const darkOnly = Object.fromEntries(
    Object.entries(dark).filter(([name, hex]) => hex !== light[name] || changed.has(name)),
  );
  // Light too: a box marked light is light inside a dark page. First, so a background wins over it.
  const blocks: [string, Record<string, string>][] = [
    ['[data-look="light"]', light],
    [darkLook, darkOnly],
  ];
  for (const [name, colors] of Object.entries(background)) {
    const selector = `[data-background="${name}"]`;
    blocks.push([selector, colors.light], [`${darkLook}${selector}`, colors.dark]);
  }
  const css = blocks.map(
    ([selector, colors]) =>
      `${selector} {\n${colorLines(colors)
        .map((line) => `  ${line}`)
        .join("\n")}\n}\n`,
  );
  return `/* ${header} */\n${css.join("\n")}`;
}

export function toLooksTs(files: unknown[]): string {
  const { dark, background } = lookColors(files);
  const looks = {
    dark: nest(dark),
    background: Object.fromEntries(
      Object.entries(background).map(([name, colors]) => [
        name,
        { light: nest(colors.light), dark: nest(colors.dark) },
      ]),
    ),
  };
  return `// ${header}\nexport const looks = ${JSON.stringify(looks, null, 2)} as const;\n`;
}
