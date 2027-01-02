// The choices of one line of Filters: one answer for the last job, several for a list, two numbers for a range.
import {
  type CustomerFilterPart,
  type CustomerFilters,
  type CustomerNumberPart,
  type CustomerPickPart,
  customerChoices,
  type FilterWords,
  picksOf,
  withFilterPart,
  withFilterPick,
} from "@jovi/shared";
import { FormNote, GroupCard, ListRow } from "@jovi/ui";
import { t } from "../../../i18n";
import type { FiltersView } from "../hooks/use-customer-filters";
import { LastJobChoices } from "./LastJobChoices";
import { RangeChoices } from "./RangeChoices";
import { RetryLine } from "./RetryLine";

type Props = {
  part: CustomerFilterPart;
  filters: CustomerFilters;
  words: FilterWords;
  choices: FiltersView["choices"];
  onFilters: (next: CustomerFilters) => void;
};

const isNumbers = (part: CustomerFilterPart): part is CustomerNumberPart =>
  part === "jobCount" || part === "paidCents" || part === "owesCents";

export function FilterPart({ part, filters, words, choices, onFilters }: Props) {
  if (part === "lastJob") {
    return (
      <LastJobChoices
        lastJob={filters.lastJob}
        today={words.today}
        onLastJob={(next) => onFilters(withFilterPart(filters, part, next))}
      />
    );
  }
  if (isNumbers(part)) {
    return (
      <RangeChoices
        part={part}
        range={filters[part]}
        onRange={(next) => onFilters(withFilterPart(filters, part, next))}
      />
    );
  }
  return <Picks {...{ part, filters, words, choices, onFilters }} />;
}

function Picks({
  part,
  filters,
  words,
  choices: { state, onRetry },
  onFilters,
}: Omit<Props, "part"> & { part: CustomerPickPart }) {
  const choices = customerChoices(part, filters, words);
  if (choices.length === 0 && state === "loading") return null;
  if (choices.length === 0 && state !== "ready") {
    return <RetryLine text={t("customers.filter.choicesFailed")} onRetry={onRetry} />;
  }
  if (choices.length === 0) return <FormNote>{t("customers.filter.nothingToPick")}</FormNote>;
  return (
    <GroupCard>
      {choices.map(({ value, label }) => (
        <ListRow
          key={value}
          title={label}
          checked={picksOf(filters, part).includes(value)}
          onPress={() => onFilters(withFilterPick(filters, part, value))}
        />
      ))}
    </GroupCard>
  );
}
