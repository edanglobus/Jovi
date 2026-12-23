// Control characters (C0, DEL and C1) break lines and hide text, and Postgres refuses a NUL.
// Half a surrogate pair (an emoji cut in two) is no character: Postgres refuses it in JSON.

/** For a text of one line: a name, an address. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: the rule is about control characters
export const anyControl = /[\u0000-\u001F\u007F-\u009F]/;

/** For a longer text: new lines and tabs are fine. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: the rule is about control characters
export const controlExceptLines = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/;

/** Half an emoji. With the u flag a whole pair is one character, so only a half matches. */
export const halfCharacter = /[\uD800-\uDFFF]/u;

// biome-ignore lint/suspicious/noControlCharactersInRegex: the rule is about control characters
const notInOneLine = /[\u0000-\u001F\u007F-\u009F\uD800-\uDFFF]+/gu;

// biome-ignore lint/suspicious/noControlCharactersInRegex: the rule is about control characters
const notInLines = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\uD800-\uDFFF]+/gu;

/** A pasted name or address as one clean line: each run of such characters is one space. */
export const oneLine = (text: string): string => text.replace(notInOneLine, " ").trim();

/** A pasted longer text made clean: tabs and lines stay, every line break is `\n`. */
export const cleanLines = (text: string): string =>
  text.replace(/\r\n?/g, "\n").replace(notInLines, " ").trim();
