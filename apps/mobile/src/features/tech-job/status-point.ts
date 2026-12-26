// The GPS point of a status move (F3): one reading at the move, only if the phone allows. No
// tracking. The phone's location sits behind a small port; the adapter is in
// hooks/phone-location.ts. Spec: agent-os/specs/2026-12-14-2355-status-gps
import { type MovableStatus, type StatusPoint, statusPointSchema } from "@jovi/shared";

export type PermissionStatus = "granted" | "denied" | "undetermined" | "unavailable";

/** A reading as the phone gives it, before the contract's ranges are checked. */
export interface RawPoint {
  lat: number;
  lng: number;
  accuracyMeters?: number;
}

export interface PhoneLocation {
  status(): Promise<PermissionStatus>;
  /** Asks the phone ("while using" only). Only the explainer's Continue calls it. */
  ask(): Promise<PermissionStatus>;
  /** One reading now, or null when the phone has none. */
  current(): Promise<RawPoint | null>;
}

export const unavailableLocation: PhoneLocation = {
  status: async () => "unavailable",
  ask: async () => "unavailable",
  current: async () => null,
};

/**
 * A dev client built before expo-location has no native module, and loading the library there
 * throws. So the adapter loads only when the module is present, else "unavailable".
 */
export function pickPhoneLocation(hasModule: boolean, load: () => PhoneLocation): PhoneLocation {
  if (!hasModule) return unavailableLocation;
  try {
    return load();
  } catch {
    // No logger in the app yet; "unavailable" already makes the move go with no point.
    return unavailableLocation;
  }
}

/** How old a reading may be and still be "now", and how far off: a few houses. */
export const RECENT_READING = { maxAge: 15_000, requiredAccuracy: 100 } as const;

/**
 * The reading the phone already has when it is fresh (a tech who drives with a map open), else a new
 * one, which can take seconds while the person waits for the button.
 */
export async function recentOrNew<Reading>(phone: {
  recent(limits: typeof RECENT_READING): Promise<Reading | null>;
  fresh(): Promise<Reading>;
}): Promise<Reading> {
  // Failing to give a held one says nothing about a new one.
  const held = await phone.recent(RECENT_READING).catch(() => null);
  return held ?? phone.fresh();
}

/** What the job screen does next: show a view, send the move (with a point or not), or wait. */
export type MovePlan =
  | { kind: "explainer" }
  | { kind: "denied" }
  | { kind: "send"; location?: StatusPoint }
  | { kind: "stay" };

/** A slow reading must not hold the move back. */
export const READING_TIMEOUT_MS = 5000;

const sendWithout: MovePlan = { kind: "send" };

/** "On the way" may show a view; "Arrived" never does (it sends a point only if allowed). */
export async function planMove(to: MovableStatus, phone: PhoneLocation): Promise<MovePlan> {
  const status = await phone.status();
  if (status === "granted") return sendWithPoint(phone);
  if (to !== "on_the_way") return sendWithout;
  if (status === "undetermined") return { kind: "explainer" };
  if (status === "denied") return { kind: "denied" };
  return sendWithout;
}

/** Only Continue asks the phone. Not now sends with no point and asks again next time. */
export async function answerExplainer(
  answer: "continue" | "not_now",
  phone: PhoneLocation,
): Promise<MovePlan> {
  if (answer === "not_now") return sendWithout;
  const status = await phone.ask();
  if (status === "granted") return sendWithPoint(phone);
  if (status === "denied") return { kind: "denied" };
  return sendWithout;
}

/** Open Settings sends nothing: the person taps "On the way" again when back. */
export function answerDenied(
  answer: "continue_without" | "open_settings",
  openSettings: () => void,
): MovePlan {
  if (answer === "continue_without") return sendWithout;
  openSettings();
  return { kind: "stay" };
}

/** Out of range values are dropped, never sent. A bad accuracy alone drops only the accuracy. */
export function toStatusPoint(raw: RawPoint): StatusPoint | undefined {
  const point = statusPointSchema.safeParse({ lat: raw.lat, lng: raw.lng });
  if (!point.success) return undefined;
  const withAccuracy = statusPointSchema.safeParse({
    ...point.data,
    accuracyMeters: raw.accuracyMeters,
  });
  return withAccuracy.success ? withAccuracy.data : point.data;
}

/** `userId`: the person signed in, so a job that went to someone else is not moved (B577). */
export const moveBody = (
  businessId: string,
  status: MovableStatus,
  userId: string | null,
  location?: StatusPoint,
) => ({
  businessId,
  status,
  ...(userId !== null && { techId: userId }),
  ...(location && { location }),
});

async function sendWithPoint(phone: PhoneLocation): Promise<MovePlan> {
  const raw = await readWithin(phone, READING_TIMEOUT_MS);
  const location = raw ? toStatusPoint(raw) : undefined;
  return location ? { kind: "send", location } : sendWithout;
}

/** No point in time, or a failed reading: no point and no error (the move still goes). */
export async function readWithin(phone: PhoneLocation, ms: number): Promise<RawPoint | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([phone.current(), late]);
  } catch {
    // No logger in the app yet (nothing to send it to); the move goes with no point.
    return null;
  } finally {
    clearTimeout(timer);
  }
}
