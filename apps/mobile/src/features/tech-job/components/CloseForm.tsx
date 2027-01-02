// Close the job on one page (design/v4/ux-review/phone-close-job.png, B353), or why the customer
// canceled (F4), in a sheet with its one button under it.
import { type Cents, formatMoney, MAX_NEXT_TIME_NOTE, missingForClose } from "@jovi/shared";
import { Button, Card, FormNote, GroupCard, Input, MoneyLines, SheetPage } from "@jovi/ui";
import { errorMessage, t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { SourceRow } from "../../job-source";
import { moneyText } from "../../job-words";
import { useCloseInsets } from "../../shell";
import {
  customerPays,
  emailProblem,
  type CloseForm as Filled,
  isQuote,
  priceMissing,
} from "../close-form";
import { customerCard } from "../close-preview";
import type { ClosePage } from "../hooks/use-close-page";
import { notPaidHint, type WhoseJob } from "../not-paid";
import type { CloseMode } from "../routes";
import { PhotoRow, photoWaitsNote } from "./ClosePhoto";
import { FeeRow } from "./FeeRow";
import { PaidCard } from "./PaidCard";
import { PaidPart } from "./PaidPart";
import { PartsConfirm } from "./PartsConfirm";
import { PartsRow } from "./PartsRow";
import { SplitCard } from "./SplitCard";
import { TaxRow } from "./TaxRow";

export function CloseForm({
  page,
  mode,
  businessName,
  whose,
  onBack,
}: {
  page: ClosePage;
  mode: CloseMode;
  /** For a person in several businesses (B436); null: they know which. */
  businessName: string | null;
  whose: WhoseJob;
  onBack: () => void;
}) {
  const insets = useCloseInsets();
  const isCanceled = mode === "canceled";
  const { number, customerName } = page;
  // No more theirs to close: nothing of the customer stays on the page (8.6).
  const isChanged = page.outcome?.kind === "changed";
  const which = [customerName, number === null ? null : `#${number}`, businessName]
    .filter(Boolean)
    .join(", ");
  return (
    <>
      <SheetPage
        title={t(isCanceled ? "close.canceledTitle" : "close.title")}
        {...(which && !isChanged && { subtitle: which })}
        action={{ label: t("close.cancel"), onPress: onBack, disabled: page.sending }}
        footer={<Footer page={page} isCanceled={isCanceled} onBack={onBack} />}
        {...insets}
      >
        {isChanged ? null : isCanceled ? (
          <Reason page={page} />
        ) : (
          <Done page={page} whose={whose} />
        )}
      </SheetPage>
      <PartsConfirm page={page} />
    </>
  );
}

function Done({ page, whose }: { page: ClosePage; whose: WhoseJob }) {
  const { filled, form, setForm, sending, preview, priceTold } = page;
  const waits = photoWaitsNote(page);
  const Paid = useIsNewLook() ? PaidPart : PaidCard;
  const isTold = isQuote(filled, priceTold);
  const customerLines = customerCard(filled, page);
  return (
    <>
      <Paid
        form={form}
        amountText={filled.amountText}
        isTold={isTold}
        told={isTold || priceTold === null ? null : moneyText(priceTold)}
        techName={page.techName}
        asksWho={page.asksWhoPaid}
        notPaidHint={notPaidHint(filled.amountText !== "", whose)}
        disabled={sending}
        onChange={setForm}
      />
      {customerLines ? (
        <Card aria-live="polite">
          <MoneyLines lines={customerLines} />
        </Card>
      ) : null}
      <SplitCard
        view={preview.view}
        techName={page.techName}
        onRetry={preview.retry}
        {...(customerLines && { title: whoSees(whose) })}
      />
      <GroupCard>
        <TaxRow page={page} />
        <FeeRow page={page} />
        <PartsRow page={page} />
        <PhotoRow page={page} />
        {page.source ? (
          <SourceRow source={page.source} empty={t("close.optional")} hasIcon disabled={sending} />
        ) : null}
      </GroupCard>
      {waits ? <FormNote>{waits}</FormNote> : null}
      <NextTime page={page} />
      {page.techName ? null : <Email page={page} />}
    </>
  );
}

/** Over what the customer never sees: the cost of the parts and who keeps what. */
const whoSees = (whose: WhoseJob): string =>
  whose.kind === "tech"
    ? t("close.seenBy.tech", { name: whose.name })
    : t(`close.seenBy.${whose.kind}`);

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
      isCard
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
      isCard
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
      isCard
      disabled={page.sending}
      {...(page.reasonNeeded && { error: t("close.reasonNeeded") })}
    />
  );
}

/** What is still to fill in. With no price, Not paid yet is the other way to close. */
function missingLine(form: Filled): string | null {
  if (priceMissing(form)) return t("close.missing.price");
  const missing = missingForClose({ ...form, amount: form.amountText });
  if (missing === null) return null;
  return missing === "price" || missing === "priceAndHow"
    ? t(`close.missing.orNotPaid.${missing}`)
    : t(`close.missing.${missing}`);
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
  const isNewLook = useIsNewLook();
  const { filled } = page;
  const amount = formatMoney(customerPays(filled) as Cents);
  const label = filled.notPaid
    ? t("close.sendNotPaid")
    : filled.amountText !== ""
      ? t("close.sendAmount", { amount })
      : t("close.send");
  const missing = isCanceled ? null : missingLine(filled);
  return (
    <>
      {problem ? (
        <FormNote tone="error" align="center">
          {problem}
        </FormNote>
      ) : missing ? (
        <FormNote align="center">{missing}</FormNote>
      ) : null}
      {page.outcome?.kind === "changed" ? (
        <Button variant="secondary" onPress={onBack}>
          {t("close.backToJob")}
        </Button>
      ) : (
        <Button
          {...(!isNewLook && { icon: "check" as const })}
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
