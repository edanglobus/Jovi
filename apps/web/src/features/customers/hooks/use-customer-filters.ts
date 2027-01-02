// The filters and the sort of Customers, what there is to pick from, and the mixes the person keeps (B1002).
// Spec: agent-os/specs/2027-01-02-0010-customer-filters
import {
  businessClock,
  type CustomerMix,
  DEFAULT_CUSTOMER_ORDER,
  type FilterWords,
  HELD_READ_MS,
  isCustomerFiltered,
  noCustomerFilters,
  type SavedCustomerFilter,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { useNow } from "../../ui";
import { keepFilters, readFilterChoices, readKeptFilters } from "../api";

const PLAIN: CustomerMix = { filters: noCustomerFilters, order: DEFAULT_CUSTOMER_ORDER };

export interface FiltersView {
  mix: CustomerMix;
  /** Any part is picked; a sort alone hides nobody. */
  isOn: boolean;
  words: FilterWords;
  /** Asks again for what there is to pick from; null while nothing went wrong. */
  onRetryChoices: (() => void) | null;
  kept: readonly SavedCustomerFilter[];
  onMix: (next: CustomerMix) => void;
  /** Null once it is kept, else what went wrong. */
  onKeep: (name: string) => Promise<string | null>;
}

/** The sort stays: it hides nobody. */
export const clearFilters = ({ mix, onMix }: FiltersView) =>
  onMix({ ...mix, filters: noCustomerFilters });

export function useCustomerFilters(ask: {
  businessId: string | null;
  timeZone: string | null;
  me: string | null;
  isNewLook: boolean;
  onChange: () => void;
}): FiltersView & { reset: () => void } {
  const { businessId, timeZone } = ask;
  const client = useQueryClient();
  const now = useNow();
  const [mix, setMix] = useState(PLAIN);
  const enabled = ask.isNewLook && businessId !== null;
  const choices = useQuery({
    queryKey: ["customers", "choices", businessId],
    queryFn: () => readFilterChoices(businessId as string),
    enabled,
    staleTime: HELD_READ_MS,
  });
  const keptKey = ["customers", "kept", businessId];
  const kept = useQuery({
    queryKey: keptKey,
    queryFn: () => readKeptFilters(businessId as string),
    enabled,
    staleTime: HELD_READ_MS,
  });
  return {
    mix,
    isOn: isCustomerFiltered(mix.filters),
    words: {
      t,
      today: businessClock(now, timeZone ?? "UTC").day,
      choices: choices.data,
      me: ask.me,
    },
    onRetryChoices:
      choices.isError && choices.data === undefined ? () => void choices.refetch() : null,
    kept: kept.data ?? [],
    onMix: (next) => {
      setMix(next);
      ask.onChange();
    },
    onKeep: async (name) => {
      const answer = await keepFilters({ businessId: businessId as string, name, ...mix }).catch(
        () => null,
      );
      if (answer?.ok) {
        await client.invalidateQueries({ queryKey: keptKey });
        return null;
      }
      const isFull = answer !== null && answer.error.code === "too_many_saved_filters";
      return t(isFull ? "customers.filter.keepFull" : "customers.filter.keepFailed");
    },
    reset: () => setMix(PLAIN),
  };
}
