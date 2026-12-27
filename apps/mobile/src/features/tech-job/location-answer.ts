// What the person said on the location page (B802), kept on this phone for each person and business.
// Spec: agent-os/specs/2026-12-26-2300-location-per-tech
import type { DeviceStorage } from "../auth";
import type { LocationAnswer } from "./status-point";

/** Answers the phone could not save: they count until the app closes. */
const unsaved = new Map<string, LocationAnswer>();

const YES = "yes.";
const no: LocationAnswer = { shares: false, at: 0 };

export function locationAnswers(
  storage: DeviceStorage,
  userId: string,
  businessId: string,
  now = Date.now,
) {
  const key = `jovi.location.${userId}.${businessId}`;
  return {
    /** Null: never asked. A note that can't be read is a no: nothing is asked, read or sent. */
    async read(): Promise<LocationAnswer | null> {
      const held = unsaved.get(key);
      if (held) return held;
      try {
        const kept = await storage.getItem(key);
        if (kept === null) return null;
        const at = kept.startsWith(YES) ? Number(kept.slice(YES.length)) : Number.NaN;
        return Number.isFinite(at) ? { shares: true, at } : no;
      } catch {
        return no;
      }
    },
    /** False: not saved. The answer still counts until the app closes, and an old yes is taken away. */
    async save(shares: boolean): Promise<boolean> {
      const at = now();
      try {
        await storage.setItem(key, shares ? `${YES}${at}` : "no");
        unsaved.delete(key);
        return true;
      } catch (error) {
        console.warn("location answer not saved", error instanceof Error ? error.name : "unknown");
        unsaved.set(key, shares ? { shares, at } : no);
        if (!shares) await storage.removeItem(key).catch(() => undefined);
        return false;
      }
    },
  };
}
