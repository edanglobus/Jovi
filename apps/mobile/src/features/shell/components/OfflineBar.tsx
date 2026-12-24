// The offline bar under every tab title (F15): "You're offline" and how many updates wait. Words in
// ../offline-bar.ts.
import { useOffline } from "../../auth";
import { useWaitingCount } from "../hooks/use-waiting";
import { offlineBar } from "../offline-bar";
import { AlertRow } from "./AlertRow";

export function OfflineBar() {
  const bar = offlineBar({ offline: useOffline(), waiting: useWaitingCount() });
  if (!bar) return null;
  const { title, body, count } = bar;
  if (title === null) return <AlertRow icon="clock" title={count ?? ""} />;
  return <AlertRow icon="wifi-off" title={title} line={[body, count].filter(Boolean).join("\n")} />;
}
