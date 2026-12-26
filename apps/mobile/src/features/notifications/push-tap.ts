// A normal tap on a push opens what its row in the notification center opens, and which pushes
// show while the app is in front (B389). A tap waits until the person is known, the app is in
// front and Today shows. Never as another person.
// Spec: agent-os/specs/2026-12-24-0430-push-opens-job
import {
  type BusinessActions,
  businessesFromToken,
  type ClientNotification,
  notificationAudience,
  type SessionState,
  type SessionStore,
} from "@jovi/shared";
import { openTarget, type TapTarget } from "./inbox";
import { type PushData, pushUserId, readPushData } from "./push-data";
import { PUSH_TAP, type PushDevice, type PushResponse } from "./push-device";
import { warn } from "./push-sign-up";

export type PushTarget = NonNullable<TapTarget> | "/notifications";

/** The screen on top: its path and its `businessId` param. */
export interface ShownScreen {
  pathname: string;
  businessId: string | string[] | undefined;
}

export interface PushTapDeps {
  device: Pick<PushDevice, "onResponse" | "clearResponse" | "showInFront">;
  session: Pick<SessionStore, "state" | "subscribe">;
  /** Whether the app is in front. */
  front: { isActive: () => boolean; subscribe: (listener: () => void) => () => void };
  open: (target: PushTarget, shown: ShownScreen) => void;
  /** Rejects when the save fails. */
  markRead: (notificationId: string) => Promise<void>;
}

const knownCategory = (category: string): ClientNotification["category"] =>
  Object.hasOwn(notificationAudience, category)
    ? (category as keyof typeof notificationAudience)
    : "unknown";

/** Nothing to open: the notification center, where the push has its row. */
function pushTarget({ category, jobId, businessId }: PushData, actions: BusinessActions) {
  const notice = { category: knownCategory(category), jobId, businessId };
  return openTarget(notice, actions) ?? "/notifications";
}

/** A missed offer is worse than a plain banner: hidden only when it is surely not for this person. */
export function mayShowInFront(data: unknown, session: SessionState): boolean {
  if (session.status === "loading") return true;
  if (session.status === "signed_out") return false;
  const userId = pushUserId(data);
  return userId === null || userId === session.session.userId;
}

/** Opens the target above what shows, never as a second copy of it. */
export function openPushTarget(
  target: PushTarget,
  shown: ShownScreen,
  router: Record<"push" | "replace", (href: PushTarget) => void>,
): void {
  if (typeof target === "string") {
    if (shown.pathname !== target) router.push(target);
    return;
  }
  const { jobId, businessId } = target.params;
  const onTop =
    shown.pathname === target.pathname.replace("[jobId]", jobId) && shown.businessId === businessId;
  router[onTop ? "replace" : "push"](target);
}

export function createPushTaps({ device, session, front, open, markRead }: PushTapDeps) {
  /** Notices tapped in this app run: the listener and the kept response may both bring one. */
  const taken = new Set<string>();
  /** Only the newest tap waits. */
  let waiting: PushData | null = null;
  let shown: ShownScreen | null = null;

  function openReady() {
    const state = session.state();
    if (waiting === null || state.status === "loading") return;
    // Dropped for good: not opened after a later log in either.
    if (state.status === "signed_out" || state.session.userId !== waiting.userId) {
      waiting = null;
      return;
    }
    if (shown === null || !front.isActive()) return;
    const tap = waiting;
    waiting = null;
    const target = pushTarget(tap, businessesFromToken(state.session.accessToken));
    open(target, shown);
    // There the person sees the unread row and taps it.
    if (target === "/notifications") return;
    markRead(tap.notificationId).catch((error: unknown) => warn("push not marked read", error));
  }

  function onResponse({ action, data }: PushResponse) {
    if (action !== PUSH_TAP) return;
    device.clearResponse().catch((error: unknown) => warn("push tap not cleared", error));
    const tap = readPushData(data);
    if (tap === null || taken.has(tap.notificationId)) return;
    taken.add(tap.notificationId);
    waiting = tap;
    openReady();
  }

  return {
    /** The screen on top now. Null: the screens a tap opens do not exist yet. */
    shows(screen: ShownScreen | null): void {
      shown = screen;
      openReady();
    },
    /** Reads taps for the whole app run, signed in or not. Answers how to stop. */
    start(): () => void {
      device.showInFront((data) => mayShowInFront(data, session.state()));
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
