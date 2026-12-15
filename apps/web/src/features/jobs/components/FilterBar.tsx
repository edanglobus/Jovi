import { t } from "../../../i18n";
import { Icon, text } from "../../ui";
import type { JobFilters } from "../jobs";
import { chip, chipRow, SEARCH_WIDTH } from "./looks";

type FilterBarProps = {
  filters: JobFilters;
  search: string;
  onSearch: (text: string) => void;
  onFilters: (next: JobFilters) => void;
  onOpenFilters: () => void;
};

/** The active date chip with ×, which removes it. */
function DateChip({ filters, onFilters }: Pick<FilterBarProps, "filters" | "onFilters">) {
  if (!filters.date) return null;
  const name = t(`jobs.date.${filters.date}`);
  return (
    <span style={{ ...chip(true), cursor: "default" }}>
      {name}
      <button
        type="button"
        aria-label={t("jobs.chip.remove", { name })}
        onClick={() => onFilters({ ...filters, date: null })}
        style={{
          display: "flex",
          padding: 0,
          border: "none",
          background: "none",
          color: "inherit",
          cursor: "pointer",
        }}
      >
        <Icon name="x" size={14} />
      </button>
    </span>
  );
}

/** Search box, the date chip and the chips that open the Filter jobs drawer (design 03). */
export function FilterBar({ filters, search, onSearch, onFilters, onOpenFilters }: FilterBarProps) {
  return (
    <div style={chipRow}>
      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: "var(--space-sm)",
          inlineSize: SEARCH_WIDTH,
          maxInlineSize: "100%",
          padding: "var(--space-sm) var(--space-md)",
          borderRadius: "var(--radius-md)",
          background: "var(--color-soft)",
          color: "var(--color-ink-muted)",
        }}
      >
        <Icon name="search" size={18} />
        <input
          type="search"
          value={search}
          placeholder={t("jobs.search")}
          aria-label={t("jobs.search")}
          onChange={(event) => onSearch(event.target.value)}
          style={{
            ...text("subhead"),
            flex: 1,
            minInlineSize: 0,
            border: "none",
            background: "none",
            color: "var(--color-ink)",
          }}
        />
      </label>
      <DateChip filters={filters} onFilters={onFilters} />
      <button type="button" onClick={onOpenFilters} style={chip(filters.status !== null)}>
        {t("jobs.chip.status")}
      </button>
      <button type="button" onClick={onOpenFilters} style={chip(filters.techIds.length > 0)}>
        {t("jobs.chip.tech")}
      </button>
      <button type="button" onClick={onOpenFilters} style={chip(false)}>
        <Icon name="sliders" size={16} />
        {t("jobs.chip.more")}
      </button>
    </div>
  );
}
