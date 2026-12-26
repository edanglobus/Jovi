// My month's reads (B462): a month per employer, what is not settled there and when it will be. Rules in
// ../my-month.ts and ../compare.ts.
import {
  type BusinessActions,
  codeOf,
  isRefused,
  listHistoryMonths,
  orRefused,
  unlessRefused,
} from "@jovi/shared";
import { type UseQueryResult, useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { api, valueOrThrow } from "../../auth";
import { listStaleTime, useAppActive, useBusinessNames } from "../../shell";
import { monthToAsk } from "../compare";
import {
  employersOf,
  type MonthRead,
  myMonthPage,
  ownBalanceOptions,
  ownMonthOptions,
} from "../my-month";
import { SETTLE_UP_DAYS } from "../own-pay";
import { useReadAgain } from "./use-read-again";

const errorOf = (error: Error | null) => (error ? (codeOf(error) ?? "internal_error") : null);
const readOf = ({ data, error, isPending }: UseQueryResult<MonthRead["data"]>): MonthRead => ({
  data,
  errorCode: errorOf(error),
  isPending,
});

export function useOwnMonth(userId: string, businesses: BusinessActions) {
  const [picked, setPicked] = useState<string | null>(null);
  const [asked, setAsked] = useState<{ month: string | null; current: string | null }>({
    month: null,
    current: null,
  });
  const employers = employersOf(businesses, useBusinessNames(userId));
  const isFront = useAppActive();
  const ask = (businessId: string) => ({
    call: api.call,
    userId,
    businessId,
    // `employers` has only businesses the person may ask.
    canOpen: true,
    isFront,
  });

  const months = useQueries({
    queries: employers.map(({ id }) => ownMonthOptions({ ...ask(id), month: asked.month })),
  });
  // Employers in different months for a few hours: Compare asks them all for the earlier one.
  const isOne = employers.some(({ id }) => id === picked);
  const answers = months.flatMap(({ data }) => (data && !isRefused(data) ? [data] : []));
  const compared = isOne ? asked.month : monthToAsk({ picked: asked.month, answers });
  const isSame = compared === asked.month;
  const earlier = useQueries({
    queries: isSame
      ? []
      : employers.map(({ id }) => ownMonthOptions({ ...ask(id), month: compared })),
  });
  const balances = useQueries({ queries: employers.map(({ id }) => ownBalanceOptions(ask(id))) });
  // Same key and answer as History's months, so one read serves both.
  const settleUps = useQueries({
    queries: employers.map(({ id }) => ({
      queryKey: ["historyMonths", id],
      queryFn: () =>
        orRefused(async () =>
          valueOrThrow(await api.call(listHistoryMonths, { query: { businessId: id } })),
        ),
      staleTime: listStaleTime,
      enabled: isFront,
    })),
  });
  const readAgain = useReadAgain(userId, SETTLE_UP_DAYS);

  const shown = isSame ? months : earlier;
  const byId = <T>(valueAt: (index: number) => T) =>
    Object.fromEntries(employers.map(({ id }, index) => [id, valueAt(index)]));
  const page = myMonthPage({
    employers,
    picked,
    month: compared,
    current: asked.current,
    reads: byId((index) => {
      const read = shown[index];
      return read && readOf(read);
    }),
    balances: byId((index) => balances[index]?.data?.cents ?? null),
    balanceErrors: byId((index) => errorOf(balances[index]?.error ?? null)),
    settleUpOn: byId((index) => unlessRefused(settleUps[index]?.data)?.settleUp.nextOn ?? null),
  });
  return {
    page,
    pick: setPicked,
    /** The running month is asked without its name, so its answer is still there. */
    step: (month: string) =>
      setAsked({ month: month === page.running ? null : month, current: page.running }),
    isReading: shown.some(({ isFetching }) => isFetching),
    readAgain,
  };
}
