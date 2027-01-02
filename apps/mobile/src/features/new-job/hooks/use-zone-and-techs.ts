// The business time zone for When and the techs for Who gets it, from one read of the board. No route
// answers the zone to job.create callers yet (only the owner creates jobs in V0, and holds
// job.view_all; issue #168). Freshness: ../zone-read.ts
import { getBoard, techsOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { api, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";
import { newJobZoneOptions, newJobZoneRereads, zoneAndTechs } from "../zone-read";

export function useZoneAndTechs(input: {
  businessId: string;
  userId: string;
  /** `job.view_all`: only then there is a list of techs. */
  canList: boolean;
}) {
  const { businessId, userId, canList } = input;
  const active = useAppActive();
  const options = newJobZoneOptions(businessId);
  const board = useQuery({
    ...options,
    refetchInterval: active ? options.refetchInterval : false,
    queryFn: async () =>
      zoneAndTechs(valueOrThrow(await api.call(getBoard, { query: { businessId } }))),
  });
  const wasActive = useRef(active);
  const { refetch } = board;
  useEffect(() => {
    if (newJobZoneRereads({ wasActive: wasActive.current, active })) void refetch();
    wasActive.current = active;
  }, [active, refetch]);
  // A failed read may be old news: then the API picks who gets the offer, as with no board.
  const listed = canList && !board.isError ? board.data?.techs : undefined;
  return {
    timeZone: board.data?.timeZone,
    failed: board.isError,
    techs: useMemo(() => (listed ? techsOf(listed, userId) : null), [listed, userId]),
    /** The person's own, for their letters; null: they are no tech of the board. */
    ownName: listed?.find(({ id }) => id === userId)?.name ?? null,
    /** The first read is on its way. */
    techsLoading: canList && board.isPending,
    readAgain: () => void refetch(),
  };
}

export type ZoneAndTechs = ReturnType<typeof useZoneAndTechs>;
