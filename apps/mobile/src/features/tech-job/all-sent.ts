// "Back online. Everything is sent." (B958): only after something waited and nothing is left, refused ones too.
import type { SavedAction } from "./close-outbox";

/** How long the words stand. */
export const ALL_SENT_MS = 4_000;

/** Undefined `before`: the list was not read yet, so nothing is known to have waited. */
export const isAllSent = (
  before: readonly SavedAction[] | undefined,
  now: readonly SavedAction[],
): boolean => now.length === 0 && (before ?? []).some(({ notSent }) => notSent === null);
