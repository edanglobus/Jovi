// Where each tech is now, from the board of Today (B915), and their day, from the calendar (B958). An extra to
// the list: with no answer it says nothing.
import {
  type DayPiece,
  dayPercent,
  dayPieces,
  nowLine,
  ownerDay,
  type TechNow,
} from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { techsNow } from "../../jobs";
import { useOnline, useVisible } from "../../ui";
import { readBoard, readDay, techsNowKey } from "../api";

const READ_AGAIN_MS = 60_000;

export interface TeamToday {
  techs: ReadonlyMap<string, TechNow>;
  /** Every job of the day; null: not read. */
  pieces: DayPiece[] | null;
  /** The time now, as a percent of the 24 hours. */
  nowAt: number | null;
}

/** null: not theirs to see (`businessId` null), not read yet, or it could not be. */
export function useTechsNow(businessId: string | null, now: Date): TeamToday | null {
  const isVisible = useVisible();
  const isOnline = useOnline();
  const reading = {
    refetchInterval: isVisible ? READ_AGAIN_MS : (false as const),
    staleTime: 0,
    // Names leave memory with the page.
    gcTime: 0,
  };
  const { data, isError } = useQuery({
    ...reading,
    queryKey: techsNowKey(businessId),
    queryFn: () => readBoard(businessId as string),
    enabled: businessId !== null,
  });
  const day = businessId === null ? undefined : data?.day;
  const calendar = useQuery({
    ...reading,
    queryKey: [...techsNowKey(businessId), day],
    queryFn: () => readDay(businessId as string, day as string),
    enabled: day !== undefined,
  });
  // An old answer would say a tech is where they no longer are.
  const board = isError || !isOnline || businessId === null ? undefined : data;
  const jobs = calendar.isError ? undefined : calendar.data;
  return useMemo(() => {
    if (!board) return null;
    const late = ownerDay(board, { now, me: "" }).steps.flatMap(({ jobs: of }) =>
      of.filter((one) => one.late).map(({ job }) => job.id),
    );
    const minute = nowLine(now, board.day, board.timeZone);
    return {
      techs: techsNow(board, now),
      pieces: jobs ? dayPieces(board, jobs, new Set(late)) : null,
      nowAt: minute === null ? null : dayPercent(minute),
    };
  }, [board, jobs, now]);
}
