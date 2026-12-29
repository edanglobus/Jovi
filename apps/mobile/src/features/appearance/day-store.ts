import { createDayStore, type DayOnToday } from "@jovi/shared";
import { useEffect } from "react";

export const dayStore = createDayStore();

/** Today tells the picture behind the tabs about its day. */
export function useDayOnPage({ jobs, hasMascot }: DayOnToday) {
  const toDo = jobs?.toDo ?? null;
  const closed = jobs?.closed ?? null;
  useEffect(() => {
    dayStore.tell({ jobs: toDo === null || closed === null ? null : { toDo, closed }, hasMascot });
    return dayStore.leave;
  }, [toDo, closed, hasMascot]);
}
