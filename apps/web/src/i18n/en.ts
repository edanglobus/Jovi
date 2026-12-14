import type { TextEntry } from "@jovi/shared";

// Every word the web shows, by key (constants-and-text.md). US English for V0; `he.ts` comes
// later with the same keys. Words fit any service business, not only locksmiths.
export const en = {
  "app.name": "Jovi",
  "app.tagline": "Jobs, team and money in one place",

  // Shown when config.json is missing or wrong. The detail goes to the console only.
  "start.error.title": "Jovi can't start",
  "start.error.body": "Something is wrong with this site's setup. Try again later.",
} satisfies Record<string, TextEntry>;

export type TextKey = keyof typeof en;
