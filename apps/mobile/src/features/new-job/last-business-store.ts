// The business last used on New job, per person on this phone (B80). Only an id, which the token
// already holds, so it is not cleared on sign out; another person never reads it.
// Spec: agent-os/specs/2026-12-19-1430-new-job-business-picker
import type { DraftStorage } from "./draft-store";

/** Storage key start; the person follows. */
export const LAST_BUSINESS_KEY_PREFIX = "jovi.newJob.lastBusiness";

// secure-store keys allow only letters, digits, ".", "-" and "_".
const keyPart = (id: string) => id.replace(/[^A-Za-z0-9-]/g, "");

export function createLastBusinessStore(storage: DraftStorage, userId: string) {
  const key = `${LAST_BUSINESS_KEY_PREFIX}.${keyPart(userId)}`;
  return {
    key,
    load: () => storage.getItem(key),
    save: (businessId: string) => storage.setItem(key, businessId),
  };
}

export type LastBusinessStore = ReturnType<typeof createLastBusinessStore>;
