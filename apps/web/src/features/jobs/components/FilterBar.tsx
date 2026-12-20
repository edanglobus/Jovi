import { t } from "../../../i18n";
import { Icon, SearchBox } from "../../ui";
import type { JobFilters } from "../jobs";
import { chip, chipRow } from "./looks";

type FilterBarProps = {
  filters: JobFilters;
  search: string;
  onSearch: (text: string) => void;
  onFilters: (next: JobFilters) => void;
  onOpenFilters: () => void;
  /** B266: the This month drill's chip words, and its × (back to the plain list). */
  drillChip?: string | null;
  onDropDrill?: () => void;
};

/** An accent chip with ×, which removes it (the date preset, the This month drill). */
function RemovableChip({ name, onRemove }: { name: string | null; onRemove: () => void }) {
  if (!name) return null;
  return (
    <span style={{ ...chip(true), cursor: "default" }}>
      {name}
      <button
        type="button"
        aria-label={t("jobs.chip.remove", { name })}
        onClick={onRemove}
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
export function FilterBar({
  filters,
  search,
  onSearch,
  onFilters,
  onOpenFilters,
  drillChip = null,
  onDropDrill = () => undefined,
}: FilterBarProps) {
  return (
    <div style={chipRow}>
      <SearchBox value={search} label={t("jobs.search")} onChange={onSearch} />
      <RemovableChip name={drillChip} onRemove={onDropDrill} />
      <RemovableChip
        name={filters.date ? t(`jobs.date.${filters.date}`) : null}
        onRemove={() => onFilters({ ...filters, date: null })}
      />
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
