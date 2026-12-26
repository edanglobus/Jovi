/** What a browser would send for one press on a page with no script. */
export interface Pressed {
  path: string;
  body: URLSearchParams;
}

const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}="([^"]*)"`, "i")
    .exec(tag)?.[1]
    ?.replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
const wordsOf = (html: string) =>
  html
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

interface Form {
  tag: string;
  from: number;
  to: number;
}
const formsOf = (html: string): Form[] =>
  [...html.matchAll(/(<form\b[^>]*>)[\s\S]*?<\/form>/gi)].map((found) => ({
    tag: found[1] ?? "",
    from: found.index,
    to: found.index + found[0].length,
  }));

/** The form around a field or button, or the one its `form` names. */
function formOf(forms: Form[], tag: string, at: number) {
  const id = attribute(tag, "form");
  return forms.find((form) =>
    id === undefined ? form.from < at && at < form.to : attribute(form.tag, "id") === id,
  );
}

function buttonOf(html: string, words: string) {
  const found = [...html.matchAll(/(<button\b[^>]*>)([\s\S]*?)<\/button>/gi)].find(
    ([, , inside = ""]) => wordsOf(inside) === words,
  );
  if (!found) throw new Error(`no button "${words}" on the page`);
  return { tag: found[1] ?? "", at: found.index };
}

/** What the field sends, or null for a radio that is not picked. */
function sentValue(tag: string, wanted: string | undefined) {
  const value = attribute(tag, "value") ?? "";
  if (attribute(tag, "type") !== "radio") return wanted ?? value;
  const isPicked = wanted === undefined ? /\schecked\b/i.test(tag) : wanted === value;
  return isPicked ? value : null;
}

/** Adds the fields of the form, filled. A name in `typed` that no field took is an error. */
function fill(fields: string[], typed: Record<string, string>) {
  const body = new URLSearchParams();
  const left = new Set(Object.keys(typed));
  for (const tag of fields) {
    const name = attribute(tag, "name") ?? "";
    // Nobody can type in a hidden field.
    const wanted = attribute(tag, "type") === "hidden" ? undefined : typed[name];
    const value = sentValue(tag, wanted);
    if (name === "" || value === null) continue;
    body.append(name, value);
    if (wanted !== undefined) left.delete(name);
  }
  if (left.size > 0) throw new Error(`no field to fill for ${[...left].join(", ")}`);
  return body;
}

/**
 * Fills the form of the button with these words and presses it: what is typed, the radio that is
 * picked, hidden fields and the button's own name. Throws when a person could not do it.
 */
export function pressButton(
  html: string,
  words: string,
  typed: Record<string, string> = {},
): Pressed {
  const forms = formsOf(html);
  const button = buttonOf(html, words);
  const form = formOf(forms, button.tag, button.at);
  if (!form) throw new Error(`the button "${words}" has no form`);
  if (attribute(form.tag, "method")?.toLowerCase() !== "post") {
    throw new Error(`the button "${words}" does not post`);
  }
  const path = attribute(button.tag, "formaction") ?? attribute(form.tag, "action");
  if (path === undefined) throw new Error(`the form of "${words}" has no address`);

  const fields = [...html.matchAll(/<input\b[^>]*>/gi)]
    .filter((found) => formOf(forms, found[0], found.index) === form)
    .map(([tag]) => tag);
  const body = fill(fields, typed);
  const own = attribute(button.tag, "name");
  if (own !== undefined) body.append(own, attribute(button.tag, "value") ?? "");
  return { path, body };
}
