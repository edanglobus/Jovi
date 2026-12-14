// Keeps the unsent New job draft on the phone (F1: it comes back after the app is closed). It
// holds phone and address, so it goes to secure-store (chunked), never AsyncStorage.
import { draftSchema, isBlankDraft, type NewJobDraft } from "./form";

/** The storage shape the auth feature's chunked secure-store gives; tests pass a map. */
export interface DraftStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** One draft per signed-in person, so someone else on the same phone never sees it. */
export function createDraftStore(storage: DraftStorage, userId: string) {
  // secure-store keys allow only letters, digits, ".", "-" and "_".
  const key = `jovi.newJob.draft.${userId.replace(/[^A-Za-z0-9-]/g, "")}`;
  return {
    key,
    async load(): Promise<NewJobDraft | null> {
      const saved = await storage.getItem(key);
      if (saved === null) return null;
      try {
        const parsed = draftSchema.safeParse(JSON.parse(saved));
        return parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    },
    /** A blank draft removes the saved one. */
    async save(draft: NewJobDraft): Promise<void> {
      if (isBlankDraft(draft)) await storage.removeItem(key);
      else await storage.setItem(key, JSON.stringify(draft));
    },
    clear: () => storage.removeItem(key),
  };
}

export type DraftStore = ReturnType<typeof createDraftStore>;
