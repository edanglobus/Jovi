// Reads a stylesheet for DOM tests: which declarations reach an element, without naming classes.
// Flat rules and at-rules only (no nesting). Never shipped.
import { readFileSync } from "node:fs";

export type CssRule = { selector: string; at: string; body: Map<string, string> };

export function cssRules(path: string): CssRule[] {
  const css = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: CssRule[] = [];
  const open: string[] = [];
  let from = 0;
  for (const { 0: brace, index } of css.matchAll(/[{}]/g)) {
    const text = css.slice(from, index);
    from = index + 1;
    if (brace === "{") {
      // Anything up to the last `;` is a statement such as `@import`.
      open.push(text.slice(text.lastIndexOf(";") + 1).trim());
      continue;
    }
    const selector = open.pop() ?? "";
    const isKeyframe = open.some((one) => one.startsWith("@keyframes"));
    if (selector.startsWith("@") || isKeyframe) continue;
    rules.push({ selector, at: open.join(" "), body: declarations(text) });
  }
  return rules;
}

function declarations(text: string): Map<string, string> {
  const body = new Map<string, string>();
  for (const line of text.split(";")) {
    const colon = line.indexOf(":");
    if (colon > 0) body.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim());
  }
  return body;
}

const matches = (element: Element, selector: string) => {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
};

/** What the rules outside any at-rule declare for this element, in file order. */
export function declared(rules: CssRule[], element: Element, ...names: string[]): string[] {
  return rules
    .filter((rule) => rule.at === "" && matches(element, rule.selector))
    .flatMap((rule) => names.flatMap((name) => rule.body.get(name) ?? []));
}

/** The `:focus-visible` rules that would reach this element once it has the keyboard's focus. */
export function focusRules(rules: CssRule[], element: Element): CssRule[] {
  return rules.filter(
    (rule) =>
      rule.selector.includes(":focus-visible") &&
      rule.selector
        .split(",")
        .some((one) => matches(element, one.replaceAll(":focus-visible", "").trim() || "*")),
  );
}
