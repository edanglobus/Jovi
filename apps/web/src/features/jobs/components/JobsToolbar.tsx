import { Button, FilterPills, Input, Segmented } from "@jovi/ui/web";
import type { RefObject } from "react";
import { t } from "../../../i18n";
import { ListTools } from "../../ui";
import { type JobFilters, QUICK_VIEWS, withView } from "../jobs";
import { type ListPill, pillOf, pillsOf, withPill } from "../list-look";

/** Views at the start, search and Filters at the end; it wraps when narrow (design v4). */
export function JobsToolbar({
  filters,
  needsYouJobs,
  search,
  onFilters,
  onSearch,
  onOpenFilters,
}: {
  filters: JobFilters;
  /** The number in "Needs you 3"; 0 (or no answer yet) shows none. */
  needsYouJobs: number;
  search: string;
  onFilters: (next: JobFilters) => void;
  onSearch: (text: string) => void;
  onOpenFilters: () => void;
}) {
  const options = QUICK_VIEWS.map((value) => ({
    value,
    label:
      value === "needs_you" && needsYouJobs > 0
        ? t("jobs.view.needsYouCount", { count: needsYouJobs })
        : t(`jobs.view.${value}`),
  }));
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "var(--space-md)",
      }}
    >
      <Segmented
        label={t("jobs.views")}
        options={options}
        value={filters.view}
        onValueChange={(view) => onFilters(withView(filters, view))}
      />
      <div
        style={{
          display: "flex",
          flex: "0 1 456px",
          minInlineSize: "min(100%, 270px)",
          gap: "var(--space-md)",
        }}
      >
        <div style={{ flex: 1, minInlineSize: 0 }}>
          <Input
            type="search"
            label={t("jobs.search")}
            hideLabel
            icon="search"
            placeholder={t("jobs.search")}
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </div>
        <Button variant="secondary" icon="sliders" onClick={onOpenFilters}>
          {t("jobs.openFilters")}
        </Button>
      </div>
    </div>
  );
}

/** The new look (B910): four plain pills and one field; the rest is behind Filters. */
export function JobsPills({
  filters,
  me,
  hasMine,
  search,
  onFilters,
  onSearch,
  onOpenFilters,
  filtersButton,
}: {
  filters: JobFilters;
  me: string | null;
  /** The person does jobs too, and others do as well. */
  hasMine: boolean;
  search: string;
  onFilters: (next: JobFilters) => void;
  onSearch: (text: string) => void;
  onOpenFilters: () => void;
  /** Where the filters open. */
  filtersButton: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <ListTools
      pills={
        <FilterPills<ListPill>
          label={t("jobs.views")}
          options={pillsOf(filters, { me, hasMine })}
          value={pillOf(filters, me)}
          onValueChange={(pill) => onFilters(withPill(filters, pill, me))}
        />
      }
      search={
        <Input
          type="search"
          label={t("jobs.search")}
          hideLabel
          icon="search"
          placeholder={t("jobs.list.search")}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
      }
      filters={
        <Button
          ref={filtersButton}
          aria-haspopup="dialog"
          variant="secondary"
          icon="sliders"
          onClick={onOpenFilters}
        >
          {t("jobs.openFilters")}
        </Button>
      }
    />
  );
}
