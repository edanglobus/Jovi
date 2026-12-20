import type { JobListItem } from "@jovi/shared";
import { t } from "../../../i18n";
import { type Column, muted, oneLine, StatusPill, Table, text } from "../../ui";
import { jobTechName, numberText, shortDateTime, totalText } from "../jobs";

/** The urgent mark beside the status pill. */
export function UrgentMark() {
  return (
    <span style={{ ...text("caption"), color: "var(--color-danger)", whiteSpace: "nowrap" }}>
      {t("jobs.urgent")}
    </span>
  );
}

const columns = (timeZone: string): Column<JobListItem>[] => [
  {
    key: "job",
    header: t("jobs.column.job"),
    cell: (job) => <span style={{ ...muted, whiteSpace: "nowrap" }}>{numberText(job)}</span>,
  },
  {
    key: "service",
    header: t("jobs.column.service"),
    cell: (job) => (
      <>
        <span style={{ ...oneLine, ...text("body") }}>{job.jobType.name}</span>
        <span style={{ ...oneLine, ...muted }}>{job.address ?? t("jobs.none")}</span>
      </>
    ),
  },
  {
    key: "customer",
    header: t("jobs.column.customer"),
    cell: (job) => <span style={oneLine}>{job.customerName ?? t("jobs.none")}</span>,
  },
  {
    key: "tech",
    header: t("jobs.column.tech"),
    cell: (job) => {
      const name = jobTechName(job);
      return name ? (
        <span style={oneLine}>{name}</span>
      ) : (
        <span style={{ ...oneLine, color: "var(--color-ink-muted)" }}>{t("jobs.noTech")}</span>
      );
    },
  },
  {
    key: "status",
    header: t("jobs.column.status"),
    cell: (job) => (
      <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-sm)" }}>
        <StatusPill status={job.status} />
        {job.urgent ? <UrgentMark /> : null}
      </span>
    ),
  },
  { key: "total", header: t("jobs.column.total"), cell: totalText },
  {
    key: "start",
    header: t("jobs.column.start"),
    cell: (job) => (
      <span style={{ whiteSpace: "nowrap" }}>{shortDateTime(job.start, timeZone)}</span>
    ),
  },
];

/** One row per job (design 03); a click or Enter opens its drawer. */
export function JobsTable({
  jobs,
  timeZone,
  selectedId,
  onSelect,
}: {
  jobs: JobListItem[];
  timeZone: string;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <Table
      columns={columns(timeZone)}
      rows={jobs}
      selectedId={selectedId ?? undefined}
      onSelect={onSelect}
    />
  );
}
