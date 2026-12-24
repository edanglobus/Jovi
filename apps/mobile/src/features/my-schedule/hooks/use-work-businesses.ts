// The businesses of the person's schedule with their names and time zones (B436), from the read Today
// holds already, or its saved copy with no network. The board has them too, but a tech can't read it.
import { isRefused } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useMemo } from "react";
import { isOffline, useSignedIn } from "../../auth";
import { useAppActive } from "../../shell";
import { type ScheduleState, scheduleState } from "../schedule";
import { scheduleOptions } from "../schedule-read";
import { readMySchedule } from "./phone-reads";

export interface WorkBusiness {
  id: string;
  name: string;
  timeZone: string;
}

/** `asks` false: nothing is read. */
export function useWorkBusinesses(asks = true): {
  businesses: WorkBusiness[] | undefined;
  state: ScheduleState;
  refetch: () => void;
} {
  const view = { focused: useIsFocused(), appActive: useAppActive() };
  const userId = useSignedIn()?.userId;
  const read = useQuery({
    ...scheduleOptions(readMySchedule, asks ? userId : undefined, view),
    // Names rarely change: read when the screen opens or comes back, not every 15 s.
    refetchInterval: false,
  });
  const answer = isRefused(read.data) ? undefined : read.data;
  const list = answer?.value.businesses;
  const businesses = useMemo(
    () => list?.map(({ id, name, timeZone }) => ({ id, name, timeZone })),
    [list],
  );
  const state = scheduleState({
    isPending: read.isPending,
    hasData: businesses !== undefined,
    offline: answer?.saved === true || isOffline(read.error),
  });
  return { businesses, state, refetch: () => void read.refetch() };
}
