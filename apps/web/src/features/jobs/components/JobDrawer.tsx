import type { JobDetail, JobListItem } from "@jovi/shared";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import { Drawer, ErrorState, LoadingState, muted, StatusPill, text } from "../../ui";
import { contactLine, timelineLines } from "../detail";
import type { CorrectionView } from "../hooks/use-correction";
import type { JobDetailView } from "../hooks/use-job-detail";
import { jobTitle, shortDateTime, totalText } from "../jobs";
import { CorrectionCards, CorrectionFooter } from "./CorrectionCards";
import { card, cardTitle, line } from "./cards";
import { UrgentMark } from "./JobsTable";

function Part({ name, children }: { name: string; children: ReactNode }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
      <h3 style={{ ...muted, ...text("caption") }}>{name}</h3>
      <div style={{ ...text("body"), color: "var(--color-ink)" }}>{children}</div>
    </section>
  );
}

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

/** Customer card: name · phone, address and notes, or no access without customer.view. */
function CustomerCard({ customer }: { customer: JobDetail["customer"] }) {
  return (
    <section style={card}>
      <h3 style={cardTitle}>{t("jobs.drawer.customer")}</h3>
      {customer ? (
        <>
          <p style={{ ...line, ...text("body") }}>{contactLine(customer)}</p>
          <p style={{ ...line, ...text("body") }}>{customer.address}</p>
          {customer.notes ? <p style={{ ...line, ...muted }}>{customer.notes}</p> : null}
        </>
      ) : (
        <p style={{ ...line, ...muted }}>{t("jobs.detail.noAccess")}</p>
      )}
    </section>
  );
}

/** Timeline card: every status change, oldest first, time on the right. */
function TimelineCard({ job, timeZone }: { job: JobDetail; timeZone: string }) {
  return (
    <section style={card}>
      <div>
        <h3 style={cardTitle}>{t("jobs.detail.timeline")}</h3>
        <p style={{ ...line, ...muted, ...text("caption") }}>{t("jobs.detail.timelineHint")}</p>
      </div>
      <ol
        style={{ ...line, padding: 0, listStyle: "none", display: "grid", gap: "var(--space-xs)" }}
      >
        {timelineLines(job, timeZone).map((entry) => (
          <li
            key={entry.key}
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: "var(--space-md)",
              ...text("body"),
            }}
          >
            <span>{entry.text}</span>
            <span style={{ ...muted, whiteSpace: "nowrap" }}>{entry.time}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The row's customer part while the detail loads or failed, then the detail's two cards. */
function Detail({
  job,
  detail,
  timeZone,
}: {
  job: JobListItem;
  detail: JobDetailView;
  timeZone: string;
}) {
  if (detail.state === "ready") {
    return (
      <>
        <CustomerCard customer={detail.job.customer} />
        <TimelineCard job={detail.job} timeZone={timeZone} />
      </>
    );
  }
  return (
    <>
      <Part name={t("jobs.drawer.customer")}>
        <p style={line}>{job.customerName ?? t("jobs.none")}</p>
        <p style={{ ...line, ...muted }}>{job.address ?? t("jobs.none")}</p>
      </Part>
      {detail.state === "loading" ? (
        <LoadingState label={t("jobs.detail.loading")} />
      ) : (
        <ErrorState
          title={t("jobs.detail.error")}
          body={t("jobs.detail.errorBody")}
          onRetry={detail.onRetry}
        />
      )}
    </>
  );
}

/** The job beside the table (design jobs-and-customers, details open): the search row's
 * status, time, tech and payment, then the detail's customer and timeline (B157). An owner who
 * may correct a done job sees its Money card and the correction in place of the payment (B240). */
export function JobDrawer({
  job,
  detail,
  correction,
  timeZone,
  onClose,
}: {
  job: JobListItem | undefined;
  detail: JobDetailView;
  /** The owner's amount correction of a done job (B240). */
  correction: CorrectionView;
  timeZone: string;
  onClose: () => void;
}) {
  if (!job) return null;
  const footer = correction.shown ? (
    <CorrectionFooter correction={correction} onCancel={onClose} />
  ) : undefined;
  return (
    <Drawer open title={jobTitle(job)} onClose={onClose} footer={footer}>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
          <StatusPill status={job.status} />
          {job.urgent ? <UrgentMark /> : null}
        </div>
        <Part name={t("jobs.drawer.when")}>{shortDateTime(job.start, timeZone)}</Part>
        <Part name={t("jobs.drawer.tech")}>{job.techName ?? t("jobs.noTech")}</Part>
        {correction.shown ? (
          <CorrectionCards job={job} correction={correction} timeZone={timeZone} />
        ) : (
          <Payment job={job} timeZone={timeZone} />
        )}
        <Detail job={job} detail={detail} timeZone={timeZone} />
      </div>
    </Drawer>
  );
}
