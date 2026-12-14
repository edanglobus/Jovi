import type { TextEntry } from "@jovi/shared";

// Every word the app shows, by key (constants-and-text.md). US English for V0; `he.ts` comes
// later with the same keys. Words fit any service business, not only locksmiths.
export const en = {
  "app.name": "Jovi",
  "app.tagline": "Jobs, team and money in one place",
  "app.crash.title": "Something went wrong",
  "app.crash.body": "Your data is safe. Try again.",
  "app.crash.retry": "Try again",

  // One per common API error code; module codes are added with their screens.
  "errors.general": "Something went wrong. Try again.",
  "errors.validation_failed": "Check the highlighted fields.",
  "errors.unauthorized": "Your session ended. Sign in again.",
  "errors.forbidden": "You don't have access to this.",
  "errors.not_found": "We couldn't find that. It may have been removed.",
  "errors.conflict": "This changed in the meantime. Refresh and try again.",
  "errors.rate_limited": "Too many tries. Wait a moment and try again.",
  "errors.service_unavailable": "We can't reach Jovi right now. Try again soon.",
  "errors.internal_error": "Something went wrong on our side. Try again.",
} as const satisfies Record<string, TextEntry>;

export type TextKey = keyof typeof en;
