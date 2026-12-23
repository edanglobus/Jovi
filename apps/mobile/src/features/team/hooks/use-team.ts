// The Team page's read (B480). Rules in ../team.ts. The read is on while the app is in front, also
// under the invite sheet, so the list is new by the time the sheet closes.
import { codeOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { api, useSignedIn } from "../../auth";
import { useAppActive } from "../../shell";
import { canManageTeam, type Read, teamReadOptions, teamView } from "../team";

const MINUTE_MS = 60_000;

/** Moves once a minute, so a link runs out while the page is open. */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function useTeamRead(businessId: string) {
  const canOpen = canManageTeam(businessId, useSignedIn()?.businesses ?? {});
  const isFront = useAppActive();
  const query = useQuery(teamReadOptions({ call: api.call, businessId, canOpen, isFront }));
  const read: Read = {
    data: query.data,
    errorCode: query.error ? (codeOf(query.error) ?? "internal_error") : null,
    isPending: query.isPending,
  };
  const { refetch } = query;
  // `refetch` asks also when the query is off.
  const readAgain = useCallback(async () => {
    if (canOpen) await refetch();
  }, [canOpen, refetch]);
  return { canOpen, read, readAgain, isReading: query.isFetching };
}

export function useTeam(businessId: string) {
  const { canOpen, read, readAgain, isReading } = useTeamRead(businessId);
  const now = useMinute();
  const [isPulled, setIsPulled] = useState(false);
  useFocusEffect(
    useCallback(() => {
      void readAgain();
    }, [readAgain]),
  );
  const pull = async () => {
    setIsPulled(true);
    await readAgain();
    setIsPulled(false);
  };
  return {
    view: teamView({ read, now, canOpen, businessId }),
    isReading,
    isPulled,
    pull: () => void pull(),
    readAgain: () => void readAgain(),
  };
}
