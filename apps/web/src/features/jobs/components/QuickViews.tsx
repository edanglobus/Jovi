import { t } from "../../../i18n";
import { type JobFilters, QUICK_VIEWS, withView } from "../jobs";
import { chip, chipRow } from "./looks";

/** All jobs, Needs dispatch, In progress, Paid (design 03); one is pressed, or none. */
export function QuickViews({
  filters,
  onFilters,
}: {
  filters: JobFilters;
  onFilters: (next: JobFilters) => void;
}) {
  return (
    <fieldset
      aria-label={t("jobs.views")}
      style={{ ...chipRow, border: "none", padding: 0, margin: 0 }}
    >
      {QUICK_VIEWS.map((view) => {
        const on = filters.view === view;
        return (
          <button
            key={view}
            type="button"
            aria-pressed={on}
            onClick={() => onFilters(withView(filters, view))}
            style={chip(on)}
          >
            {t(`jobs.view.${view}`)}
          </button>
        );
      })}
    </fieldset>
  );
}
