// Test helpers for web pages in node (no DOM). Never shipped.
// - expand: calls function components with no hooks down to plain tags, so a test can find a
//   button and call its onClick / onKeyDown like a press
// - wordsOn: every word a person can read in renderToString output
// - filesUnder: source files of a feature, for the "built for change" checks
import { type Dirent, readdirSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactElement, type ReactNode } from "react";

type Props = Record<string, unknown> & { children?: ReactNode };
export type HostElement = { type: string; props: Props; children: HostElement[] };

/** Expands a stateless element tree to its plain tags (components with hooks throw). */
export function expand(node: ReactNode): HostElement[] {
  if (node === null || node === undefined || typeof node === "boolean") return [];
  if (typeof node === "string" || typeof node === "number") return [];
  if (Array.isArray(node)) return node.flatMap((child) => expand(child));
  if (!isValidElement(node)) return [];
  const element = node as ReactElement<Props>;
  if (typeof element.type === "function") {
    const render = element.type as (props: Props) => ReactNode;
    return expand(render(element.props));
  }
  if (typeof element.type !== "string") return expand(element.props.children);
  return [{ type: element.type, props: element.props, children: expand(element.props.children) }];
}

/** All plain tags in the tree, depth first. */
export function allOf(tree: HostElement[]): HostElement[] {
  return tree.flatMap((element) => [element, ...allOf(element.children)]);
}

/** Text inside an element (strings and numbers under it, through components). */
export function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (!isValidElement(node)) return "";
  const element = node as ReactElement<Props>;
  if (typeof element.type === "function") {
    return textOf((element.type as (props: Props) => ReactNode)(element.props));
  }
  return textOf(element.props.children);
}

/** The first button whose text or aria-label is this word. */
export function buttonNamed(tree: HostElement[], name: string): HostElement | undefined {
  return allOf(tree).find(
    (element) =>
      element.type === "button" &&
      (textOf(element.props.children as ReactNode).trim() === name ||
        element.props["aria-label"] === name),
  );
}

/** renderToString escapes quotes and ampersands, so compare with the escaped words. */
export const html = (word: string) =>
  word.replaceAll("&", "&amp;").replaceAll("'", "&#x27;").replaceAll('"', "&quot;");

const fromHtml = (text: string) =>
  text
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

/** Every piece of text a person can read: text between tags plus placeholder, aria-label, alt and title. */
export function wordsOn(page: string): string[] {
  const text = page
    .replace(/<!--.*?-->/g, "")
    .replace(/<style[^>]*>.*?<\/style>/gs, "")
    .split(/<[^>]+>/)
    .map((part) => fromHtml(part).trim())
    .filter((part) => part !== "");
  const attributes = [...page.matchAll(/\s(?:placeholder|aria-label|alt|title)="([^"]*)"/g)].map(
    (match) => fromHtml(match[1] ?? "").trim(),
  );
  return [...text, ...attributes].filter((part) => part !== "");
}

/** Source files (not tests, not fakes) under a folder. Empty when the folder is missing. */
export function sourcesUnder(dir: string): string[] {
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourcesUnder(path);
    return /\.(tsx?|css)$/.test(entry.name) && !/\.(test|fake)\.tsx?$/.test(entry.name)
      ? [path]
      : [];
  });
}

/** Calls an element's handler like the browser would (onClick, onKeyDown). Throws when missing. */
export function fire(element: HostElement | undefined, handler: string, ...args: unknown[]): void {
  const run = element?.props[handler];
  if (typeof run !== "function") throw new Error(`No ${handler} on <${element?.type ?? "none"}>`);
  run(...args);
}
