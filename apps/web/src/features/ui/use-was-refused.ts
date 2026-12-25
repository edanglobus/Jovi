import { codeOf, isGoneCode } from "@jovi/shared";
import { useState } from "react";

type Read<Data = unknown> = { data: Data | undefined; error: unknown; isPlaceholderData: boolean };

/** A list that waits for the business day is refused with it: the day's refusal turns the list's own read off. */
export const withDay = <Data>(query: Read<Data>, day: { error: unknown }): Read<Data> => ({
  data: query.data,
  error: isGoneCode(codeOf(day.error)) ? day.error : query.error,
  isPlaceholderData: query.isPlaceholderData,
});

/**
 * True from a refused read until the next good one, also while it is asked again. For what the query
 * client can't drop (B566): React state and `placeholderData`. Another `of` (business, job) starts clean.
 */
export function useWasRefused(query: Read, of: string | null): boolean {
  const [last, setLast] = useState({ of, was: false });
  const isRefused = isGoneCode(codeOf(query.error));
  const isGood = !isRefused && query.data !== undefined && !query.isPlaceholderData;
  const was = isRefused || (!isGood && last.of === of && last.was);
  if (last.of !== of || last.was !== was) setLast({ of, was });
  return was;
}

/** The query's data, but not what stands in for the next answer (`placeholderData`) once it was refused. */
export const useUnlessRefused = <Data>(query: Read<Data>, of: string | null): Data | undefined =>
  useWasRefused(query, of) ? undefined : query.data;
