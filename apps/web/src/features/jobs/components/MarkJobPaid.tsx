// "How did Omar pay $130?" for a job closed as not paid (B933, B957: picture 36): the price it closed with is in
// the question, and its field opens only when the amount was different or there was none.
import { closeAskTitle, firstNameOf } from "@jovi/shared";
import {
  AnswerTiles,
  Button,
  Dialog,
  FormNote,
  Input,
  openDrawer,
  Segmented,
  TextLink,
} from "@jovi/ui/web";
import { useState } from "react";
import { t } from "../../../i18n";
import { centsText, payWays } from "../../ui";
import { amountInvalid, START_CLOSE } from "../close";
import type { MarkJobPaidView } from "../hooks/use-mark-job-paid";
import { PartsConfirmDialog } from "./PartsConfirmDialog";

type Form = NonNullable<MarkJobPaidView["form"]>;

/** With the tax the price is not all that is paid, so the two stand apart. */
const totalHint = ({ totalCents, job }: Form) =>
  totalCents !== null && job.notPaid.taxBasisPoints
    ? t("jobs.markPaid.withTax", { total: centsText(totalCents) })
    : undefined;

const titleOf = ({ job, totalCents }: Form, isAmountOpen: boolean) => {
  if (!isAmountOpen && totalCents !== null) return closeAskTitle(job.customerName, totalCents, t);
  return job.customerName
    ? t("jobs.markPaid.title", { name: firstNameOf(job.customerName) })
    : t("invoices.howPaid");
};

/** The button says what it will do, or what is missing. */
const buttonWords = ({ draft, totalCents }: Form) => {
  if (draft.paymentMethod === null && totalCents !== null) return t("jobs.markPaid.pick");
  return totalCents === null
    ? t("jobs.button.markPaid")
    : t("jobs.markPaid.send", { amount: centsText(totalCents) });
};

type Props = { form: Form | null; returnTo?: (() => HTMLElement | null) | null };

/** Each job starts with its amount closed. */
export const MarkJobPaid = ({ form, ...props }: Props) =>
  form && <PaidWindow key={form.job.id} form={form} {...props} />;

function PaidWindow({ form, returnTo = openDrawer }: Props & { form: Form }) {
  const [isDifferent, setIsDifferent] = useState(false);
  const { draft, busy } = form;
  const hint = totalHint(form);
  const isInvalid = amountInvalid({ ...START_CLOSE, amount: draft.amount });
  const isAmountOpen = isDifferent || form.job.notPaid.amountCents === null;
  return (
    <>
      <Dialog
        open
        {...(returnTo && { returnTo })}
        title={titleOf(form, isAmountOpen)}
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
              {buttonWords(form)}
            </Button>
          </>
        }
      >
        {isAmountOpen ? (
          <Input
            label={t("jobs.close.paid")}
            start="$"
            inputMode="decimal"
            autoComplete="off"
            // They pressed for it, or nothing else can be answered first.
            // biome-ignore lint/a11y/noAutofocus: the field takes the place of the link that had the focus
            autoFocus
            value={draft.amount}
            onChange={(event) => form.onAmount(event.target.value)}
            disabled={busy}
            {...(hint && { hint })}
            error={isInvalid ? t("jobs.close.amountInvalid") : undefined}
          />
        ) : null}
        <AnswerTiles
          label={t("jobs.close.how")}
          answers={payWays()}
          picked={draft.paymentMethod}
          onAnswer={form.onMethod}
          disabled={busy}
        />
        {isAmountOpen ? null : (
          <div>
            <TextLink disabled={busy} onClick={() => setIsDifferent(true)}>
              {t("close.ask.different")}
            </TextLink>
          </div>
        )}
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
        {form.problem ? <FormNote tone="error">{form.problem}</FormNote> : null}
        {!form.problem && form.missing && form.missing !== "how" ? (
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
