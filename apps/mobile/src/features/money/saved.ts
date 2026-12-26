// When what Money read last is old, on every screen that can settle (B670, B711): it stays, with its
// time, and nothing is sent from it, as it may have changed since.
// Spec: agent-os/specs/2026-12-26-0830-settle-up-fresh-list
import { businessClock, DEFAULT_LOCALE, formatDate, formatTime } from "@jovi/shared";
import { t } from "../../i18n";

type SavedLook = {
  /** The business time zone; undefined until it is read. */
  timeZone: string | undefined;
  now: Date;
};

/** Today's time alone, or the day with it. */
function savedAt(at: number, { timeZone, now }: SavedLook): string {
  // Before the business zone is read, the phone's own is close enough for "how old is this".
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const format = { locale: DEFAULT_LOCALE, timeZone: zone };
  const time = formatTime(new Date(at), format);
  const isToday = businessClock(new Date(at), zone).day === businessClock(now, zone).day;
  if (isToday) return time;
  const first = formatDate(new Date(at), { ...format, show: "monthDay" });
  return t("money.toSettle.pair", { first, second: time });
}

export type SavedView = {
  /** "No connection. Saved 2:10 PM"; null when fresh. */
  saved: string | null;
  canSend: boolean;
};

/** For a read that has data. Old: the phone is offline, or the last read failed for any reason. */
export function savedView(
  read: { errorCode: string | null; dataUpdatedAt: number },
  offline: boolean,
  look: SavedLook,
): SavedView {
  const isOffline = offline || read.errorCode === "service_unavailable";
  if (!isOffline && read.errorCode === null) return { saved: null, canSend: true };
  const time = savedAt(read.dataUpdatedAt, look);
  return {
    saved: t(isOffline ? "money.toSettle.savedOffline" : "money.toSettle.savedFailed", { time }),
    canSend: false,
  };
}
