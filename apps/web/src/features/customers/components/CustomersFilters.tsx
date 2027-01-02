// Filters of Customers in the new look (B1002, design/v4/servlex-look/customer-filters): everything can be mixed, and
// every press changes the list behind; the button says how many customers fit.
import {
  type CustomerFilters,
  type CustomerPickPart,
  customerChoices,
  customerLastJobs,
  customerOrders,
  isSameMix,
  picksOf,
  withFilterPart,
  withFilterPick,
} from "@jovi/shared";
import { Button, FilterColumn, FilterFloat, FilterList, TextLink } from "@jovi/ui/web";
import { type RefObject, useState } from "react";
import { t } from "../../../i18n";
import { useNarrowWindow } from "../../ui";
import { clearFilters, type FiltersView } from "../hooks/use-customer-filters";
import { KeepFilters, KeptFilters } from "./KeptFilters";
import { LastJobDays } from "./LastJobDays";
import { RangeField } from "./RangeField";

type Props = {
  open: boolean;
  anchor: RefObject<HTMLButtonElement | null>;
  filters: FiltersView;
  count: number;
  onClose: () => void;
};

export function CustomersFilters({ open, anchor, filters, count, onClose }: Props) {
  const [isNaming, setIsNaming] = useState(false);
  // "Pick days" before a day is pressed: the list keeps what it shows.
  const [isPicking, setIsPicking] = useState(false);
  const { mix, isOn, kept, onKeep, onMix } = filters;
  const close = () => {
    setIsNaming(false);
    setIsPicking(false);
    onClose();
  };
  const canKeep = isOn && !kept.some((one) => isSameMix(one, mix));
  const footer =
    isNaming && canKeep ? (
      <KeepFilters onKeep={onKeep} onDone={() => setIsNaming(false)} />
    ) : (
      <>
        <TextLink
          onClick={() => {
            setIsPicking(false);
            clearFilters(filters);
          }}
        >
          {t("customers.filter.clear")}
        </TextLink>
        <span className="flex-1" />
        {canKeep ? (
          <Button variant="soft" size="sm" onClick={() => setIsNaming(true)}>
            {t("customers.filter.keep")}
          </Button>
        ) : null}
        <Button size="sm" onClick={close}>
          {count === 0 ? t("customers.filter.showNone") : t("customers.filter.show", { count })}
        </Button>
      </>
    );
  return (
    <FilterFloat
      {...{ open, anchor, footer }}
      onClose={close}
      title={t("customers.filter.title")}
      closeLabel={t("customers.filter.close")}
      head={
        kept.length > 0 ? (
          <KeptFilters
            {...{ kept, mix }}
            onPick={(one) => {
              setIsPicking(false);
              onMix(one);
            }}
          />
        ) : undefined
      }
    >
      <Lists {...{ filters, isPicking }} onPicking={setIsPicking} />
    </FilterFloat>
  );
}

function Lists({
  filters: { mix, words, onRetryChoices, onMix },
  isPicking,
  onPicking,
}: {
  filters: FiltersView;
  isPicking: boolean;
  onPicking: (isPicking: boolean) => void;
}) {
  const { filters } = mix;
  // Cards have no heads to press.
  const isCards = useNarrowWindow();
  const change = (next: CustomerFilters) => onMix({ ...mix, filters: next });
  const many = (part: CustomerPickPart) => {
    const choices = customerChoices(part, filters, words);
    // Nothing to pick from yet: no title over nothing.
    return choices.length > 0 ? (
      <FilterList
        isMany
        title={t(`customers.filter.${part}`)}
        choices={choices.map(({ value, label }) => ({
          id: value,
          label,
          isOn: picksOf(filters, part).includes(value),
          onPress: () => change(withFilterPick(filters, part, value)),
        }))}
      />
    ) : null;
  };
  const { lastJob } = filters;
  const days = typeof lastJob === "object" ? lastJob : undefined;
  const hasDays = isPicking || days !== undefined;
  const when = (next: CustomerFilters["lastJob"]) => () => {
    onPicking(false);
    change(withFilterPart(filters, "lastJob", next));
  };
  return (
    <>
      <FilterColumn>
        <FilterList
          title={t("customers.filter.lastJob")}
          choices={[
            {
              id: "any",
              label: t("customers.filter.anyTime"),
              isOn: !hasDays && lastJob === undefined,
              onPress: when(undefined),
            },
            ...customerLastJobs.map((one) => ({
              id: one,
              label: t(`customers.filter.${one}`),
              isOn: !hasDays && lastJob === one,
              onPress: when(one),
            })),
            {
              id: "days",
              label: t("customers.filter.pickDays"),
              isOn: hasDays,
              onPress: () => onPicking(true),
            },
          ]}
        />
        {hasDays ? (
          <LastJobDays
            days={days}
            today={words.today}
            onDays={(next) => change(withFilterPart(filters, "lastJob", next))}
          />
        ) : null}
      </FilterColumn>
      <FilterColumn>
        {many("standing")}
        {(["jobCount", "paidCents", "owesCents"] as const).map((part) => (
          <RangeField
            key={part}
            part={part}
            range={filters[part]}
            onRange={(range) => change(withFilterPart(filters, part, range))}
          />
        ))}
      </FilterColumn>
      <FilterColumn>
        {many("jobTypeIds")}
        {onRetryChoices ? (
          <div role="alert" className="flex flex-col items-start gap-2 text-label">
            {t("customers.filter.choicesFailed")}
            <TextLink onClick={onRetryChoices}>{t("ui.error.retry")}</TextLink>
          </div>
        ) : null}
      </FilterColumn>
      <FilterColumn>
        {many("cities")}
        {many("techIds")}
        {isCards ? (
          <FilterList
            title={t("customers.filter.sort")}
            choices={customerOrders.map((order) => ({
              id: order,
              label: t(`customers.order.${order}`),
              isOn: mix.order === order,
              onPress: () => onMix({ ...mix, order }),
            }))}
          />
        ) : null}
      </FilterColumn>
    </>
  );
}
