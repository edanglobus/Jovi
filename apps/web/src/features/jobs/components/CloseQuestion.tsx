// "How did Omar pay $130?" over the panel (B905, design/v4/servlex-look/9-tech.webp): closing a job the owner
// did themselves asks one thing, and the answer closes it. All else a close can say is behind the rows, in the
// form of today, so nothing is saved in two ways.
import { closeAskTitle } from "@jovi/shared";
import { Button, Dialog, DrawerRow, openDrawer, TextLink } from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { Banner } from "../../ui";
import { type PayAnswer, partsRow } from "../close";
import type { CloseJobView } from "../hooks/use-close-job";

const FIRST = ["cash", "card", "zelle"] as const;
const OTHERS = ["check", "venmo"] as const;

export function CloseQuestion({ close }: { close: CloseJobView }) {
  const { question, draft, changed, failed, sending } = close;
  const [isOther, setIsOther] = useState(false);
  if (!question || !draft) return null;
  const parts = partsRow(draft.parts, close.techName);
  // Off for a moment while the tax is read: still the first thing the focus lands on.
  const off = { "aria-disabled": question.isOff };
  const answer = (method: Exclude<PayAnswer, "not_paid">) => (
    <Button
      key={method}
      variant="secondary"
      {...off}
      loading={sending && !draft.notPaid && draft.paymentMethod === method}
      loadingLabel={t("working.closing")}
      onClick={() => question.isOff || close.onPay(method)}
    >
      {t(`jobs.payment.${method}`)}
    </Button>
  );
  return (
    <Dialog
      open
      // Close the job, which opened it, goes away with the answer.
      returnTo={openDrawer}
      title={closeAskTitle(close.customerName, question.paysCents, t)}
      description={t("close.ask.allYours")}
      onOpenChange={(open) => {
        if (!open) close.onBack();
      }}
      // A way out to press. Of a job that changed it is the only one that goes on.
      footer={
        <Button variant="tertiary" disabled={sending} onClick={close.onBack}>
          {t(changed ? "jobs.close.back" : "jobs.close.cancel")}
        </Button>
      }
    >
      {changed ? (
        <Banner type="warning" title={changed} body={close.newTech ?? ""} />
      ) : failed ? (
        <Banner
          type="error"
          title={failed.title}
          body={failed.body}
          {...(failed.retry && {
            action: { label: t("jobs.close.tryAgain"), onPress: close.onRetry },
          })}
        />
      ) : null}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--space-sm)" }}>
        {FIRST.map(answer)}
        {isOther ? (
          OTHERS.map(answer)
        ) : (
          <Button variant="secondary" {...off} onClick={() => question.isOff || setIsOther(true)}>
            {t("jobs.cancel.other")}
          </Button>
        )}
      </div>
      <Button
        variant="secondary"
        {...off}
        loading={sending && draft.notPaid}
        loadingLabel={t("working.closing")}
        onClick={() => question.isOff || close.onPay("not_paid")}
      >
        {t("invoices.notPaidYet")}
      </Button>
      <div>
        <DrawerRow
          title={t("close.ask.partsUsed")}
          line={parts.line}
          end={
            <TextLink
              disabled={sending}
              aria-label={t("close.ask.partsUsed")}
              onClick={() => close.onFull(true)}
            >
              {t(draft.parts.length > 0 ? "jobs.close.edit" : "jobs.close.add")}
            </TextLink>
          }
        />
        <DrawerRow
          title={t("jobs.close.photoOrNote")}
          line={t("jobs.close.optional")}
          end={
            <TextLink
              disabled={sending}
              aria-label={t("jobs.close.photoOrNote")}
              onClick={() => close.onFull(false)}
            >
              {t("jobs.close.add")}
            </TextLink>
          }
        />
      </div>
      <TextLink disabled={sending} onClick={() => close.onFull(false)}>
        {t("close.ask.different")}
      </TextLink>
    </Dialog>
  );
}
