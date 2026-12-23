// Control characters (C0, DEL and C1) break lines and hide text, and Postgres refuses a NUL.

/** For a text of one line: a name, an address. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: the rule is about control characters
export const anyControl = /[\u0000-\u001F\u007F-\u009F]/;

/** For a longer text: new lines and tabs are fine. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: the rule is about control characters
export const controlExceptLines = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/;
