import { callUrl, type JobDetail, type JobListItem, type JobStatus } from "@jovi/shared";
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
  phoneText,
  StatusPill,
  text,
  useNow,
} from "../../ui";
import { chooseTechShown } from "../assign";
import { cancelLine, cancelShown } from "../cancel";
import { customFieldText, timelineLines } from "../detail";
import type { CancelView } from "../hooks/use-cancel";
import type { ChooseTechView } from "../hooks/use-choose-tech";
import type { ClosePhotoView } from "../hooks/use-close-photo";
import type { CorrectionView } from "../hooks/use-correction";
import type { EditJobView } from "../hooks/use-edit-job";
import type { JobDetailView } from "../hooks/use-job-detail";
import type { ShareView } from "../hooks/use-job-share";
import type { ResendView } from "../hooks/use-resend";
import { jobTechName, jobTitle, shortDateTime, totalText } from "../jobs";
import { offerBanner } from "../offers";
import { priceText } from "../share";
import { CancelDialog } from "./CancelDialog";
import { ChooseTechBody, ChooseTechFooter, TechBusyCheck } from "./ChooseTech";
import { ClosePhotoCard } from "./ClosePhotoCard";
import { CorrectionCards, CorrectionFooter } from "./CorrectionCards";
import { card, cardTitle, line, pairLine } from "./cards";
import { EditJobDrawer } from "./EditJob";
import { PartsConfirmDialog } from "./PartsConfirmDialog";
import { PhotoOverlay } from "./PhotoOverlay";
import { ResendDrawer } from "./ResendTechs";
import { ShareChangeCard, ShareFooter, ShareMoneyCard } from "./ShareCards";

/** The urgent mark beside the status pill. */
function UrgentMark() {
  return (
    <span style={{ ...text("caption"), color: "var(--color-danger)", whiteSpace: "nowrap" }}>
      {t("jobs.urgent")}
    </span>
  );
}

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

/** Customer card: name · phone (a call link), address and notes, or no access without customer.view. Open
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
          <p style={{ ...line, ...text("body") }}>
            {customer.name ? t("jobs.detail.contactName", { name: customer.name }) : null}
            <a href={callUrl(customer.phone)} style={{ color: "var(--color-accent)" }}>
              {phoneText(customer.phone)}
            </a>
          </p>
          <p style={{ ...line, ...text("body") }}>{customer.address}</p>
          {customer.notes ? <p style={{ ...line, ...muted }}>{customer.notes}</p> : null}
        </>
      ) : (
        <p style={{ ...line, ...muted }}>{t("jobs.detail.noAccess")}</p>
      )}
    </section>
  );
}

/** Job card: the filled custom fields in the API's order; none when the list is empty (B370). */
function JobFieldsCard({ fields }: { fields: JobDetail["customFieldList"] }) {
  if (fields.length === 0) return null;
  return (
    <section style={card}>
      <h3 style={cardTitle}>{t("jobs.edit.job")}</h3>
      {fields.map((field) => (
        <p key={field.key} style={pairLine}>
          <span style={{ ...muted, flexShrink: 0, maxWidth: "50%" }}>{field.label}</span>{" "}
          <span style={{ textAlign: "end", overflowWrap: "anywhere" }}>
            {customFieldText(field.value)}
          </span>
        </p>
      ))}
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

/** "No tech has accepted yet" while the job is offered (B255), with Resend (B297). */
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
  // B297: Resend opens the Resend to list; nothing is sent from the banner.
  const action =
    banner.resend && resend
      ? { label: t("jobs.offers.resend"), onPress: resend.onOpen }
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

/** The row's customer part while the detail loads or failed, then the detail's cards. */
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
        <JobFieldsCard fields={detail.job.customFieldList} />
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

/** After Save share found the job closed or gone (B296). */
function ShareBanner({ share }: { share: ShareView | undefined }) {
  if (!share?.outcome) return null;
  return <Banner type="warning" title={share.outcome} body="" />;
}

/** A done job's Money card and correction (B240), an open job's Money card and tech share
 * change (B296), else the payment. */
function MoneyPart({
  job,
  detail,
  correction,
  share,
  timeZone,
}: {
  job: JobListItem;
  detail: JobDetailView;
  correction: CorrectionView;
  share: ShareView | undefined;
  timeZone: string;
}) {
  if (correction.shown) {
    return <CorrectionCards job={job} correction={correction} timeZone={timeZone} />;
  }
  if (!share?.row) return <Payment job={job} timeZone={timeZone} />;
  const price =
    detail.state === "ready" ? priceText(detail.job.quotedPriceCents, detail.job.jobType) : null;
  return (
    <>
      <ShareMoneyCard
        row={share.row}
        price={price}
        onChange={share.change ? null : share.onChange}
      />
      {share.change ? <ShareChangeCard change={share.change} /> : null}
    </>
  );
}

/** The footer: the correction's, the share change's, else the job's actions. */
function drawerFooter(
  correction: CorrectionView,
  share: ShareView | undefined,
  onClose: () => void,
  actions: Parameters<typeof actionsFooter>[0],
): ReactNode {
  if (correction.shown) return <CorrectionFooter correction={correction} onCancel={onClose} />;
  if (share?.change) return <ShareFooter change={share.change} />;
  return actionsFooter(actions);
}

/** The footer's actions (design): Cancel job, Choose a tech, then Edit job (B273); none when
 * none shows. Edit job is the main button when Choose a tech is not there. */
function actionsFooter({
  status,
  canAssign,
  choose,
  canCancel,
  cancel,
  edit,
}: {
  status: JobStatus;
  canAssign: boolean;
  choose: ChooseTechView | undefined;
  canCancel: boolean;
  cancel: CancelView | undefined;
  edit: EditJobView | undefined;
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
  const editButton = edit?.shown(status) ? (
    <Button variant={chooseButton ? "ghost" : "accent"} onPress={edit.onOpen}>
      {t("jobs.edit.open")}
    </Button>
  ) : null;
  if (!cancelButton && !chooseButton && !editButton) return undefined;
  return (
    <>
      {cancelButton}
      {chooseButton}
      {editButton}
    </>
  );
}

/** Draws the Estimate card; passed in, as it reads by itself and this drawer has no hooks for it. */
export type EstimateCardOf = (jobId: string, status: JobStatus) => ReactNode;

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
  share,
  canAssign = false,
  resend,
  choose,
  canCancel = false,
  cancel,
  edit,
  closePhoto,
  estimate,
  userId = null,
  timeZone,
  onClose,
}: {
  job: JobListItem | undefined;
  detail: JobDetailView;
  /** The owner's amount correction of a done job (B240). */
  correction: CorrectionView;
  /** An open job's Money card and tech share change (B296); none without `team.manage`. */
  share?: ShareView;
  /** B255: Resend and Choose a tech show only with `job.assign` (display only). */
  canAssign?: boolean;
  resend?: ResendView;
  choose?: ChooseTechView;
  /** B227: Cancel job shows only with `job.cancel` (display only; the API decides). */
  canCancel?: boolean;
  cancel?: CancelView;
  /** B273: Edit job shows only with `job.create` (display only; the API decides). */
  edit?: EditJobView;
  /** B314: a done job's close photo card under Money, and its full size overlay. */
  closePhoto?: ClosePhotoView;
  /** B334: the Estimate card of a job in this status; none without `job.close`. */
  estimate?: EstimateCardOf;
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
  if (edit?.open) {
    return <EditJobDrawer edit={edit} timeZone={timeZone} userId={userId} onClose={onClose} />;
  }
  if (resend?.open) {
    return (
      <ResendDrawer
        title={jobTitle(job)}
        resend={resend}
        openOffers={detail.state === "ready" ? detail.job.openOffers : []}
        declinedTechIds={detail.state === "ready" ? detail.job.declinedTechIds : []}
        userId={userId}
        onClose={onClose}
      />
    );
  }
  const footer = drawerFooter(correction, share, onClose, {
    status,
    canAssign,
    choose,
    canCancel,
    cancel,
    edit,
  });
  return (
    <>
      <Drawer open title={jobTitle(job)} onClose={onClose} footer={footer}>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
          <CancelBanner cancel={cancel} />
          <ShareBanner share={share} />
          {detail.state === "ready" ? (
            <OfferBannerCard job={detail.job} canAssign={canAssign} resend={resend} />
          ) : null}
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
            <StatusPill status={job.status} />
            {job.urgent ? <UrgentMark /> : null}
          </div>
          <Part name={t("jobs.drawer.when")}>{shortDateTime(job.start, timeZone)}</Part>
          <Part name={t("jobs.drawer.tech")}>{jobTechName(job) ?? t("jobs.noTech")}</Part>
          <MoneyPart
            job={job}
            detail={detail}
            correction={correction}
            share={share}
            timeZone={timeZone}
          />
          <ClosePhotoCard closePhoto={closePhoto} />
          {estimate?.(job.id, status)}
          <Detail job={job} detail={detail} timeZone={timeZone} />
        </div>
      </Drawer>
      <PhotoOverlay job={job} closePhoto={closePhoto} timeZone={timeZone} />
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
