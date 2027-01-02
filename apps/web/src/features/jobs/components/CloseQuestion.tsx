// "How did Omar pay $130?" over the panel (B905, design/v4/servlex-look/9-tech.webp): closing a job the owner
// did themselves asks one thing, and the answer closes it. All else a close can say is behind the rows, in the
// form of today, so nothing is saved in two ways.
import { closeAskTitle } from "@jovi/shared";
import {
  AnswerTiles,
  Button,
  Dialog,
  DrawerRow,
  openDrawer,
  RowButton,
  TextLink,
} from "@jovi/ui/web";
import { t } from "../../../i18n";
import { Banner } from "../../ui";
import { howOf, partsRow, payAnswers } from "../close";
import type { CloseJobView } from "../hooks/use-close-job";
import { SourceRow } from "./SourcePart";

export function CloseQuestion({ close }: { close: CloseJobView }) {
  const { question, draft, changed, failed, sending } = close;
  if (!question || !draft) return null;
  const parts = partsRow(draft.parts, close.techName);
  const going = sending ? howOf(draft) : null;
  return (
    <Dialog
      open
      // Close the job, which opened it, goes away with the answer.
      returnTo={openDrawer}
      title={closeAskTitle(close.customerName, question.paysCents, t)}
      description={t("close.ask.allYours")}
      onOpenChange={(open) => {
        if (!open) close.onBack();
      }}
      // A way out to press. Of a job that changed it is the only one that goes on.
      footer={
        <Button variant="tertiary" disabled={sending} onClick={close.onBack}>
          {t(changed ? "jobs.close.back" : "jobs.close.cancel")}
        </Button>
      }
    >
      {changed ? (
        <Banner type="warning" title={changed} body={close.newTech ?? ""} />
      ) : failed ? (
        <Banner
          type="error"
          title={failed.title}
          body={failed.body}
          {...(failed.retry && {
            action: { label: t("jobs.close.tryAgain"), onPress: close.onRetry },
          })}
        />
      ) : null}
      <AnswerTiles
        label={t("jobs.close.how")}
        answers={payAnswers()}
        onAnswer={close.onPay}
        disabled={question.isOff}
        working={going && { id: going, label: t("working.closing") }}
      />
      <div>
        <DrawerRow
          title={t("close.ask.partsUsed")}
          line={parts.line}
          end={
            <RowButton
              icon={draft.parts.length > 0 ? "pencil" : "plus"}
              disabled={sending}
              aria-label={t("close.ask.partsUsed")}
              onClick={() => close.onFull(true)}
            >
              {t(draft.parts.length > 0 ? "jobs.close.edit" : "jobs.close.add")}
            </RowButton>
          }
        />
        {close.sourceJob ? (
          <SourceRow key={close.sourceJob.id} job={close.sourceJob} disabled={sending} />
        ) : null}
        <DrawerRow
          title={t("jobs.close.photoOrNote")}
          line={t("jobs.close.optional")}
          end={
            <RowButton
              icon="plus"
              disabled={sending}
              aria-label={t("jobs.close.photoOrNote")}
              onClick={() => close.onFull(false)}
            >
              {t("jobs.close.add")}
            </RowButton>
          }
        />
      </div>
      <TextLink disabled={sending} onClick={() => close.onFull(false)}>
        {t("close.ask.different")}
      </TextLink>
    </Dialog>
  );
}
