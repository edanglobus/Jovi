// "How did Omar pay?" for a job closed as not paid (B933): the price it closed with, how it was paid and who has
// the money, as Close the job asks them.
import { firstNameOf, paymentMethods } from "@jovi/shared";
import { Button, ChoiceChips, Dialog, FormNote, Input, openDrawer, Segmented } from "@jovi/ui/web";
import { t } from "../../../i18n";
import { centsText } from "../../ui";
import { amountInvalid, START_CLOSE } from "../close";
import type { MarkJobPaidView } from "../hooks/use-mark-job-paid";
import { PartsConfirmDialog } from "./PartsConfirmDialog";

type Form = NonNullable<MarkJobPaidView["form"]>;

/** With the tax the price is not all that is paid, so the two stand apart. */
const totalHint = ({ totalCents, job }: Form) =>
  totalCents !== null && job.notPaid.taxBasisPoints
    ? t("jobs.markPaid.withTax", { total: centsText(totalCents) })
    : undefined;

export function MarkJobPaid({
  form,
  returnTo = openDrawer,
}: {
  form: Form | null;
  returnTo?: (() => HTMLElement | null) | null;
}) {
  if (!form) return null;
  const { job, draft, busy, totalCents } = form;
  const hint = totalHint(form);
  const isInvalid = amountInvalid({ ...START_CLOSE, amount: draft.amount });
  return (
    <>
      <Dialog
        open
        {...(returnTo && { returnTo })}
        title={
          job.customerName
            ? t("jobs.markPaid.title", { name: firstNameOf(job.customerName) })
            : t("invoices.howPaid")
        }
        description={
          form.asksWhoPaid ? t("jobs.markPaid.body", { name: form.techName }) : undefined
        }
        onOpenChange={(open) => {
          if (!open) form.onCancel();
        }}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={form.onCancel}>
              {t(form.isGone ? "jobs.close.back" : "jobs.close.cancel")}
            </Button>
            <Button
              disabled={!form.canSend}
              loading={busy}
              loadingLabel={t("working.saving")}
              onClick={form.onSend}
            >
              {totalCents === null
                ? t("jobs.button.markPaid")
                : t("jobs.markPaid.send", { amount: centsText(totalCents) })}
            </Button>
          </>
        }
      >
        <Input
          label={t("jobs.close.paid")}
          start="$"
          inputMode="decimal"
          autoComplete="off"
          value={draft.amount}
          onChange={(event) => form.onAmount(event.target.value)}
          disabled={busy}
          {...(hint && { hint })}
          error={isInvalid ? t("jobs.close.amountInvalid") : undefined}
        />
        <ChoiceChips
          label={t("jobs.close.how")}
          choices={paymentMethods.map((value) => ({ value, label: t(`jobs.payment.${value}`) }))}
          picked={draft.paymentMethod}
          // Pressing the picked one again keeps it.
          onPick={(method) => method && form.onMethod(method)}
          disabled={busy}
        />
        {draft.paymentMethod !== null && form.asksWhoPaid ? (
          <Segmented
            field
            label={t("jobs.close.who")}
            options={[
              { value: "tech", label: t("jobs.close.hasIt", { name: form.techName }) },
              { value: "business", label: t("jobs.close.hasIt", { name: form.businessName }) },
            ]}
            value={draft.paidTo}
            onValueChange={form.onPaidTo}
            disabled={busy}
          />
        ) : null}
        {form.problem ? (
          <FormNote tone="error">{form.problem}</FormNote>
        ) : form.missing ? (
          <FormNote>{t(`jobs.close.missing.${form.missing}`)}</FormNote>
        ) : null}
      </Dialog>
      {form.asking ? (
        <PartsConfirmDialog
          body={t("jobs.close.partsCostMore")}
          anyway={t("jobs.markPaid.anyway")}
          disabled={!form.canSend}
          onCancel={form.onKeepForm}
          onAnyway={form.onSendAnyway}
        />
      ) : null}
    </>
  );
}
