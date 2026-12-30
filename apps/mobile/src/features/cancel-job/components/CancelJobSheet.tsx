// "Why was the job canceled?" (design job-flow, Cancel job / Reason prompt; Error and Offline
// from states-job-flow). The choice and note live only while this sheet is open: it
// is keyed by job, so a new sheet starts empty. Rules in ../cancel.ts and ../hooks/use-cancel-job.
import { Button, GroupCard, Input, ListRow, StateCard } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useSignedIn } from "../../auth";
import { BottomSheet, NoteRow } from "../../shell";
import {
  CANCEL_NOTE_MAX,
  CANCEL_REASONS,
  type CancelChoice,
  type CancelJob,
  cancelHint,
  cancelSheetStart,
} from "../cancel";
import type { CancelCard, CancelView } from "../hooks/use-cancel-job";

function Card({
  card,
  sending,
  onAgain,
  onClose,
}: {
  card: CancelCard;
  sending: boolean;
  onAgain: () => void;
  onClose: () => void;
}) {
  if (card.kind === "offline" || card.kind === "failed") {
    const offline = card.kind === "offline";
    return (
      <>
        <StateCard
          inline
          tone={offline ? "warning" : "danger"}
          title={offline ? t("board.cancel.offlineTitle") : t("board.cancel.failedTitle")}
          body={card.text}
        />
        <Button loading={sending} onPress={onAgain}>
          {offline ? t("board.cancel.checkConnection") : t("board.cancel.tryAgain")}
        </Button>
        <Button variant="tertiary" disabled={sending} onPress={onClose}>
          {t("board.cancel.keep")}
        </Button>
      </>
    );
  }
  // Already done, or the API refused: nothing to send again.
  return (
    <>
      <StateCard inline tone="neutral" title={card.text} />
      <Button onPress={onClose}>{t("board.cancel.close")}</Button>
    </>
  );
}

export function CancelJobSheet({ cancel }: { cancel: CancelView }) {
  const { job, sending, card } = cancel;
  const userId = useSignedIn()?.userId ?? "";
  return (
    <ReasonSheet
      key={job?.id ?? "closed"}
      job={job}
      hint={job && cancelHint(job, userId)}
      sending={sending}
      card={card}
      onSend={(choice, note) => void cancel.send(choice, note)}
      onAgain={() => void cancel.again()}
      onKeep={cancel.keep}
    />
  );
}

function ReasonSheet({
  job,
  hint,
  sending,
  card,
  onSend,
  onAgain,
  onKeep,
}: {
  job: CancelJob | null;
  hint: string | null;
  sending: boolean;
  card: CancelCard | null;
  onSend: (choice: CancelChoice, note: string) => void;
  onAgain: () => void;
  onKeep: () => void;
}) {
  const isNewLook = useIsNewLook();
  const [form, setForm] = useState(cancelSheetStart);
  const note = {
    label: t("board.cancel.note"),
    value: form.note,
    onChangeText: (text: string) => setForm((now) => ({ ...now, note: text })),
    maxLength: CANCEL_NOTE_MAX,
    // Free text may be personal: keep it out of keyboard prediction.
    autoCorrect: false,
    autoComplete: "off",
  } as const;
  return (
    // While a cancel is on its way it can't be undone: Keep, the backdrop and back wait for it.
    <BottomSheet
      isOpen={job !== null}
      isBusy={sending}
      title={t("board.cancel.title")}
      line={card ? null : hint}
      closeLabel={t("board.cancel.keep")}
      onClose={onKeep}
    >
      {card ? (
        <Card card={card} sending={sending} onAgain={onAgain} onClose={onKeep} />
      ) : (
        <>
          <GroupCard role="radiogroup" aria-label={t("board.cancel.reasonLabel")}>
            {CANCEL_REASONS.map((reason) => (
              <ListRow
                key={reason.value}
                title={t(reason.label)}
                picked={reason.value === form.choice}
                disabled={sending}
                onPress={() => setForm((now) => ({ ...now, choice: reason.value }))}
              />
            ))}
          </GroupCard>
          {isNewLook ? (
            <NoteRow {...note} readOnly={sending} />
          ) : (
            <Input {...note} multiline disabled={sending} />
          )}
          <Button
            variant="destructive"
            loading={sending}
            loadingLabel={t("board.cancel.sending")}
            onPress={() => onSend(form.choice, form.note)}
          >
            {t("board.cancel.send")}
          </Button>
          <Button variant="secondary" disabled={sending} onPress={onKeep}>
            {t("board.cancel.keep")}
          </Button>
        </>
      )}
    </BottomSheet>
  );
}
