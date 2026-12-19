// The New job draft in the tab's sessionStorage, one per business (F1 "draft autosaves"). Same
// lifetime as the tab's session: a closed tab drops it. Never localStorage (personal data).
import { asDraft, type NewJobDraft } from "./form";

const keyOf = (businessId: string) => `jovi.newJob.${businessId}`;

/** The saved draft, or null when none or it no longer reads as one. */
export function readDraft(storage: Storage, businessId: string): NewJobDraft | null {
  try {
    const saved = storage.getItem(keyOf(businessId));
    if (saved === null) return null;
    return asDraft(JSON.parse(saved));
  } catch {
    return null;
  }
}

/** False when the tab refused it (full or blocked); the drawer keeps working. */
export function saveDraft(storage: Storage, businessId: string, draft: NewJobDraft): boolean {
  try {
    storage.setItem(keyOf(businessId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(storage: Storage, businessId: string): void {
  try {
    storage.removeItem(keyOf(businessId));
  } catch {
    // Nothing to do: the next read finds the old draft at worst.
  }
}
