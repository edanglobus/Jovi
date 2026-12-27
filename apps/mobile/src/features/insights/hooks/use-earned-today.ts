// What a tech earned today, for Today (B864). The same reads as this week on Money.
import { useQueries } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { api, useSignedIn } from "../../auth";
import { useAppActive } from "../../shell";
import { type EarnedToday, earnedToday, earnedTodayOptions } from "../earned-today";
import { employersOf } from "../my-month";
import { useReadAgain } from "./use-read-again";

/** `on` false: nothing is asked. Undefined while it loads; null: nothing to say. */
export function useEarnedToday(on: boolean, now: Date): EarnedToday | null | undefined {
  const signedIn = useSignedIn();
  const userId = signedIn?.userId ?? "";
  const isFront = useAppActive();
  const isFocused = useIsFocused();
  const employers = on ? employersOf(signedIn?.businesses ?? {}, undefined) : [];
  const weeks = useQueries({
    queries: employers.map(({ id }) =>
      earnedTodayOptions({ call: api.call, userId, businessId: id, isFront, isFocused }),
    ),
  });
  // Off: a key nobody has, so no other page's pay is read again.
  useReadAgain(on ? userId : "");
  if (weeks.some(({ isPending }) => isPending)) return undefined;
  return earnedToday(
    weeks.map(({ data, isError }) => ({ data, isFailed: isError })),
    now,
  );
}
