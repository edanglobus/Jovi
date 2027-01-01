// The Jobs page's filter chips (B345): one per filter that is on, each dropping only its own.
import type { FilterChip } from "@jovi/ui/web";
import { personName, t } from "../../i18n";
import { dateText, type JobFilters, withDate, withPayment, withStatus, withTech } from "./jobs";

/** The chips in the order of the Filters drawer; the drill from Insights is first. */
export function filterChips(ask: {
  filters: JobFilters;
  techs: readonly { id: string; name: string }[];
  onFilters: (next: JobFilters) => void;
  /** The This month drill's words (B266); null without a drill. */
  drill: string | null;
  onDropDrill: () => void;
}): FilterChip[] {
  const { filters, techs, onFilters, drill } = ask;
  const { date, status } = filters;
  const chip = (id: string, label: string, onRemove: () => void): FilterChip => ({
    id,
    label,
    removeLabel: t("jobs.chip.remove", { name: label }),
    onRemove,
  });
  // Picking a filter again turns it off, so the x does the same.
  const drop = (next: JobFilters) => () => onFilters(next);
  return [
    ...(drill ? [chip("drill", drill, ask.onDropDrill)] : []),
    ...(date ? [chip("date", dateText(date), drop(withDate(filters, date)))] : []),
    ...(status
      ? [chip("status", t(`jobs.status.${status}`), drop(withStatus(filters, status)))]
      : []),
    ...filters.techIds.map((id) =>
      chip(
        `tech-${id}`,
        personName(techs.find((tech) => tech.id === id)?.name),
        drop(withTech(filters, id)),
      ),
    ),
    ...filters.payments.map((payment) =>
      chip(`payment-${payment}`, t(`jobs.payment.${payment}`), drop(withPayment(filters, payment))),
    ),
  ];
}
