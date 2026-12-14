// One business's board, asked again every few seconds while Today shows and the app is in front.
import { getBoard } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { boardState, refreshEvery } from "../board";
import { useAppActive } from "./use-app-active";

export const boardKey = (businessId: string) => ["board", businessId];

export function useBoard(businessId: string) {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const board = useQuery({
    queryKey: boardKey(businessId),
    queryFn: async () => valueOrThrow(await api.call(getBoard, { query: { businessId } })),
    refetchInterval: refreshEvery({ appActive, focused }),
    // Back in front or back on Today: read at once, don't wait for the next tick.
    staleTime: 0,
  });
  const errorCode = board.error instanceof ApiFailure ? board.error.code : null;
  const state = boardState({
    isPending: board.isPending,
    hasData: board.data !== undefined,
    errorCode,
  });
  return { board, state };
}
