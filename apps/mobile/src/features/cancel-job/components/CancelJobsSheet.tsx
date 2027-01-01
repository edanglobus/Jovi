// "Cancel 2 jobs?" (B943): asked once for all of them, with the reasons of one job's Cancel. Those that were refused
// stay in it.
import { Button, FormNote } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { t } from "../../../i18n";
import { api } from "../../auth";
import { BottomSheet } from "../../shell";
import { cancelReason, cancelSheetStart } from "../cancel";
import { cancelAll, cancelText, type JobToCancel, notCanceledText } from "../cancel-many";
import { ReasonFields } from "./ReasonFields";

export function CancelJobsSheet({
  businessId,
  jobs: chosen,
  onClose,
  onLeft,
  onCanceled,
}: {
  businessId: string;
  jobs: readonly JobToCancel[];
  onClose: () => void;
  /** Some are not canceled: these are still chosen. */
  onLeft: (ids: readonly string[]) => void;
  /** None is left to cancel: what to say on the page. */
  onCanceled: (text: string) => void;
}) {
  const client = useQueryClient();
  const [jobs, setJobs] = useState(chosen);
  const [form, setForm] = useState(cancelSheetStart);
  const [hasFailed, setHasFailed] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const inFlight = useRef(false);
  const count = jobs.length;
  const send = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsSending(true);
    setHasFailed(false);
    const answer = await cancelAll(
      api.call,
      businessId,
      jobs,
      cancelReason(form.choice, form.note),
    );
    inFlight.current = false;
    setIsSending(false);
    void client.invalidateQueries();
    if (answer.failed.length === 0) return onCanceled(cancelText(answer));
    onLeft(answer.failed.map(({ id }) => id));
    setJobs(answer.failed);
    setHasFailed(true);
  };
  return (
    <BottomSheet
      title={t("board.cancelMany.title", { count })}
      line={t("board.cancelMany.line", { count })}
      closeLabel={t("board.cancelMany.keep", { count })}
      isBusy={isSending}
      onClose={onClose}
    >
      {hasFailed ? (
        <FormNote announce tone="error">
          {notCanceledText(jobs)}
        </FormNote>
      ) : null}
      <ReasonFields form={form} onChange={setForm} disabled={isSending} />
      <Button
        variant="destructive"
        loading={isSending}
        loadingLabel={t("board.cancel.sending")}
        onPress={() => void send()}
      >
        {t("board.cancelMany.send", { count })}
      </Button>
      <Button variant="secondary" disabled={isSending} onPress={onClose}>
        {t("board.cancelMany.keep", { count })}
      </Button>
    </BottomSheet>
  );
}
