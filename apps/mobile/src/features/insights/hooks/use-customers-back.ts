// The reads of customers who come back (B465): the row on Insights and both pages. Rules in ../customers-back.ts.
import { isRefused, type ReturningCustomers } from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "../../auth";
import { useAppActive } from "../../shell";
import {
  callAgainOptions,
  callAgainPage,
  customersPage,
  dropBestCustomers,
  dropCustomers,
  returningOptions,
} from "../customers-back";
import { type InsightsAccess, readOf } from "../insights";
import { sameMonth } from "../own-pay";
import { useReadAgain } from "./use-read-again";

interface Who {
  userId: string;
  /** Null: the person may not see it, so nothing is asked. */
  access: InsightsAccess | null;
}

/** The numbers of a month; null: the running one. `isPageRefused`: the page they are on is refused. */
export function useReturning(
  options: Who & { month: string | null; isOn: boolean; isPageRefused?: boolean },
) {
  const { userId, access, month, isOn, isPageRefused = false } = options;
  const businessId = access?.businessId ?? "";
  const client = useQueryClient();
  const isFront = useAppActive();
  const ask = { call: api.call, userId, businessId, canOpen: isOn, isFront };
  const query = useQuery({
    ...returningOptions({ ...ask, month }),
    initialData: () =>
      sameMonth<ReturningCustomers>(
        client,
        returningOptions({ ...ask, month: null }).queryKey,
        month,
      ),
  });
  const isDropped = isPageRefused || isRefused(query.data);
  useEffect(() => {
    if (isDropped) void dropCustomers(client, userId, businessId);
  }, [client, userId, businessId, isDropped]);
  return query;
}

function useCallAgain({ userId, access, isOn }: Who & { isOn: boolean }) {
  const isFront = useAppActive();
  const businessId = access?.businessId ?? "";
  const client = useQueryClient();
  const query = useQuery(
    callAgainOptions({ call: api.call, userId, businessId, canOpen: isOn, isFront }),
  );
  const isListRefused = isRefused(query.data);
  useEffect(() => {
    if (isListRefused) void dropBestCustomers(client, userId, businessId);
  }, [client, userId, businessId, isListRefused]);
  return query;
}

export function useCustomersPage({ userId, access, month }: Who & { month: string | null }) {
  const canSeeCustomers = access?.canSeeCustomers ?? false;
  const numbers = useReturning({ userId, access, month, isOn: access !== null });
  const list = useCallAgain({ userId, access, isOn: canSeeCustomers && !isRefused(numbers.data) });
  const readAgain = useReadAgain(userId);
  const page = customersPage({
    numbers: readOf(numbers),
    list: readOf(list),
    canOpen: access !== null,
    canSeeCustomers,
    now: new Date(),
  });
  return { page, isReading: numbers.isFetching, isReadingList: list.isFetching, readAgain };
}

export function useCallAgainPage({ userId, access }: Who) {
  const canOpen = access?.canSeeCustomers ?? false;
  const list = useCallAgain({ userId, access, isOn: canOpen });
  const readAgain = useReadAgain(userId);
  const page = callAgainPage({ read: readOf(list), canOpen, now: new Date() });
  return { page, isReading: list.isFetching, readAgain };
}
