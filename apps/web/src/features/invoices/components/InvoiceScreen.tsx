import {
  type HeldInvoice,
  type Invoice,
  type InvoiceAction,
  invoiceLook,
  type JobDetail,
} from "@jovi/shared";
import { Badge, Button, type IconName, PageHeader as PlainHeader } from "@jovi/ui/web";
import { type TextKey, t } from "../../../i18n";
import { useIsNewLook } from "../../new-look";
import { JobBreadcrumb, LeaveCheck, PageHeader, PricedItems, useLeaveCheck } from "../../ui";
import { type InvoiceActions, useInvoiceActions } from "../hooks/use-invoice-actions";
import { type Arrived, STATUS_TONES, subtitleText } from "../invoices";
import { InvoiceCheckDialog } from "./InvoiceCheckDialog";
import { InvoiceNotices } from "./InvoiceNotices";
import { InvoicePaper } from "./InvoicePaper";
import { type Email, HistoryCard, OptionsCard, PaymentCard, SendToCard } from "./InvoiceSide";
import { NewInvoiceDraft } from "./NewInvoiceDraft";

/**
 * The loaded page: the paper beside Payment and History (Figma 309:3183), or a draft's form beside who
 * it goes to and its options (309:2705).
 */
export function InvoiceScreen({
  businessId,
  job,
  held,
  current,
  timeZone,
  email,
  canSeeCustomer,
  canEditCustomer,
  canUndo,
  online,
  arrived,
  onArrive,
}: {
  businessId: string;
  job: JobDetail;
  held: HeldInvoice;
  current: Invoice;
  timeZone: string;
  email: Email;
  canSeeCustomer: boolean;
  canEditCustomer: boolean;
  canUndo: boolean;
  online: boolean;
  /** Create invoice was pressed right before. */
  arrived: Arrived | null;
  /** The job has no invoice any more. */
  onArrive: (arrived: Arrived | null) => void;
}) {
  const isNewLook = useIsNewLook();
  const view = useInvoiceActions({
    businessId,
    job,
    held,
    current,
    canSeeCustomer,
    canUndo,
    online,
    arrived,
    onArrive,
  });
  const { shown, check, isEditing } = view;
  const leave = useLeaveCheck(view.changed);
  const isNewDraft = isNewLook && isEditing;
  const top = (
    <>
      <InvoiceHeader {...{ view, job, timeZone, isNewLook, hasNoEmail: email === null }} />
      <InvoiceNotices view={view} held={held} timeZone={timeZone} />
    </>
  );
  const checks = (
    <>
      {check ? <InvoiceCheckDialog check={check} /> : null}
      {leave ? <LeaveCheck body={t("invoices.leaveBody")} {...leave} /> : null}
    </>
  );
  if (isNewDraft)
    return (
      <div ref={view.root}>
        <NewInvoiceDraft
          {...{ businessId, view, job, timeZone, email, online, canEditCustomer, top }}
        />
        {checks}
      </div>
    );
  return (
    // An email address or an item can be one long word.
    <div ref={view.root} style={{ overflowWrap: "anywhere" }}>
      {top}
      <div
        ref={view.formRoot}
        style={{
          display: "flex",
          // Beside each other while the items keep their row, else the side cards go under.
          flexWrap: "wrap",
          alignItems: "flex-start",
          gap: "var(--space-xxl)",
        }}
      >
        <div style={{ flex: "999 1 560px", minInlineSize: 0 }}>
          {isEditing ? (
            <PricedItems
              fields={view.form}
              saved={view.amountsStale ? null : shown}
              isStale={view.amountsStale}
            />
          ) : (
            <InvoicePaper invoice={shown} timeZone={timeZone} />
          )}
        </div>
        <div
          style={{
            flex: "1 1 328px",
            minInlineSize: 0,
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-xxl)",
          }}
        >
          {isEditing ? (
            <>
              <SendToCard view={view} email={email} />
              <OptionsCard view={view} />
            </>
          ) : (
            <PaymentCard view={view} timeZone={timeZone} />
          )}
          <HistoryCard view={view} timeZone={timeZone} />
        </div>
      </div>
      {checks}
    </div>
  );
}

function InvoiceHeader({
  view,
  job,
  timeZone,
  hasNoEmail,
  isNewLook,
}: {
  view: InvoiceActions;
  job: JobDetail;
  timeZone: string;
  hasNoEmail: boolean;
  isNewLook: boolean;
}) {
  const { shown, newer } = view;
  const look = invoiceLook(shown);
  const number = t("invoices.title", { number: shown.number });
  const badge = <Badge tone={STATUS_TONES[look]}>{t(`invoices.status.${look}`)}</Badge>;
  const actions = <HeaderActions {...{ view, hasNoEmail, isNewLook }} />;
  const plain = {
    eyebrow: <JobBreadcrumb job={job} here={t("invoices.card")} />,
    title: number,
    badge,
    subtitle: subtitleText(shown, shown.version > 1 || newer !== null, timeZone),
    actions,
  };
  if (!isNewLook) return <PlainHeader {...plain} />;
  // In the new look New job stands on the title's line.
  const name = shown.billTo?.name;
  const named = name
    ? {
        eyebrow: <JobBreadcrumb job={job} here={number} />,
        title: t("invoices.titleFor", { name }),
      }
    : {};
  const draft = view.isEditing
    ? {
        badge: undefined,
        subtitle: [job.jobType.name, shown.billTo?.address].filter(Boolean).join(", "),
        actions: undefined,
      }
    : {};
  return <PageHeader {...plain} {...named} {...draft} />;
}

type Look = { label: TextKey; icon?: IconName; isMain?: boolean };
/** Undo paid is in the Payment card, with Cancel invoice (`CancelButton`). */
const HEADER: Record<Exclude<InvoiceAction, "undo">, Look> = {
  pdf: { label: "invoices.pdf", icon: "download" },
  resend: { label: "invoices.resend", icon: "message" },
  revise: { label: "invoices.revise" },
  pay: { label: "invoices.pay", icon: "check", isMain: true },
  save: { label: "priced.save" },
  send: { label: "priced.send", isMain: true },
};

function HeaderActions({
  view,
  hasNoEmail,
  isNewLook,
}: {
  view: InvoiceActions;
  hasNoEmail: boolean;
  /** New job is the page's one solid button. */
  isNewLook: boolean;
}) {
  const main = isNewLook ? "soft" : "primary";
  const { actions, canAct, onAction, changed, hasItems } = view;
  const isOff = (action: InvoiceAction) =>
    !canAct || (action === "save" && !changed) || (action === "send" && (hasNoEmail || !hasItems));
  const buttons = actions.map((action) => {
    if (action === "undo") return null;
    const { label, icon, isMain } = HEADER[action];
    return (
      <Button
        key={action}
        variant={isMain ? main : "secondary"}
        {...(icon && { icon })}
        disabled={isOff(action)}
        onClick={onAction[action]}
      >
        {t(label)}
      </Button>
    );
  });
  if (!view.onCreate) return buttons;
  return (
    <>
      {buttons}
      <Button variant={main} disabled={!canAct} onClick={view.onCreate}>
        {t("invoices.create")}
      </Button>
    </>
  );
}
