// The end of a session clears the drafts (B390). A file of its own, as that code is in the first load
// and the form's rules are not.

/** What the key of every draft starts with; `draft-store.ts` adds the person and the business. */
export const DRAFT_PREFIX = "jovi.newJob.";

/** Every person's drafts on this tab, for the end of a session (B390). */
export function clearDrafts(storage: Storage): void {
  try {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) if (key?.startsWith(DRAFT_PREFIX)) storage.removeItem(key);
  } catch {
    // Nothing to do: the next person's key is another one.
  }
}
