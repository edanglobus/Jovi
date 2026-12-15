import type { JobListItem } from "@jovi/shared";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { Drawer, StatusPill, text } from "../../ui";
import { shortDateTime, totalText } from "../jobs";
import { UrgentMark } from "./JobsTable";
import { muted } from "./looks";

function Part({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
      <h3 style={{ ...muted, ...text("caption") }}>{name}</h3>
      <div style={{ ...text("body"), color: "var(--color-ink)" }}>{children}</div>
    </section>
  );
}

const line = { margin: 0 };

/** A done job's amount, payment method and closed time. */
function Payment({ job, timeZone }: { job: JobListItem; timeZone: string }) {
  if (job.status !== "done") return null;
  return (
    <Part name={t("jobs.drawer.payment")}>
      <p style={line}>{totalText(job)}</p>
      {job.paymentMethod ? <p style={line}>{t(`jobs.payment.${job.paymentMethod}`)}</p> : null}
      {job.closedAt ? (
        <p style={{ ...line, ...muted }}>
          {t("jobs.drawer.closed", { time: shortDateTime(job.closedAt, timeZone) })}
        </p>
      ) : null}
    </Part>
  );
}

/** The job beside the table (design jobs-and-customers, details open), from its search row. */
export function JobDrawer({
  job,
  timeZone,
  onClose,
}: {
  job: JobListItem | undefined;
  timeZone: string;
  onClose: () => void;
}) {
  if (!job) return null;
  return (
    <Drawer open title={job.jobType.name} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
          <StatusPill status={job.status} />
          {job.urgent ? <UrgentMark /> : null}
        </div>
        <Part name={t("jobs.drawer.when")}>{shortDateTime(job.start, timeZone)}</Part>
        <Part name={t("jobs.drawer.customer")}>
          <p style={line}>{job.customerName ?? t("jobs.none")}</p>
          <p style={{ ...line, ...muted }}>{job.address ?? t("jobs.none")}</p>
        </Part>
        <Part name={t("jobs.drawer.tech")}>{job.techName ?? t("jobs.noTech")}</Part>
        <Payment job={job} timeZone={timeZone} />
      </div>
    </Drawer>
  );
}
