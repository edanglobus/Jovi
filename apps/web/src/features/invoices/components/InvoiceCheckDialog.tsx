import type { Invoice, SendWay } from "@jovi/shared";
import { AnswerTiles, Button, Dialog, FormNote } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { centsText, payWays } from "../../ui";
import type { InvoiceActions } from "../hooks/use-invoice-actions";

type Check = Omit<NonNullable<InvoiceActions["check"]>, "invoice" | "hasUnsaved"> & {
  invoice: Pick<Invoice, "number" | "totalCents">;
  /** Typed text goes with the draft. */
  hasUnsaved?: boolean;
};

/** "Cancel" and "Confirm", but on a cancel or a delete, where "Cancel" would mean two things (B591). */
const BUTTONS = {
  cancel: { keep: "invoices.check.keepInvoice", go: "invoices.cancelInvoice" },
  delete: { keep: "invoices.check.keepDraft", go: "invoices.deleteDraft" },
} as const;

/** The check before an invoice is sent, marked paid or unpaid again (B336), canceled or deleted (B591). */
export function InvoiceCheckDialog({ check }: { check: Check }) {
  const { kind, invoice, busy } = check;
  const names = { number: invoice.number, total: centsText(invoice.totalCents) };
  const isGoing = kind === "cancel" || kind === "delete";
  const { keep, go } = isGoing
    ? BUTTONS[kind]
    : ({ keep: "invoices.cancel", go: "invoices.confirm" } as const);
  return (
    <Dialog
      role="alertdialog"
      open
      onOpenChange={(open) => {
        if (!open) check.onCancel();
      }}
      title={t(`invoices.check.${kind}`, names)}
      description={t(
        kind === "delete" && check.hasUnsaved
          ? "invoices.check.deleteUnsavedBody"
          : `invoices.check.${kind}Body`,
      )}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={check.onCancel}>
            {t(keep)}
          </Button>
          <Button
            variant={isGoing ? "destructive" : "primary"}
            disabled={!check.canConfirm}
            onClick={check.onConfirm}
          >
            {t(go)}
          </Button>
        </>
      }
    >
      {kind === "undo" || isGoing ? null : (
        <AnswerTiles<SendWay>
          field
          label={t("invoices.howPaid")}
          answers={
            kind === "send"
              ? [...payWays(), { id: "not_paid", label: t("invoices.notPaidYet") }]
              : payWays()
          }
          picked={check.way}
          onAnswer={check.onWay}
          disabled={busy}
        />
      )}
      {check.problem ? <FormNote tone="error">{check.problem}</FormNote> : null}
    </Dialog>
  );
}
