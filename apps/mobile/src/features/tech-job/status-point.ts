// The GPS point of a status move (F3), only if the phone allows. No tracking. "Arrived" takes one
// reading at the tap; "On the way" may take the place the phone already has, so the tap is not held up.
// The phone's location sits behind a small port; the adapter is in hooks/phone-location.ts.
// Specs: agent-os/specs/2026-12-14-2355-status-gps, 2026-12-26-2200-faster-on-my-way,
// 2026-12-26-2300-location-per-tech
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
  /** The place the phone already has, within RECENT_PLACE, or null. It takes no new reading. */
  recent(): Promise<RawPoint | null>;
}

/**
 * How old (ms) and how far off (meters) a place may be for "On the way". The text the tech agrees to
 * (`techJob.location.body`) and the Privacy page name the 15 seconds: change all three together.
 */
export const RECENT_PLACE = { maxAge: 15_000, requiredAccuracy: 100 } as const;

export const unavailableLocation: PhoneLocation = {
  status: async () => "unavailable",
  ask: async () => "unavailable",
  current: async () => null,
  recent: async () => null,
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

/**
 * Gives no recent place until the person's yes is older than such a place can be: they may have said
 * it in the phone's settings a moment ago, and a place from before it is not ours to send.
 */
export function sinceConsent(phone: PhoneLocation, now = Date.now): PhoneLocation {
  let hadNoYes = false;
  let allowedAt = Number.NEGATIVE_INFINITY;
  const seen = (status: PermissionStatus) => {
    if (status === "granted" && hadNoYes) allowedAt = now();
    hadNoYes = status !== "granted";
    return status;
  };
  return {
    status: async () => seen(await phone.status()),
    ask: async () => seen(await phone.ask()),
    current: () => phone.current(),
    recent: async () => (now() - allowedAt > RECENT_PLACE.maxAge ? phone.recent() : null),
  };
}

/** What the person said on the location page of one business, and when (ms). */
export interface LocationAnswer {
  shares: boolean;
  at: number;
}

/**
 * The phone's location for one business (B802). Closed unless the business turned it on for this
 * person and they did not say no. A phone that allowed it for another business still asks here first:
 * until then it says "undetermined", which shows the page.
 */
export function locationFor(
  phone: PhoneLocation,
  isOn: boolean,
  readAnswer: () => Promise<LocationAnswer | null>,
  now = Date.now,
): PhoneLocation {
  if (!isOn) return unavailableLocation;
  return {
    ...phone,
    status: async () => {
      const answer = await readAnswer();
      if (answer && !answer.shares) return "unavailable";
      const status = await phone.status();
      return answer || status === "unavailable" ? status : "undetermined";
    },
    // As sinceConsent: a place from before this yes is not ours to send.
    recent: async () => {
      const answer = await readAnswer();
      const isOld = answer?.shares && now() - answer.at > RECENT_PLACE.maxAge;
      return isOld ? phone.recent() : null;
    },
  };
}

/** What the job screen does next: show a view, send the move (with a point or not), or wait. */
export type MovePlan =
  | { kind: "explainer" }
  | { kind: "denied" }
  | { kind: "send"; location?: StatusPoint }
  | { kind: "stay" };

/** A slow reading must not hold the move back. */
export const READING_TIMEOUT_MS = 5000;
/** The phone answers this from memory; then there is still time for a reading. */
const RECENT_TIMEOUT_MS = 500;

const sendWithout: MovePlan = { kind: "send" };

/** "On the way" may show a view; "Arrived" never does (it sends a point only if allowed). */
export async function planMove(to: MovableStatus, phone: PhoneLocation): Promise<MovePlan> {
  const status = await phone.status();
  if (status === "granted") {
    return sendWithPoint(() => (to === "on_the_way" ? recentOrNew(phone) : phone.current()));
  }
  if (to !== "on_the_way") return sendWithout;
  if (status === "undetermined") return { kind: "explainer" };
  if (status === "denied") return { kind: "denied" };
  return sendWithout;
}

/** Only Continue asks the phone. "Don't share" sends with no point. The caller keeps the answer. */
export async function answerExplainer(
  answer: "continue" | "not_now",
  phone: PhoneLocation,
): Promise<MovePlan> {
  if (answer === "not_now") return sendWithout;
  const status = await phone.ask();
  // Not a place the phone had: it can be from before they said yes (sinceConsent).
  if (status === "granted") return sendWithPoint(() => phone.current());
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

async function recentOrNew(phone: PhoneLocation): Promise<RawPoint | null> {
  // Slow or failing, it says nothing about a new reading.
  const held = await readWithin(() => phone.recent(), RECENT_TIMEOUT_MS);
  return held ?? phone.current();
}

async function sendWithPoint(read: () => Promise<RawPoint | null>): Promise<MovePlan> {
  const raw = await readWithin(read, READING_TIMEOUT_MS);
  const location = raw ? toStatusPoint(raw) : undefined;
  return location ? { kind: "send", location } : sendWithout;
}

/** No point in time, or a failed reading: no point and no error (the move still goes). */
export async function readWithin(
  read: () => Promise<RawPoint | null>,
  ms: number,
): Promise<RawPoint | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([read(), late]);
  } catch {
    // No logger in the app yet (nothing to send it to); the move goes with no point.
    return null;
  } finally {
    clearTimeout(timer);
  }
}
