// The Team page's read (B480). Rules in ../team.ts. The read is on while the app is in front, also
// under the invite sheet, so the list is new by the time the sheet closes.
import { businessClock, codeOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { api, useSignedIn } from "../../auth";
import { businessTimeZoneQuery, useAppActive, useBusinessTimeZone } from "../../shell";
import { canManageTeam, type Read, teamReadOptions, teamView } from "../team";
import { useTimeOff } from "./use-time-off";

const MINUTE_MS = 60_000;

/** Back to Business settings; a link that opened the page has nothing to go back to. */
export const backToBusiness = (businessId: string) =>
  router.canGoBack() ? router.back() : router.replace(`/business/${businessId}`);

/** Moves once a minute, so a link runs out while the page is open. */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** `isNeeded` false: a page that doesn't show the team now asks nothing. */
export function useTeamRead(businessId: string, isNeeded = true) {
  const canOpen = canManageTeam(businessId, useSignedIn()?.businesses ?? {}) && isNeeded;
  const isFront = useAppActive();
  const query = useQuery(teamReadOptions({ call: api.call, businessId, canOpen, isFront }));
  const read: Read = {
    data: query.data,
    errorCode: query.error ? (codeOf(query.error) ?? "internal_error") : null,
    isPending: query.isPending,
  };
  const { refetch } = query;
  // `refetch` asks also when the query is off.
  const readAgain = useCallback(
    () => (canOpen ? refetch() : Promise.resolve()),
    [canOpen, refetch],
  );
  return { canOpen, read, readAgain, isReading: query.isFetching };
}

/** The business's days off from today on; `today` is null until its time zone is read. */
export function useDaysOffNow(businessId: string, now: Date) {
  const zone = useBusinessTimeZone(businessId);
  const today = zone === undefined ? null : businessClock(now, zone).day;
  const read = useTimeOff(businessId, today);
  // Without the zone no day can be asked for.
  const zoneRead = useQuery(businessTimeZoneQuery(businessId));
  if (zone !== undefined || !zoneRead.isError) return { ...read, today };
  return { ...read, today, isFailed: read.canRead, readAgain: () => void zoneRead.refetch() };
}

export function useTeam(businessId: string) {
  const { canOpen, read, readAgain, isReading } = useTeamRead(businessId);
  const now = useMinute();
  const daysOff = useDaysOffNow(businessId, now);
  const [isPulled, setIsPulled] = useState(false);
  useFocusEffect(
    useCallback(() => {
      void readAgain();
    }, [readAgain]),
  );
  const pull = () => {
    setIsPulled(true);
    void readAgain().finally(() => setIsPulled(false));
  };
  return {
    view: teamView({ read, now, canOpen, businessId, daysOff }),
    isReading,
    isPulled,
    pull,
    readAgain: () => void readAgain(),
  };
}
