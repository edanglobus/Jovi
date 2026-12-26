import { fixedBy, type HeldInvoice, pdfSaysPaid } from "@jovi/shared";
import { t } from "../../../i18n";
import { Banner, ConflictBanner, WaitingEmail } from "../../ui";
import type { InvoiceActions } from "../hooks/use-invoice-actions";
import { NoticeLine } from "./NoticeLine";

/** What the person must know before the paper: how an action went, a failed or waiting email, an older version. */
export function InvoiceNotices({
  view,
  held,
  timeZone,
}: {
  view: InvoiceActions;
  held: HeldInvoice;
  timeZone: string;
}) {
  const { shown, notice, canAct } = view;
  const fixed = fixedBy(held, shown);
  return (
    <>
      {notice?.kind === "failed" ? (
        <Banner
          type="error"
          title={t("invoices.failed")}
          body={view.changed ? t("priced.textStays") : ""}
          action={{ label: t("ui.error.retry"), onPress: notice.onRetry, disabled: !canAct }}
        />
      ) : null}
      {notice?.kind === "conflict" ? (
        <ConflictBanner
          title={t("invoices.conflict")}
          disabled={!canAct}
          onShowSaved={view.onShowSaved}
        />
      ) : null}
      {notice?.kind === "done" || notice?.kind === "refused" ? (
        <NoticeLine notice={notice} />
      ) : null}
      {shown.emailFailedAt ? <EmailFailed view={view} /> : null}
      {fixed?.emailFailedAt ? (
        <Banner
          type="error"
          title={t("invoices.versionEmailFailed", { version: fixed.version })}
          body=""
          action={{
            label: t("invoices.see", { version: fixed.version }),
            onPress: () => view.onSee(fixed.id),
            disabled: !canAct,
          }}
        />
      ) : null}
      {shown.emailWaitsUntil ? (
        <WaitingEmail until={shown.emailWaitsUntil} timeZone={timeZone} />
      ) : null}
      {fixed?.emailWaitsUntil ? (
        <WaitingEmail until={fixed.emailWaitsUntil} timeZone={timeZone} version={fixed.version} />
      ) : null}
      {fixed?.status === "sent" ? (
        <Banner type="info" title={t("invoices.stillStands", { version: fixed.version })} body="" />
      ) : null}
      {pdfSaysPaid(shown) ? (
        <Banner
          type="warning"
          title={t("invoices.pdfSaysPaid")}
          body={view.actions.includes("revise") ? t("invoices.pdfSaysPaidBody") : ""}
        />
      ) : null}
    </>
  );
}

/** With the one way to email it: again, or as a new version when its PDF says paid. */
function EmailFailed({ view: { actions, onAction, canAct } }: { view: InvoiceActions }) {
  const way = actions.find((one) => one === "resend" || one === "revise");
  return (
    <Banner
      type="error"
      title={t("invoices.emailFailed")}
      body=""
      {...(way && {
        action: { label: t(`invoices.${way}`), onPress: onAction[way], disabled: !canAct },
      })}
    />
  );
}
