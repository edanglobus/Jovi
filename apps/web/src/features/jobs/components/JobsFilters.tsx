// Filters of the Jobs list in the new look (B945, design/v4/servlex-look): when, where it stands, who did it and how
// they paid, side by side. Every press changes the list behind; the button says how many jobs there are.
import { paymentMethods } from "@jovi/shared";
import { Button, DaySpanPicker, FilterFloat, FilterList, TextLink } from "@jovi/ui/web";
import { type RefObject, useState } from "react";
import { personName, t } from "../../../i18n";
import {
  DATE_PRESETS,
  daySpanText,
  isDaySpan,
  type JobFilters,
  withDate,
  withPayment,
  withTech,
} from "../jobs";

export type FilterView = { label: string; isOn: boolean; onPress: () => void };

type Props = {
  open: boolean;
  anchor: RefObject<HTMLButtonElement | null>;
  filters: JobFilters;
  techs: { id: string; name: string }[];
  me: string | null;
  /** Every view of the list, All first. */
  views: FilterView[];
  count: number;
  /** In the business time zone. */
  today: string;
  onFilters: (next: JobFilters) => void;
  onReset: () => void;
  onClose: () => void;
};

export function JobsFilters(props: Props) {
  const { open, anchor, filters, count, today, onFilters, onReset, onClose } = props;
  const { date } = filters;
  const span = isDaySpan(date) ? date : null;
  // "Pick days" before the first day is pressed: the list keeps what it shows.
  const [isPicking, setIsPicking] = useState(false);
  const hasDays = isPicking || span !== null;
  const close = () => {
    setIsPicking(false);
    onClose();
  };
  const footer = (
    <>
      <TextLink
        onClick={() => {
          setIsPicking(false);
          onReset();
        }}
      >
        {t("jobs.filter.clear")}
      </TextLink>
      <span className="min-w-0 flex-1 truncate text-body-small text-text-secondary">
        {span ? daySpanText(span) : null}
      </span>
      <Button size="sm" onClick={close}>
        {t("jobs.show", { count })}
      </Button>
    </>
  );
  return (
    <FilterFloat
      {...{ open, anchor, footer }}
      onClose={close}
      title={t("jobs.filters")}
      closeLabel={t("ui.close")}
      days={
        hasDays ? (
          <DaySpanPicker
            value={span}
            today={today}
            words={{ earlier: t("jobs.filter.earlier"), later: t("jobs.filter.later") }}
            onValueChange={(days) => onFilters({ ...filters, date: days })}
          />
        ) : undefined
      }
    >
      <Lists
        {...props}
        hasDays={hasDays}
        onDays={(next) => {
          setIsPicking(next);
          // The days are dropped with the calendar, a preset is replaced by its own press.
          if (!next && span) onFilters(withDate(filters, span));
        }}
      />
    </FilterFloat>
  );
}

function Lists({
  filters,
  techs,
  me,
  views,
  hasDays,
  onDays,
  onFilters,
}: Props & { hasDays: boolean; onDays: (isPicking: boolean) => void }) {
  const { date, techIds, payments } = filters;
  const when = (next: JobFilters["date"]) => () => {
    onDays(false);
    onFilters({ ...filters, date: next });
  };
  return (
    <>
      <FilterList
        title={t("jobs.filter.when")}
        choices={[
          {
            id: "any",
            label: t("jobs.filter.anyTime"),
            isOn: !hasDays && date === null,
            onPress: when(null),
          },
          ...DATE_PRESETS.map((preset) => ({
            id: preset,
            label: t(`jobs.date.${preset}`),
            isOn: !hasDays && date === preset,
            onPress: when(preset),
          })),
          {
            id: "days",
            label: t("jobs.filter.pickDays"),
            isOn: hasDays,
            onPress: () => onDays(true),
          },
        ]}
      />
      <FilterList
        title={t("jobs.filter.where")}
        choices={views.map((view) => ({ id: view.label, ...view }))}
      />
      {techs.length > 0 ? (
        <FilterList
          isMany
          title={t("jobs.filter.who")}
          choices={techs.map(({ id, name }) => ({
            id,
            label: id === me ? t("day.ownedByYou") : personName(name),
            isOn: techIds.includes(id),
            onPress: () => onFilters(withTech(filters, id)),
          }))}
        />
      ) : null}
      <FilterList
        isMany
        title={t("jobs.filter.paid")}
        choices={paymentMethods.map((payment) => ({
          id: payment,
          label: t(`jobs.payment.${payment}`),
          isOn: payments.includes(payment),
          onPress: () => onFilters(withPayment(filters, payment)),
        }))}
      />
    </>
  );
}
