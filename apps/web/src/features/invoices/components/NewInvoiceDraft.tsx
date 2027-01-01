// An invoice while it is made, in the new look (B959, picture 40): the estimate's page with the invoice's own options.
import type { JobDetail } from "@jovi/shared";
import type { ReactNode } from "react";
import { t } from "../../../i18n";
import {
  type DraftState,
  OptionLines,
  PricedItems,
  PricedPage,
  SendBar,
  TaxAndNoteLines,
  useEmailField,
  useSavesItself,
  WhereToSend,
} from "../../ui";
import type { InvoiceActions } from "../hooks/use-invoice-actions";
import { CancelButton, type Email, HistoryCard } from "./InvoiceSide";

export function NewInvoiceDraft({
  businessId,
  view,
  job,
  timeZone,
  email,
  online,
  canEditCustomer,
  top,
}: {
  businessId: string;
  view: InvoiceActions;
  job: JobDetail;
  timeZone: string;
  email: Email;
  online: boolean;
  canEditCustomer: boolean;
  /** The title and what must be known first. */
  top: ReactNode;
}) {
  const { notice, paidWith, shown } = view;
  const customer = shown.billTo;
  const field = useEmailField({
    businessId,
    customerId: job.customer?.id ?? null,
    isMissing: email === null,
    canEdit: canEditCustomer,
  });
  const draft: DraftState = {
    hasItems: view.hasItems,
    isUnsaved: view.changed,
    isReady: view.isReady,
    isStopped: notice !== null && notice.kind !== "done",
    isNew: false,
    online,
  };
  const { send } = useSavesItself({
    typed: view.form.form,
    canSave: online && draft.hasItems && draft.isUnsaved && draft.isReady,
    isStopped: draft.isStopped,
    busy: view.isBusy || view.check !== null,
    onSave: view.onSaveQuietly,
    onSend: view.onAction.send,
  });
  return (
    <PricedPage>
      {top}
      <div ref={view.formRoot} className="priced-parts">
        <div className="priced-main">
          <PricedItems fields={view.form} saved={null} isStale={false} isLive />
        </div>
        <div className="priced-side">
          <WhereToSend customer={customer} email={email} field={field} />
          <OptionLines>
            {paidWith ? (
              <p className="priced-option priced-paid">
                {t("invoices.alreadyPaid", { way: t(`jobs.payment.${paidWith}`) })}
              </p>
            ) : null}
            <TaxAndNoteLines fields={view.form} customer={customer} />
          </OptionLines>
          <CancelButton view={view} />
          <HistoryCard view={view} timeZone={timeZone} />
        </div>
      </div>
      <SendBar
        draft={draft}
        email={field}
        customer={customer}
        isOff={view.check !== null}
        onSend={send}
      />
    </PricedPage>
  );
}
