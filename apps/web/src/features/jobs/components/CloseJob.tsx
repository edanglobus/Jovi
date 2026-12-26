// Close the job in the side panel (B321, design/v4/side-panel/web-close-job.png): what the customer
// paid and how, who has the money, parts, a photo, and the split the API works out from them.
import {
  Button,
  DrawerFields,
  DrawerRow,
  DrawerSection,
  FormNote,
  Input,
  Segmented,
  TextLink,
} from "@jovi/ui/web";
import { type ReactNode, useRef } from "react";
import { t } from "../../../i18n";
import { Banner } from "../../ui";
import { howOptions, otherOptions, sendLabel } from "../close";
import type { CloseJobView } from "../hooks/use-close-job";
import { CloseSplit } from "./CloseSplit";
import { PartsEditor } from "./PartsEditor";

export function CloseJobForm({ close }: { close: CloseJobView }) {
  const { draft } = close;
  if (!draft) return null;
  const off = close.sending;
  return (
    <>
      <DrawerSection>
        <DrawerFields>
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
          <Segmented
            field
            label={t("jobs.close.how")}
            options={howOptions()}
            value={close.how}
            onValueChange={close.onHow}
            disabled={off}
          />
          {draft.other ? (
            <Segmented
              field
              label={t("jobs.close.otherHow")}
              options={otherOptions()}
              value={draft.paymentMethod}
              onValueChange={close.onOther}
              disabled={off}
            />
          ) : null}
          {draft.paymentMethod === null ? null : (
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
          )}
        </DrawerFields>
      </DrawerSection>
      <DrawerSection>
        <PartsEditor close={close} draft={draft} />
        <PhotoRow close={close} />
      </DrawerSection>
      {close.splitShows ? <CloseSplit close={close} /> : null}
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
            <TextLink onClick={() => input.current?.click()} disabled={off}>
              {t(photo ? "jobs.close.photoChange" : "jobs.close.add")}
            </TextLink>
          </>
        }
      />
      {unread ? <FormNote tone="error">{t("jobs.close.photoUnread")}</FormNote> : null}
    </>
  );
}

/** Over the buttons, so it is in sight wherever the form is scrolled. */
const Said = ({ children }: { children: ReactNode }) => (
  <div style={{ flexBasis: "100%" }}>{children}</div>
);

export function CloseJobFooter({ close }: { close: CloseJobView }) {
  const { changed, failed, sending, draft } = close;
  if (!draft) return null;
  return (
    <>
      {changed ? (
        <Said>
          <Banner type="warning" title={changed} body={close.newTech ?? ""} />
        </Said>
      ) : failed ? (
        <Said>
          <Banner
            type="error"
            title={failed.title}
            body={failed.body}
            {...(failed.retry && {
              action: { label: t("jobs.close.tryAgain"), onPress: close.onRetry },
            })}
          />
        </Said>
      ) : null}
      {sending ? (
        <span role="status" style={{ marginInlineEnd: "auto", color: "var(--color-ink-muted)" }}>
          {t("jobs.close.sending")}
        </span>
      ) : null}
      <Button variant="secondary" size="sm" onClick={close.onBack} disabled={sending}>
        {t(changed ? "jobs.close.back" : "jobs.close.cancel")}
      </Button>
      <Button size="sm" icon="check" onClick={close.onSend} disabled={!close.canSend}>
        {sendLabel(draft)}
      </Button>
    </>
  );
}
