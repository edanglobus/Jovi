import { router } from "expo-router";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { canOpenCalendar } from "../../calendar";
import { useMoneyWaiting } from "../../money";
import { hasScheduleRow } from "../../my-schedule";

const open = () => router.push("/more");

/** More on the bar; null in the look before, which has Money and Me there. */
export function useMoreTab() {
  const isNewLook = useIsNewLook();
  const businesses = useSignedIn()?.businesses ?? {};
  const { isWaiting } = useMoneyWaiting(isNewLook);
  if (!isNewLook) return null;
  return {
    hasCalendar: canOpenCalendar(businesses),
    hasSchedule: hasScheduleRow(businesses),
    isMoneyWaiting: isWaiting,
    onOpen: open,
  };
}
