// Keeps the unsent New job draft on the phone (F1: it comes back after the app is closed). It
// holds phone and address, so it goes to secure-store (chunked), never AsyncStorage.
import { z } from "zod";
import { draftSchema, isBlankDraft, type NewJobDraft } from "./form";

/** Storage key start; the person and the business follow. */
export const DRAFT_KEY_PREFIX = "jovi.newJob.draft";

/** A draft older than this is dropped on load: customer details don't stay on a phone for good. */
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** The storage shape the auth feature's device storage gives; tests pass a map. */
export interface DraftStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const savedSchema = z.object({ savedAt: z.number(), draft: draftSchema });

// secure-store keys allow only letters, digits, ".", "-" and "_".
const keyPart = (id: string) => id.replace(/[^A-Za-z0-9-]/g, "");

/**
 * One draft per person and business: someone else on the same phone never sees it, and a draft
 * never moves to another business.
 */
export function createDraftStore(
  storage: DraftStorage,
  userId: string,
  businessId: string,
  now: () => number = Date.now,
) {
  const key = `${DRAFT_KEY_PREFIX}.${keyPart(userId)}.${keyPart(businessId)}`;
  return {
    key,
    /** The saved draft, or null when there is none, it is broken, or it is too old. */
    async load(): Promise<NewJobDraft | null> {
      const saved = await storage.getItem(key);
      if (saved === null) return null;
      let parsed: ReturnType<typeof savedSchema.safeParse>;
      try {
        parsed = savedSchema.safeParse(JSON.parse(saved));
      } catch {
        // Not JSON: a write cut short. Dropping it is the handling; there is nothing to show.
        parsed = savedSchema.safeParse(null);
      }
      if (!parsed.success || now() - parsed.data.savedAt > DRAFT_MAX_AGE_MS) {
        await storage.removeItem(key);
        return null;
      }
      return parsed.data.draft;
    },
    /** A blank draft removes the saved one. */
    async save(draft: NewJobDraft): Promise<void> {
      if (isBlankDraft(draft)) await storage.removeItem(key);
      else await storage.setItem(key, JSON.stringify({ savedAt: now(), draft }));
    },
    clear: () => storage.removeItem(key),
  };
}

export type DraftStore = ReturnType<typeof createDraftStore>;
