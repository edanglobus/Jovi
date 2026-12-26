// Reads the small DTCG (2025.10) subset Jovi uses: groups with $type, tokens with $value, and
// `{path.to.token}` aliases. Pure: the writer passes the parsed JSON in.

export type Token = { type: string; value: unknown };
export type ColorValue = { hex: string; alpha?: number };

type Group = { [key: string]: unknown };

function isGroup(node: unknown): node is Group {
  return node !== null && typeof node === "object" && !Array.isArray(node);
}

/** Every token by its dot path ("primitive.gray.900"), with the $type it has or inherits. */
export function flattenTokens(files: unknown[]): Map<string, Token> {
  const tokens = new Map<string, Token>();
  const walk = (node: Group, path: string[], inherited: string | undefined) => {
    const type = typeof node.$type === "string" ? node.$type : inherited;
    if ("$value" in node) tokens.set(path.join("."), { type: type ?? "", value: node.$value });
    for (const [key, child] of Object.entries(node)) {
      if (!key.startsWith("$") && isGroup(child)) walk(child, [...path, key], type);
    }
  };
  for (const file of files) if (isGroup(file)) walk(file, [], undefined);
  return tokens;
}

const aliasPattern = /^\{([^}]+)\}$/;

/** The value with every alias replaced by the value it points to. */
export function resolve(tokens: Map<string, Token>, value: unknown): unknown {
  if (typeof value === "string") {
    const alias = value.match(aliasPattern)?.[1];
    if (alias === undefined) return value;
    const target = tokens.get(alias);
    if (!target) throw new Error(`Unknown token alias {${alias}}`);
    return resolve(tokens, target.value);
  }
  if (Array.isArray(value)) return value.map((item) => resolve(tokens, item));
  if (isGroup(value)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolve(tokens, v)]));
  }
  return value;
}

/** "#RRGGBB", or "#RRGGBBAA" when the color has alpha under 1. Upper case. */
export function toHex(color: ColorValue): string {
  const hex = color.hex.toUpperCase();
  if (color.alpha === undefined || color.alpha >= 1) return hex;
  const alpha = Math.round(color.alpha * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
  return `${hex}${alpha}`;
}

export type ResolvedColors = {
  /** "gray/900" -> "#0E1B2B" (Figma's primitive/* names). */
  primitive: Record<string, string>;
  /** "text/primary" -> "#0E1B2B". */
  semantic: Record<string, string>;
};

/** The colors under one group ("dark"), resolved to hex, by their Figma-style name. */
export function colorsUnder(tokens: Map<string, Token>, group: string): Record<string, string> {
  const colors: Record<string, string> = {};
  for (const [path, token] of tokens) {
    if (token.type !== "color" || !path.startsWith(`${group}.`)) continue;
    const name = path.slice(group.length + 1).replaceAll(".", "/");
    colors[name] = toHex(resolve(tokens, token.value) as ColorValue);
  }
  return colors;
}

/** Every primitive and semantic color. */
export function resolveColors(files: unknown[]): ResolvedColors {
  const tokens = flattenTokens(files);
  return {
    primitive: colorsUnder(tokens, "primitive"),
    semantic: colorsUnder(tokens, "semantic"),
  };
}
