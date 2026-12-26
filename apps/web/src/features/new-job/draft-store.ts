// The New job draft in the tab's sessionStorage, one per person and business (F1 "draft
// autosaves"). It goes when the tab closes or the session ends (B390). The user id is in the key
// too: a session that dies while the page is closed clears nothing. Never localStorage (personal data).
import { DRAFT_PREFIX } from "./clear-drafts";
import { asDraft, type NewJobDraft } from "./form";

const keyOf = (userId: string, businessId: string) => `${DRAFT_PREFIX}${userId}.${businessId}`;

/** The saved draft, or null when none or it no longer reads as one. */
export function readDraft(
  storage: Storage,
  userId: string,
  businessId: string,
): NewJobDraft | null {
  try {
    const saved = storage.getItem(keyOf(userId, businessId));
    if (saved === null) return null;
    return asDraft(JSON.parse(saved));
  } catch {
    return null;
  }
}

/** False when the tab refused it (full or blocked); the drawer keeps working. */
export function saveDraft(
  storage: Storage,
  userId: string,
  businessId: string,
  draft: NewJobDraft,
): boolean {
  try {
    storage.setItem(keyOf(userId, businessId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(storage: Storage, userId: string, businessId: string): void {
  try {
    storage.removeItem(keyOf(userId, businessId));
  } catch {
    // Nothing to do: the next read finds the old draft at worst.
  }
}
