// The filters and the sort of Customers, what there is to pick from, and the mixes the person keeps (B1002).
// Spec: agent-os/specs/2027-01-02-0010-customer-filters
import {
  businessClock,
  type CustomerMix,
  type FilterWords,
  isCustomerFiltered,
  isRefused,
  type SavedCustomerFilter,
  saveCustomerFilters,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "../../../i18n";
import { api, useSignedIn } from "../../auth";
import { useBusinessTimeZones } from "../../shell";
import { type CustomersState, customersScreenState, mayIn } from "../customers";
import {
  errorCodeOf,
  filterChoicesOptions,
  keptFiltersOptions,
  PLAIN_MIX,
} from "../customers-read";

export interface FiltersView {
  mix: CustomerMix;
  /** Any part is picked; a sort alone hides nobody. */
  isOn: boolean;
  words: FilterWords;
  /** What there is to pick from: not read yet, or it couldn't be. */
  choices: { state: CustomersState; onRetry: () => void };
  kept: readonly SavedCustomerFilter[];
  /** A mix is kept in one business, so who sees several keeps none here. */
  canKeep: boolean;
  onMix: (next: CustomerMix) => void;
  /** Null once it is kept, else what went wrong. */
  onKeep: (name: string) => Promise<string | null>;
}

const held = <T extends object>(data: T | undefined) => (isRefused(data) ? undefined : data);

export function useCustomerFilters(isNewLook: boolean): FiltersView {
  const signedIn = useSignedIn();
  const client = useQueryClient();
  const [mix, onMix] = useState(PLAIN_MIX);
  const businesses = signedIn?.businesses ?? {};
  const seen = Object.keys(businesses).filter((id) => mayIn(businesses, id, "customer.view"));
  const [first = ""] = seen;
  const only = seen.length === 1;
  const choices = useQuery({ ...filterChoicesOptions(api.call), enabled: isNewLook });
  const keptOptions = keptFiltersOptions(api.call, first);
  const kept = useQuery({ ...keptOptions, enabled: isNewLook && only });
  const timeZone = useBusinessTimeZones(isNewLook ? [first] : [])[first];
  return {
    mix,
    isOn: isCustomerFiltered(mix.filters),
    words: {
      t,
      today: businessClock(new Date(), timeZone ?? "UTC").day,
      choices: held(choices.data) as FilterWords["choices"],
      me: signedIn?.userId ?? null,
    },
    choices: {
      state: customersScreenState({
        isPending: choices.isPending,
        hasData: choices.data !== undefined,
        errorCode: errorCodeOf(choices.error),
      }),
      onRetry: () => void choices.refetch(),
    },
    kept: (held(kept.data) as SavedCustomerFilter[] | undefined) ?? [],
    canKeep: only,
    onMix,
    onKeep: async (name) => {
      const answer = await api.call(saveCustomerFilters, {
        body: { businessId: first, name, ...mix },
      });
      if (answer.ok) {
        await client.invalidateQueries({ queryKey: keptOptions.queryKey });
        return null;
      }
      return t(
        answer.error.code === "too_many_saved_filters"
          ? "customers.filter.keepFull"
          : "customers.filter.keepFailed",
      );
    },
  };
}
