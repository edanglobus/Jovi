// One business's board, asked again every few seconds while Today shows and the app is in front.
import { getBoard, listUnavailableTechs } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { useAppActive } from "../../shell";
import { boardState, refreshEvery, unavailableIdsOf, unavailableRefreshEvery } from "../board";

const codeOf = (error: unknown) => (error instanceof ApiFailure ? error.code : null);

export const boardKey = (businessId: string) => ["board", businessId];

export function useBoard(businessId: string) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const board = useQuery({
    queryKey: boardKey(businessId),
    queryFn: async () => valueOrThrow(await api.call(getBoard, { query: { businessId } })),
    refetchInterval: (query) =>
      refreshEvery({ appActive, focused, errorCode: codeOf(query.state.error) }),
    // Back in front or back on Today: read at once, don't wait for the next tick.
    staleTime: 0,
    // Tech names leave memory once the board is off screen.
    gcTime: 0,
  });
  const errorCode = codeOf(board.error);
  // Who is unavailable (B149): on the board's schedule; a failure only drops the marks.
  const unavailable = useQuery({
    queryKey: ["board.unavailable", businessId],
    queryFn: async () =>
      valueOrThrow(await api.call(listUnavailableTechs, { query: { businessId } })),
    refetchInterval: () =>
      unavailableRefreshEvery({ appActive, focused, boardErrorCode: errorCode }),
    staleTime: 0,
    gcTime: 0,
  });
  const state = boardState({
    isPending: board.isPending,
    hasData: board.data !== undefined,
    errorCode,
  });
  return { board, state, unavailableIds: unavailableIdsOf(unavailable.data) };
}
