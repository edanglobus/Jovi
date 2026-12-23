import { PeriodPicker } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { OwnerPage } from "../hooks/use-owner-insights";
import { monthName } from "../insights";

/** The shown month with an arrow each way, and the menu of 12 from the month itself (B460). */
export function MonthPicker({ month }: { month: OwnerPage["month"] }) {
  const { shown, choices, earlier, later, open, onOpen, onPick } = month;
  if (!shown) return null;
  const step = (label: string, to: string | undefined) => ({
    label,
    onPress: to === undefined ? undefined : () => onPick(to),
  });
  return (
    <PeriodPicker
      label={t("insights.month")}
      value={monthName(shown)}
      open={open}
      onOpenChange={onOpen}
      items={choices.map((one) => ({
        label: monthName(one),
        checked: one === shown,
        onSelect: () => onPick(one),
      }))}
      back={step(t("insights.earlierMonth"), earlier)}
      forward={step(t("insights.laterMonth"), later)}
    />
  );
}
