// The boards of Today, each asked again every few seconds while Today shows and the app is in front.
import { type Board, codeOf, isRefused } from "@jovi/shared";
import { useQueries } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { api, useSignedIn } from "../../auth";
import { useAppActive } from "../../shell";
import { type BoardState, boardState } from "../board";
import { boardOptions } from "../board-read";

export interface BoardRead {
  businessId: string;
  board: Board | undefined;
  state: BoardState;
  /** Minutes count from the last read, so they move with each refresh. */
  readAt: Date;
  refetch: () => void;
}

export function useBoards(businessIds: readonly string[]): BoardRead[] {
  const businesses = useSignedIn()?.businesses ?? {};
  const view = { focused: useIsFocused(), appActive: useAppActive(), businesses };
  const reads = useQueries({ queries: businessIds.map((id) => boardOptions(api, id, view)) });
  return reads.map(({ data, error, isPending, dataUpdatedAt, refetch }, index) => {
    const board = isRefused(data) ? undefined : data;
    return {
      businessId: businessIds[index] ?? "",
      board,
      state: boardState({
        isPending,
        hasData: board !== undefined,
        errorCode: isRefused(data) ? data.refused : codeOf(error),
      }),
      readAt: new Date(dataUpdatedAt),
      refetch: () => void refetch(),
    };
  });
}
