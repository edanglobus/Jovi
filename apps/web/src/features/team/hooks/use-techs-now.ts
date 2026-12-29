// Where each tech is now, from the board of Today (B915). An extra to the list: with no answer it says nothing.
import type { TechNow } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { techsNow } from "../../jobs";
import { useOnline, useVisible } from "../../ui";
import { readBoard, techsNowKey } from "../api";

const READ_AGAIN_MS = 60_000;

/** null: not theirs to see (`businessId` null), not read yet, or it could not be. */
export function useTechsNow(
  businessId: string | null,
  now: Date,
): ReadonlyMap<string, TechNow> | null {
  const isVisible = useVisible();
  const isOnline = useOnline();
  const { data, isError } = useQuery({
    queryKey: techsNowKey(businessId),
    queryFn: () => readBoard(businessId as string),
    enabled: businessId !== null,
    refetchInterval: isVisible ? READ_AGAIN_MS : false,
    staleTime: 0,
    // Names leave memory with the page.
    gcTime: 0,
  });
  // An old answer would say a tech is where they no longer are.
  const board = isError || !isOnline || businessId === null ? undefined : data;
  return useMemo(() => (board ? techsNow(board, now) : null), [board, now]);
}
