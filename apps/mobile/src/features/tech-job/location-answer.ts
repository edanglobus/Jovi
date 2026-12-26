// What the person said on the location page (B802), kept on this phone for each person and business.
// Spec: agent-os/specs/2026-12-26-2300-location-per-tech
import type { DeviceStorage } from "../auth";
import type { LocationAnswer } from "./status-point";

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
      try {
        const kept = await storage.getItem(key);
        if (kept === null) return null;
        const at = kept.startsWith(YES) ? Number(kept.slice(YES.length)) : Number.NaN;
        return Number.isFinite(at) ? { shares: true, at } : no;
      } catch {
        return no;
      }
    },
    /** Not saved: the answer still counts for this tap, and the page asks again at the next. */
    async save(shares: boolean): Promise<void> {
      try {
        await storage.setItem(key, shares ? `${YES}${now()}` : "no");
      } catch (error) {
        console.warn("location answer not saved", error instanceof Error ? error.name : "unknown");
      }
    },
  };
}
