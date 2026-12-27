// Whether Today opens "Don't miss a job" by itself (B790): once per person, on a phone that was never asked.
// Spec: agent-os/specs/2026-12-26-2030-ask-for-notifications
import type { DeviceStorage } from "../auth";
import { type PhonePermission, readPermission } from "./permission";

const keyOf = (userId: string) => `jovi.notifications.asked.${userId}`;

interface Kept {
  storage: DeviceStorage;
  userId: string;
}

/**
 * Opens the page once. The note is saved before it opens, so a swipe back or a closed app counts as
 * shown, but only while Today is still in front: joining goes through Today more than once.
 * When the storage fails nothing opens: better no page than one at every visit.
 */
export async function askOnce({
  phone,
  storage,
  userId,
  isInFront,
  open,
}: Kept & { phone: PhonePermission; isInFront: () => boolean; open: () => void }): Promise<void> {
  if ((await readPermission(phone)) !== "undetermined") return;
  try {
    if ((await storage.getItem(keyOf(userId))) !== null || !isInFront()) return;
    await noteAsk({ storage, userId });
  } catch (error) {
    console.warn("notification ask note failed", error instanceof Error ? error.name : "unknown");
    return;
  }
  // Another page came to the front during the save: ask at the next visit.
  if (isInFront()) open();
  else await forgetAsk({ storage, userId });
}

/** The person has seen the page, from Today or from Me. */
export const noteAsk = ({ storage, userId }: Kept) => storage.setItem(keyOf(userId), "yes");

/** Not shown after all, or after a yes: an iPhone moves the note to a new phone, which has to be asked again. */
export async function forgetAsk({ storage, userId }: Kept): Promise<void> {
  await storage.removeItem(keyOf(userId)).catch(() => undefined);
}
