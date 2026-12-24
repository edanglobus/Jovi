import { type Invoice, paymentMethods } from "@jovi/shared";
import { Button, ChoiceChips, Dialog, FormNote } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { centsText } from "../../ui";
import type { InvoiceActions } from "../hooks/use-invoice-actions";
import type { SendWay } from "../invoices";

type Check = Omit<NonNullable<InvoiceActions["check"]>, "invoice"> & {
  invoice: Pick<Invoice, "number" | "totalCents">;
};

/** The check before an invoice is sent, marked paid or unpaid again (B336). */
export function InvoiceCheckDialog({ check }: { check: Check }) {
  const { kind, invoice, busy } = check;
  const names = { number: invoice.number, total: centsText(invoice.totalCents) };
  const paidWays = paymentMethods.map((value) => ({ value, label: t(`jobs.payment.${value}`) }));
  return (
    <Dialog
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) check.onCancel();
      }}
      title={t(`invoices.check.${kind}`, names)}
      description={t(`invoices.check.${kind}Body`)}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={check.onCancel}>
            {t("invoices.cancel")}
          </Button>
          <Button disabled={!check.canConfirm} onClick={check.onConfirm}>
            {t("invoices.confirm")}
          </Button>
        </>
      }
    >
      {kind === "undo" ? null : (
        <ChoiceChips<SendWay>
          label={t("invoices.howPaid")}
          choices={
            kind === "send"
              ? [{ value: "not_paid", label: t("invoices.notPaidYet") }, ...paidWays]
              : paidWays
          }
          picked={check.way}
          onPick={check.onWay}
          disabled={busy}
        />
      )}
      {check.problem ? <FormNote tone="error">{check.problem}</FormNote> : null}
    </Dialog>
  );
}
