import type { JobDetail, JobListItem, JobStatus } from "@jovi/shared";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import {
  AppLink,
  Banner,
  Button,
  Drawer,
  ErrorState,
  LoadingState,
  muted,
  StatusPill,
  text,
  useNow,
} from "../../ui";
import { chooseTechShown } from "../assign";
import { cancelLine, cancelShown } from "../cancel";
import { contactLine, timelineLines } from "../detail";
import type { CancelView } from "../hooks/use-cancel";
import type { ChooseTechView } from "../hooks/use-choose-tech";
import type { CorrectionView } from "../hooks/use-correction";
import type { JobDetailView } from "../hooks/use-job-detail";
import type { ResendView } from "../hooks/use-resend";
import { jobTechName, jobTitle, shortDateTime, totalText } from "../jobs";
import { offerBanner } from "../offers";
import { CancelDialog } from "./CancelDialog";
import { ChooseTechBody, ChooseTechFooter, TechBusyCheck } from "./ChooseTech";
import { CorrectionCards, CorrectionFooter } from "./CorrectionCards";
import { card, cardTitle, line } from "./cards";
import { UrgentMark } from "./JobsTable";
import { PartsConfirmDialog } from "./PartsConfirmDialog";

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

/** Customer card: name · phone, address and notes, or no access without customer.view. Open
 * goes to the customer's drawer on the customers page (B255). */
function CustomerCard({ customer }: { customer: JobDetail["customer"] }) {
  return (
    <section style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "var(--space-md)" }}>
        <h3 style={cardTitle}>{t("jobs.drawer.customer")}</h3>
        {customer ? (
          <AppLink
            href={`/customers?customer=${encodeURIComponent(customer.id)}`}
            style={{ ...text("subhead"), color: "var(--color-accent)" }}
          >
            {t("jobs.detail.openCustomer")}
          </AppLink>
        ) : null}
      </div>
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
            <span style={entry.muted ? muted : undefined}>{entry.text}</span>{" "}
            <span style={{ ...muted, whiteSpace: "nowrap" }}>{entry.time}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** "No tech has accepted yet" while the job is offered (B255), with Resend or Try again. */
function OfferBannerCard({
  job,
  canAssign,
  resend,
}: {
  job: JobDetail;
  canAssign: boolean;
  resend: ResendView | undefined;
}) {
  const now = useNow();
  const banner = offerBanner(job, now, canAssign && resend !== undefined);
  if (!banner) return null;
  const outcome = resend?.outcome ?? null;
  const action =
    banner.resend && resend
      ? {
          label: outcome?.tryAgain ? t("calendar.assign.tryAgain") : t("jobs.offers.resend"),
          onPress: resend.onResend,
          disabled: resend.sending,
        }
      : undefined;
  return (
    <Banner
      type={outcome ? "warning" : "info"}
      title={banner.title}
      body={outcome?.message ?? banner.body}
      action={action}
    />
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

/** After a cancel: "Job canceled.", or "This job is no longer available." (B227). */
function CancelBanner({ cancel }: { cancel: CancelView | undefined }) {
  const banner = cancel?.banner;
  if (!banner) return null;
  return <Banner type={banner.done ? "success" : "warning"} title={banner.text} body="" />;
}

/** The footer's actions (design): Cancel job, then Choose a tech; none when neither shows. */
function actionsFooter({
  status,
  canAssign,
  choose,
  canCancel,
  cancel,
}: {
  status: JobStatus;
  canAssign: boolean;
  choose: ChooseTechView | undefined;
  canCancel: boolean;
  cancel: CancelView | undefined;
}): ReactNode {
  const cancelButton =
    cancel && cancelShown(status, canCancel) ? (
      <Button variant="ghost" onPress={cancel.onOpen}>
        {t("jobs.cancel.open")}
      </Button>
    ) : null;
  const chooseButton =
    choose && chooseTechShown(status, canAssign) ? (
      <Button onPress={choose.onOpen}>{t("jobs.assign.choose")}</Button>
    ) : null;
  if (!cancelButton && !chooseButton) return undefined;
  return (
    <>
      {cancelButton}
      {chooseButton}
    </>
  );
}

/** The tech id and name from one source, so the name always matches the id. */
const techOf = (source: { techId: string | null; techName: string | null }) => ({
  techId: source.techId,
  techName: source.techName,
});

/** The job beside the table (design jobs-and-customers, details open): the search row's
 * status, time, tech and payment, then the detail's customer and timeline (B157). An owner who
 * may correct a done job sees its Money card and the correction in place of the payment (B240). */
export function JobDrawer({
  job,
  detail,
  correction,
  canAssign = false,
  resend,
  choose,
  canCancel = false,
  cancel,
  userId = null,
  timeZone,
  onClose,
}: {
  job: JobListItem | undefined;
  detail: JobDetailView;
  /** The owner's amount correction of a done job (B240). */
  correction: CorrectionView;
  /** B255: Resend and Choose a tech show only with `job.assign` (display only). */
  canAssign?: boolean;
  resend?: ResendView;
  choose?: ChooseTechView;
  /** B227: Cancel job shows only with `job.cancel` (display only; the API decides). */
  canCancel?: boolean;
  cancel?: CancelView;
  /** The signed-in person: the dialog names no tech when they hold the job themselves. */
  userId?: string | null;
  timeZone: string;
  onClose: () => void;
}) {
  if (!job) return null;
  const status = detail.state === "ready" ? detail.job.status : job.status;
  if (choose?.open) {
    return (
      <>
        <Drawer
          open
          title={jobTitle(job)}
          onClose={onClose}
          footer={<ChooseTechFooter choose={choose} />}
        >
          <ChooseTechBody choose={choose} />
        </Drawer>
        <TechBusyCheck choose={choose} />
      </>
    );
  }
  const footer = correction.shown ? (
    <CorrectionFooter correction={correction} onCancel={onClose} />
  ) : (
    actionsFooter({ status, canAssign, choose, canCancel, cancel })
  );
  return (
    <>
      <Drawer open title={jobTitle(job)} onClose={onClose} footer={footer}>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
          <CancelBanner cancel={cancel} />
          {detail.state === "ready" ? (
            <OfferBannerCard job={detail.job} canAssign={canAssign} resend={resend} />
          ) : null}
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
            <StatusPill status={job.status} />
            {job.urgent ? <UrgentMark /> : null}
          </div>
          <Part name={t("jobs.drawer.when")}>{shortDateTime(job.start, timeZone)}</Part>
          <Part name={t("jobs.drawer.tech")}>{jobTechName(job) ?? t("jobs.noTech")}</Part>
          {correction.shown ? (
            <CorrectionCards job={job} correction={correction} timeZone={timeZone} />
          ) : (
            <Payment job={job} timeZone={timeZone} />
          )}
          <Detail job={job} detail={detail} timeZone={timeZone} />
        </div>
      </Drawer>
      <PartsConfirmDialog correction={correction} />
      {cancel ? (
        <CancelDialog
          cancel={cancel}
          line={cancelLine(
            { status, ...techOf(detail.state === "ready" ? detail.job : job) },
            userId,
          )}
        />
      ) : null}
    </>
  );
}
