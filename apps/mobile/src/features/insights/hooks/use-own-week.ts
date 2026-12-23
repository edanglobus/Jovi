// My week's read (B462). Rules in ../my-week.ts.
import { codeOf } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../auth";
import { useAppActive } from "../../shell";
import { dayOrNull, myWeekPage, ownWeekOptions } from "../my-week";
import { useReadAgain } from "./use-read-again";

export function useOwnWeek(options: {
  userId: string;
  businessId: string;
  /** From the address. */
  day: string | null;
  canOpen: boolean;
}) {
  const { userId, businessId, canOpen } = options;
  const [day, setDay] = useState(() => dayOrNull(options.day));
  const isFront = useAppActive();
  const { data, error, isPending, isFetching } = useQuery(
    ownWeekOptions({ call: api.call, userId, businessId, day, canOpen, isFront }),
  );
  const readAgain = useReadAgain(userId);
  const errorCode = error ? (codeOf(error) ?? "internal_error") : null;
  return {
    page: myWeekPage({
      read: canOpen
        ? { data, errorCode, isPending }
        : { data: { refused: "not_found" }, errorCode: null, isPending: false },
      day,
    }),
    step: setDay,
    isReading: isFetching,
    readAgain,
  };
}
