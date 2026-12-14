import {
  type Board,
  type BoardJob,
  type Cents,
  DEFAULT_LOCALE,
  formatDate,
  formatMoney,
} from "@jovi/shared";
import { t } from "../../../i18n";
import { type Column, Table, text } from "../../ui";
import { elapsedText } from "../dashboard";
import { StatusPill } from "./StatusPill";
import { card } from "./styles";

/** Scheduled time in the business time zone, else minutes since. */
function timeLine(job: BoardJob, board: Board, now: Date): string {
  if (job.scheduledAt) {
    return formatDate(job.scheduledAt, {
      locale: DEFAULT_LOCALE,
      timeZone: board.timeZone,
      show: "time",
    });
  }
  return elapsedText(job.since, now);
}

const columns = (board: Board, now: Date): Column<BoardJob>[] => [
  {
    key: "job",
    header: t("dashboard.column.job"),
    cell: (job) => (
      <>
        <p style={{ ...text("body"), margin: 0 }}>{job.jobType.name}</p>
        <p style={{ ...text("footnote"), margin: 0, color: "var(--color-ink-muted)" }}>
          {timeLine(job, board, now)}
        </p>
      </>
    ),
  },
  {
    key: "tech",
    header: t("dashboard.column.tech"),
    cell: (job) => job.techName ?? t("dashboard.noTech"),
  },
  {
    key: "status",
    header: t("dashboard.column.status"),
    cell: (job) => <StatusPill status={job.status} />,
  },
  {
    key: "amount",
    header: t("dashboard.column.amount"),
    // Only a done job has a final amount.
    cell: (job) =>
      job.status === "done" && job.amountCents !== null
        ? formatMoney(job.amountCents as Cents)
        : null,
  },
];

/** Taken, later today and closed jobs (design web 01 "Team jobs today"). Rows are read-only. */
export function TeamJobsTable({ board, jobs, now }: { board: Board; jobs: BoardJob[]; now: Date }) {
  return (
    <section style={{ ...card, gap: "var(--space-md)" }}>
      <div>
        <h2 style={{ ...text("headline"), margin: 0, color: "var(--color-ink)" }}>
          {t("dashboard.teamJobs")}
        </h2>
        <p style={{ ...text("subhead"), margin: 0, color: "var(--color-ink-muted)" }}>
          {t("dashboard.teamJobsHint")}
        </p>
      </div>
      <Table columns={columns(board, now)} rows={jobs} />
    </section>
  );
}
