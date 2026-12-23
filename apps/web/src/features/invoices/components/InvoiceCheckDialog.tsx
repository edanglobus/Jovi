import { type PaymentMethod, paymentMethods } from "@jovi/shared";
import { Button, ChoiceChips, Dialog, FormNote } from "@jovi/ui/web";
import { t } from "../../../i18n";
import type { InvoiceActions } from "../hooks/use-invoice-actions";
import { moneyText } from "../invoices";

/** The check before an invoice is sent, marked paid or unpaid again (B336). */
export function InvoiceCheckDialog({ check }: { check: NonNullable<InvoiceActions["check"]> }) {
  const { kind, invoice, busy } = check;
  const names = { number: invoice.number, total: moneyText(invoice.totalCents) };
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
      {kind === "pay" ? (
        <ChoiceChips<PaymentMethod>
          label={t("invoices.howPaid")}
          choices={paymentMethods.map((value) => ({ value, label: t(`jobs.payment.${value}`) }))}
          picked={check.way}
          onPick={check.onWay}
          disabled={busy}
        />
      ) : null}
      {check.problem ? <FormNote tone="error">{check.problem}</FormNote> : null}
    </Dialog>
  );
}
