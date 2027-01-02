// The person's own days for the last job: either end can stay open.
import { DatePicker } from "@jovi/ui/web";
import { t } from "../../../i18n";

type Days = { from?: string | undefined; to?: string | undefined };

export function LastJobDays({
  days = {},
  today,
  onDays,
}: {
  days?: Days | undefined;
  today: string;
  onDays: (next: Days) => void;
}) {
  const field = {
    today,
    placeholder: t("customers.filter.anyTime"),
    words: {
      earlier: t("jobs.filter.earlier"),
      later: t("jobs.filter.later"),
      today: t("time.today"),
    },
  };
  return (
    <div className="flex flex-col gap-3 px-2">
      <DatePicker
        {...field}
        label={t("customers.filter.from")}
        value={days.from ?? ""}
        onValueChange={(from) =>
          // An end before the new start would ask for no day at all.
          onDays({ from, ...(days.to !== undefined && days.to >= from && { to: days.to }) })
        }
      />
      <DatePicker
        {...field}
        label={t("customers.filter.to")}
        value={days.to ?? ""}
        min={days.from}
        onValueChange={(to) => onDays({ ...days, to })}
      />
    </div>
  );
}
