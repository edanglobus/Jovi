// Accept and Can't on the job offer push (B361): which presses count, and when one may be sent.
// Never from the background, never late, never as another person. The API decides who wins.
// Spec: agent-os/specs/2026-12-22-1130-offer-push-buttons
import {
  isUuid,
  type OfferPushAction,
  offerPushActions,
  offerPushCategory,
  type SessionStore,
} from "@jovi/shared";
import type { PushDevice, PushResponse } from "./push-device";
import { warn } from "./push-sign-up";

/** An accept is never kept for later (F15): an older press only opens the offer. */
const MAX_AGE_MS = 30_000;

/** What to open. answer null: only show the offer, the person answers there. */
export interface PressedOffer {
  businessId: string;
  jobId: string;
  answer: OfferPushAction | null;
  /** The answer is not sent after this, also when the offer screen shows late. */
  sendUntil: number;
}

export interface OfferPressDeps {
  device: PushDevice;
  session: Pick<SessionStore, "state" | "subscribe">;
  /** Whether the app is in front. */
  front: { isActive: () => boolean; subscribe: (listener: () => void) => () => void };
  now: () => number;
  open: (offer: PressedOffer) => void;
}

interface Press {
  notificationId: string;
  businessId: string;
  jobId: string;
  /** Who the push was sent to. */
  userId: string;
  answer: OfferPushAction;
}

const isId = (value: unknown): value is string => typeof value === "string" && isUuid(value);

/** Null: a normal tap, another category, or data we did not send. */
function readPress({ action, data }: PushResponse): Press | null {
  const answer = Object.values(offerPushActions).find((known) => known === action);
  if (answer === undefined || typeof data !== "object" || data === null) return null;
  const { category, notificationId, businessId, jobId, userId } = data as Record<string, unknown>;
  if (category !== offerPushCategory) return null;
  if (!isId(notificationId) || !isId(businessId) || !isId(jobId) || !isId(userId)) return null;
  return { notificationId, businessId, jobId, userId, answer };
}

export function createOfferPresses({ device, session, front, now, open }: OfferPressDeps) {
  /** Notifications answered in this app run: the first press wins. */
  const taken = new Set<string>();
  let waiting: { press: Press; sendUntil: number }[] = [];

  function openReady() {
    const state = session.state();
    if (state.status === "loading") return;
    // Dropped for good: not sent after a later log in either.
    if (state.status === "signed_out") waiting = [];
    if (state.status === "signed_out" || !front.isActive()) return;
    const ready = waiting;
    waiting = [];
    for (const { press, sendUntil } of ready) {
      const maySend = press.userId === state.session.userId && now() <= sendUntil;
      const { businessId, jobId, answer } = press;
      open({ businessId, jobId, answer: maySend ? answer : null, sendUntil });
    }
  }

  function onResponse(response: PushResponse) {
    const press = readPress(response);
    if (press === null) return;
    // Android leaves the push up, and a kept response would come back. The answer goes either way.
    Promise.all([device.dismiss(response.id), device.clearResponse()]).catch((error: unknown) =>
      warn("offer push not cleared", error),
    );
    if (taken.has(press.notificationId)) return;
    taken.add(press.notificationId);
    waiting.push({ press, sendUntil: now() + MAX_AGE_MS });
    openReady();
  }

  return {
    /** Reads presses for the whole app run, signed in or not. Answers how to stop. */
    start(): () => void {
      const stops = [
        session.subscribe(openReady),
        front.subscribe(openReady),
        device.onResponse(onResponse),
      ];
      return () => {
        for (const stop of stops) stop();
      };
    },
  };
}
