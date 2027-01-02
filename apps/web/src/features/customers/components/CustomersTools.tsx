// The top of Customers in the new look (B1002): the pills, the search and Filters, as on Jobs, and a chip for
// each pick the pills don't say.
import {
  type CustomerSearchPage,
  customerChips,
  customerPillOf,
  customerPills,
  withCustomerPill,
} from "@jovi/shared";
import { Button, FilterChips, FilterPills, Input } from "@jovi/ui/web";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { ListTools } from "../../ui";
import { clearFilters, type FiltersView } from "../hooks/use-customer-filters";
import { CustomersFilters } from "./CustomersFilters";

export function CustomersTools({
  filters,
  search,
  onSearch,
  page,
}: {
  filters: FiltersView;
  search: string;
  onSearch: (text: string) => void;
  page: CustomerSearchPage | undefined;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const { mix, onMix } = filters;
  return (
    <>
      <ListTools
        pills={
          <FilterPills
            label={t("customers.filter.views")}
            options={customerPills.map((value) => ({
              value,
              label: t(`customers.filter.${value}`),
            }))}
            value={customerPillOf(mix.filters)}
            onValueChange={(pill) =>
              onMix({ ...mix, filters: withCustomerPill(mix.filters, pill) })
            }
          />
        }
        search={
          <Input
            type="search"
            label={t("customers.search")}
            hideLabel
            icon="search"
            placeholder={t("customers.searchShort")}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        }
        filters={
          <Button
            ref={button}
            aria-haspopup="dialog"
            variant="secondary"
            icon="sliders"
            onClick={() => setIsOpen((now) => !now)}
          >
            {t("customers.filter.open")}
          </Button>
        }
      />
      <CustomersFilters
        open={isOpen}
        anchor={button}
        filters={filters}
        count={page?.total ?? 0}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
}

/** A chip for each thing picked, over the list. */
export function PickedFilters({ filters }: { filters: FiltersView }) {
  const { mix, words, onMix } = filters;
  const chips = customerChips(mix.filters, words);
  return (
    <FilterChips
      chips={chips.map(({ id, label, without }) => ({
        id,
        label,
        removeLabel: t("customers.filter.remove", { name: label }),
        onRemove: () => onMix({ ...mix, filters: without }),
      }))}
      {...(chips.length > 0 && {
        clear: { label: t("customers.filter.clear"), onClear: () => clearFilters(filters) },
      })}
    />
  );
}
