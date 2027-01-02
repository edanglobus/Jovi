// Close the job in the side panel (B321, design/v4/side-panel/web-close-job.png): what the customer
// paid and how, who has the money, parts, a photo, and the split the API works out from them.
import { MAX_NEXT_TIME_NOTE, missingForClose } from "@jovi/shared";
import {
  AnswerTiles,
  Button,
  DrawerFields,
  DrawerRow,
  DrawerSection,
  FormNote,
  Input,
  RowButton,
  Segmented,
  Textarea,
  TextLink,
} from "@jovi/ui/web";
import { useRef } from "react";
import { t } from "../../../i18n";
import { Banner, FooterLine, OffReason } from "../../ui";
import { laterHint, payAnswers, priceMissing, sendLabel } from "../close";
import type { CloseJobView } from "../hooks/use-close-job";
import { CloseSplit, CustomerPart } from "./CloseSplit";
import { PartsEditor } from "./PartsEditor";
import { SourceRow } from "./SourcePart";
import { TWO } from "./two-fields";

export function CloseJobForm({ close }: { close: CloseJobView }) {
  const { draft, customerName: name } = close;
  if (!draft) return null;
  const off = close.sending;
  return (
    <>
      <DrawerSection>
        <DrawerFields>
          <div style={TWO}>
            <Input
              label={t("jobs.close.paid")}
              start="$"
              inputMode="decimal"
              autoComplete="off"
              value={draft.amount}
              onChange={(event) => close.onAmount(event.target.value)}
              disabled={off}
              {...(close.sameAsQuote && { hint: t("jobs.close.sameAsQuote") })}
              error={close.invalid ? t("jobs.close.amountInvalid") : undefined}
            />
            <Input
              label={t("jobs.close.fee")}
              hint={t("jobs.close.feeHint")}
              start="$"
              inputMode="decimal"
              autoComplete="off"
              value={draft.fee}
              onChange={(event) => close.onFee(event.target.value)}
              disabled={off}
              error={close.feeInvalid ? t("jobs.close.amountInvalid") : undefined}
            />
          </div>
          <Input
            label={t("priced.tax")}
            inputMode="decimal"
            autoComplete="off"
            placeholder={t("priced.noTax")}
            hint={t(close.rateUnread ? "jobs.close.taxUnread" : "newJob.tax.hint")}
            value={draft.tax}
            onChange={(event) => close.onTax(event.target.value)}
            disabled={off}
            error={close.taxInvalid ? t("priced.problem.tax") : undefined}
          />
          <AnswerTiles
            field
            label={t("jobs.close.how")}
            answers={payAnswers()}
            picked={close.how}
            onAnswer={close.onHow}
            disabled={off}
          />
          {draft.notPaid ? (
            <FormNote>{laterHint(draft, close.asksWhoPaid ? close.techName : null)}</FormNote>
          ) : null}
          {draft.paymentMethod !== null && close.asksWhoPaid ? (
            <Segmented
              field
              label={t("jobs.close.who")}
              options={[
                { value: "tech", label: t("jobs.close.hasIt", { name: close.techName }) },
                { value: "business", label: t("jobs.close.hasIt", { name: close.businessName }) },
              ]}
              value={draft.paidTo}
              onValueChange={close.onPaidTo}
              disabled={off}
            />
          ) : null}
        </DrawerFields>
      </DrawerSection>
      <DrawerSection>
        <PartsEditor close={close} draft={draft} />
        <PhotoRow close={close} />
        {close.sourceJob ? (
          <SourceRow key={close.sourceJob.id} job={close.sourceJob} hasIcon disabled={off} />
        ) : null}
      </DrawerSection>
      <DrawerSection>
        <Textarea
          label={t("jobs.close.nextTime")}
          hint={
            name ? t("jobs.close.nextTime.hint", { name }) : t("jobs.close.nextTime.hintNoName")
          }
          placeholder={t("jobs.close.nextTime.placeholder")}
          rows={2}
          maxLength={MAX_NEXT_TIME_NOTE}
          value={draft.nextTime}
          onChange={(event) => close.onNextTime(event.target.value)}
          disabled={off}
        />
      </DrawerSection>
      <CustomerPart close={close} draft={draft} />
      {close.splitShows && !draft.notPaid ? <CloseSplit close={close} /> : null}
    </>
  );
}

function PhotoRow({ close }: { close: CloseJobView }) {
  const input = useRef<HTMLInputElement>(null);
  const { photo, preparing, unread } = close.photo;
  const words = preparing
    ? t("jobs.close.photoWorking")
    : (photo?.name ?? t("jobs.close.optional"));
  const off = close.sending || preparing;
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label={t("jobs.close.photo")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) close.onPhoto(file);
          // The same file can be picked again.
          event.target.value = "";
        }}
      />
      <DrawerRow
        icon="camera"
        title={t("jobs.close.photo")}
        line={words}
        end={
          <>
            {/* Once the API has it there is no way to take it off the job, only a newer one. */}
            {photo && !photo.sent ? (
              <TextLink onClick={close.onRemovePhoto} disabled={off}>
                {t("jobs.close.remove")}
              </TextLink>
            ) : null}
            <RowButton
              icon={photo ? "pencil" : "plus"}
              onClick={() => input.current?.click()}
              disabled={off}
            >
              {t(photo ? "jobs.close.photoChange" : "jobs.close.add")}
            </RowButton>
          </>
        }
      />
      {unread ? <FormNote tone="error">{t("jobs.close.photoUnread")}</FormNote> : null}
    </>
  );
}

/** Without a price it can still close, as not paid (B933). */
const WITH_NOT_PAID = {
  price: "priceOrNotPaid",
  how: "how",
  priceAndHow: "allOrNotPaid",
} as const;

export function CloseJobFooter({ close }: { close: CloseJobView }) {
  const { changed, failed, sending, draft } = close;
  if (!draft) return null;
  const missing = missingForClose(draft);
  return (
    <>
      {changed ? (
        <FooterLine>
          <Banner type="warning" title={changed} body={close.newTech ?? ""} />
        </FooterLine>
      ) : failed ? (
        <FooterLine>
          <Banner
            type="error"
            title={failed.title}
            body={failed.body}
            {...(failed.retry && {
              action: { label: t("jobs.close.tryAgain"), onPress: close.onRetry },
            })}
          />
        </FooterLine>
      ) : missing ? (
        <OffReason>{t(`jobs.close.missing.${WITH_NOT_PAID[missing]}`)}</OffReason>
      ) : priceMissing(draft) ? (
        <OffReason>{t("jobs.close.missing.price")}</OffReason>
      ) : null}
      <Button variant="secondary" size="sm" onClick={close.onBack} disabled={sending}>
        {t(changed ? "jobs.close.back" : "jobs.close.cancel")}
      </Button>
      <Button
        size="sm"
        icon="check"
        onClick={close.onSend}
        disabled={!close.canSend}
        loading={sending}
        loadingLabel={t("working.closing")}
      >
        {sendLabel(draft)}
      </Button>
    </>
  );
}
