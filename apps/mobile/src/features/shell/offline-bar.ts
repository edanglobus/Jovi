// The offline bar under every tab title (F15, design today-today-empty-and-offline): offline,
// and how many moves or closes wait. Spec: agent-os/specs/2026-12-15-0715-offline-moves
import { t } from "../../i18n";

export interface OfflineBar {
  title: string | null;
  body: string | null;
  count: string | null;
}

/** Offline: title, body and the count; online: only the count; nothing to say: null. */
export function offlineBar({
  offline,
  waiting,
}: {
  offline: boolean;
  waiting: number;
}): OfflineBar | null {
  if (!offline && waiting === 0) return null;
  const countKey = offline ? "offline.waiting" : "offline.waitingToSend";
  return {
    title: offline ? t("offline.title") : null,
    body: offline ? t("offline.body") : null,
    count: waiting > 0 ? t(countKey, { count: waiting }) : null,
  };
}
