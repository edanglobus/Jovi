// Under the search of Customers (B1002): All, Coming up, Not paid and Filters, then a chip for each other pick.
import {
  type CustomerPill,
  customerChips,
  customerPillOf,
  customerPills,
  withCustomerPill,
} from "@jovi/shared";
import { FilterChips } from "@jovi/ui";
import { t } from "../../../i18n";
import { PLAIN_MIX } from "../customers-read";
import type { FiltersView } from "../hooks/use-customer-filters";

const FILTERS = "filters";
const CLEAR = "clear";

export function CustomerPills({
  filters: { mix, words, onMix },
  onOpen,
}: {
  filters: FiltersView;
  onOpen: () => void;
}) {
  const pill = customerPillOf(mix.filters);
  const chips = customerChips(mix.filters, words);
  return (
    <>
      <FilterChips
        label={t("customers.filter.views")}
        chips={[
          ...customerPills.map((id) => ({
            id,
            label: t(`customers.filter.${id}`),
            on: pill === id,
          })),
          { id: FILTERS, label: t("customers.filter.open"), on: false },
        ]}
        onPress={(id) =>
          id === FILTERS
            ? onOpen()
            : onMix({ ...mix, filters: withCustomerPill(mix.filters, id as CustomerPill) })
        }
      />
      {chips.length > 0 ? (
        <FilterChips
          label={t("customers.filter.title")}
          chips={[
            ...chips.map(({ id, label }) => ({
              id,
              label,
              on: true,
              removeLabel: t("customers.filter.remove", { name: label }),
            })),
            ...(chips.length > 1
              ? [{ id: CLEAR, label: t("customers.filter.clear"), on: false }]
              : []),
          ]}
          onPress={(pressed) => {
            const without = chips.find(({ id }) => id === pressed)?.without;
            onMix({ ...mix, filters: without ?? PLAIN_MIX.filters });
          }}
        />
      ) : null}
    </>
  );
}
