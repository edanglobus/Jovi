// Close the job on one page (design/v4/ux-review/phone-close-job.png, B353), or why the customer
// canceled (F4), in a sheet with its one button under it.
import { type Cents, formatMoney, MAX_NEXT_TIME_NOTE, missingForClose } from "@jovi/shared";
import { Button, Dialog, FormNote, GroupCard, Input, SheetPage } from "@jovi/ui";
import { errorMessage, t } from "../../../i18n";
import { useLockedSheetInsets } from "../../shell";
import { customerPays, emailProblem, isQuote } from "../close-form";
import type { ClosePage } from "../hooks/use-close-page";
import type { CloseMode } from "../routes";
import { PhotoRow, photoWaitsNote } from "./ClosePhoto";
import { PaidCard } from "./PaidCard";
import { PartsRow } from "./PartsRow";
import { SplitCard } from "./SplitCard";
import { TaxRow } from "./TaxRow";

export function CloseForm({
  page,
  mode,
  businessName,
  onBack,
}: {
  page: ClosePage;
  mode: CloseMode;
  /** For a person in several businesses (B436); null: they know which. */
  businessName: string | null;
  onBack: () => void;
}) {
  const insets = useLockedSheetInsets();
  const isCanceled = mode === "canceled";
  const { number, customerName } = page;
  const which = [customerName, number === null ? null : `#${number}`, businessName]
    .filter(Boolean)
    .join(", ");
  return (
    <>
      <SheetPage
        title={t(isCanceled ? "close.canceledTitle" : "close.title")}
        {...(which && { subtitle: which })}
        action={{ label: t("close.cancel"), onPress: onBack, disabled: page.sending }}
        footer={<Footer page={page} isCanceled={isCanceled} onBack={onBack} />}
        {...insets}
      >
        {isCanceled ? <Reason page={page} /> : <Done page={page} />}
      </SheetPage>
      <Dialog
        visible={page.asksConfirm}
        title={t("close.partsConfirmTitle")}
        body={t("close.partsConfirmBody")}
        main={{ label: t("close.partsConfirmYes"), onPress: () => page.onConfirm(true) }}
        second={{ label: t("close.cancel"), onPress: () => page.onConfirm(false) }}
        onClose={() => page.onConfirm(false)}
      />
    </>
  );
}

function Done({ page }: { page: ClosePage }) {
  const { filled, form, setForm, sending, preview, priceTold } = page;
  const waits = photoWaitsNote(page);
  return (
    <>
      <PaidCard
        form={form}
        amountText={filled.amountText}
        isTold={isQuote(filled, priceTold)}
        techName={page.techName}
        asksWho={page.asksWhoPaid}
        disabled={sending}
        onChange={setForm}
      />
      <SplitCard view={preview.view} techName={page.techName} onRetry={preview.retry} />
      <GroupCard>
        <TaxRow page={page} />
        <PartsRow page={page} />
        <PhotoRow page={page} />
      </GroupCard>
      {waits ? <FormNote>{waits}</FormNote> : null}
      <NextTime page={page} />
      {page.techName ? null : <Email page={page} />}
    </>
  );
}

/** What the next visit needs to know (B866). */
function NextTime({ page }: { page: ClosePage }) {
  const { form, setForm, sending, customerName: name } = page;
  return (
    <Input
      label={t("close.nextTime.label")}
      hint={name ? t("close.nextTime.hint", { name }) : t("close.nextTime.hintNoName")}
      value={form.nextTime}
      onChangeText={(nextTime) => setForm({ ...form, nextTime })}
      placeholder={t("close.nextTime.placeholder")}
      maxLength={MAX_NEXT_TIME_NOTE}
      multiline
      disabled={sending}
    />
  );
}

/** N.3: for the receipt and review request (B133). An owner sets it on the customer, as on the web. */
function Email({ page }: { page: ClosePage }) {
  const { form, setForm, sending } = page;
  return (
    <Input
      label={t("close.email.label")}
      hint={t("close.email.hint")}
      value={form.email}
      onChangeText={(email) => setForm({ ...form, email })}
      placeholder={t("close.email.placeholder")}
      {...(emailProblem(form.email) && { error: t("newJob.problem.emailInvalid") })}
      disabled={sending}
      keyboardType="email-address"
      textContentType="emailAddress"
      autoComplete="email"
      autoCapitalize="none"
      autoCorrect={false}
      maxLength={254}
      ltr
    />
  );
}

function Reason({ page }: { page: ClosePage }) {
  return (
    <Input
      label={t("close.reason")}
      value={page.reason}
      onChangeText={page.setReason}
      maxLength={300}
      multiline
      disabled={page.sending}
      {...(page.reasonNeeded && { error: t("close.reasonNeeded") })}
    />
  );
}

function Footer({
  page,
  isCanceled,
  onBack,
}: {
  page: ClosePage;
  isCanceled: boolean;
  onBack: () => void;
}) {
  const problem = problemOf(page);
  const { filled } = page;
  const amount = formatMoney(customerPays(filled) as Cents);
  const label = filled.amountText ? t("close.sendAmount", { amount }) : t("close.send");
  const missing = isCanceled ? null : missingForClose({ ...filled, amount: filled.amountText });
  return (
    <>
      {problem ? (
        <FormNote tone="error" align="center">
          {problem}
        </FormNote>
      ) : missing ? (
        <FormNote align="center">{t(`close.missing.${missing}`)}</FormNote>
      ) : null}
      {page.outcome?.kind === "changed" ? (
        <Button variant="secondary" onPress={onBack}>
          {t("close.backToJob")}
        </Button>
      ) : (
        <Button
          icon="check"
          loading={page.sending}
          loadingLabel={t(isCanceled ? "close.sendingCanceled" : "close.sending")}
          disabled={!page.canSend}
          onPress={page.onClose}
        >
          {isCanceled ? t("close.sendCanceled") : label}
        </Button>
      )}
    </>
  );
}

function problemOf({ outcome, partWaits, techName }: ClosePage): string | null {
  if (partWaits) return t("close.partWaits");
  if (outcome?.kind === "changed") return t(techName ? "close.owner.changed" : "close.changed");
  if (outcome?.kind === "offline") return t("close.offline");
  return outcome?.kind === "failed" ? errorMessage(outcome.error) : null;
}
