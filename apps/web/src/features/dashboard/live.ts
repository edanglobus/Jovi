// The live dashboard's rules (B122): how often to poll, when a job change asks the board again,
// and when the watch going live asks once. Pure: the hook keeps the clock and the timers.
import { isGoneCode } from "@jovi/shared";
import type { LiveStatus } from "../auth";
import { refreshEvery } from "./dashboard";

/** While live, a slow check still catches changes that send no event (deletes, offers, gaps). */
export const DASHBOARD_LIVE_CHECK_MS = 60_000;
/** Events within this time after an ask give one more ask at its end, not one each. */
export const DASHBOARD_EVENT_GAP_MS = 1000;

interface Shown {
  visible: boolean;
  errorCode: string | null;
}

/** 4 s while the watch is not live, 60 s while live, never while hidden or access is gone. */
export function pollEvery(view: Shown & { status: LiveStatus }): number | false {
  const every = refreshEvery(view);
  return every !== false && view.status === "live" ? DASHBOARD_LIVE_CHECK_MS : every;
}

export type JobChangeAsk =
  | { ask: "now" }
  | { ask: "at"; at: number }
  | { ask: "no" }
  | { ask: "when_visible" };

/** What a job change does, given the last event ask and any ask already waiting. */
export function onJobChange(
  view: Shown & { now: number; lastAskAt: number | null; pendingAt: number | null },
): JobChangeAsk {
  if (isGoneCode(view.errorCode)) return { ask: "no" };
  if (!view.visible) return { ask: "when_visible" };
  if (view.pendingAt !== null) return { ask: "no" };
  if (view.lastAskAt === null || view.now - view.lastAskAt >= DASHBOARD_EVENT_GAP_MS) {
    return { ask: "now" };
  }
  return { ask: "at", at: view.lastAskAt + DASHBOARD_EVENT_GAP_MS };
}

/** Coming back live asks once, to catch what the gap missed. */
export const onLiveStatus = (before: LiveStatus, after: LiveStatus): boolean =>
  before !== "live" && after === "live";
