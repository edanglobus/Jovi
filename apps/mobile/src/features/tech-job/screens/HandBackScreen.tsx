// Give job back (B115): the Reason prompt (design job-flow, Cancel job / Reason prompt) and its
// states (design states-job-flow: Empty, Loading, Error, Offline, Long content), with words for a
// hand-back. What shows and what is sent is decided in ../hand-back.ts.
import { Button, GroupCard, Input, ListRow, SheetPage } from "@jovi/ui";
import { type ComponentProps, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { NoteRow, OverPageSheet, ReadNote } from "../../shell";
import { HAND_BACK_REASONS, type HandBackChoice, noteMaxLength } from "../hand-back";
import { useHandBack } from "../hooks/use-hand-back";

export function HandBackScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { give, keep, sending, outcome, clearOutcome } = useHandBack(businessId, jobId);
  const { top, bottom } = useSafeAreaInsets();
  const isNewLook = useIsNewLook();
  const [choice, setChoice] = useState<HandBackChoice | null>(null);
  const [note, setNote] = useState("");
  const send = () => void give(choice, note);
  const pick = (value: HandBackChoice) => {
    setChoice(value);
    if (outcome?.kind === "empty" || outcome?.kind === "needs_note") clearOutcome();
  };

  const answers = (
    <>
      <Answer outcome={outcome} sending={sending} />
      <Actions
        outcome={outcome}
        sending={sending}
        canSend={choice !== null}
        onSend={send}
        onKeep={keep}
      />
    </>
  );
  const reasons = HAND_BACK_REASONS.map(({ value, label }) => (
    <ListRow key={value} title={t(label)} picked={choice === value} onPress={() => pick(value)} />
  ));
  const why = {
    label: t("techJob.handBack.note"),
    value: note,
    onChangeText: setNote,
    maxLength: noteMaxLength(choice),
    ...(outcome?.kind === "needs_note" && { error: t("techJob.handBack.noteNeeded") }),
  };
  if (isNewLook) {
    return (
      <OverPageSheet
        title={t("techJob.handBack.title")}
        line={t("techJob.handBack.who")}
        closeLabel={t("techJob.handBack.keep")}
        isBusy={sending}
        onClose={keep}
        footer={answers}
      >
        <GroupCard role="radiogroup" aria-label={t("techJob.handBack.reasons")}>
          {reasons}
        </GroupCard>
        <NoteRow {...why} readOnly={sending} />
      </OverPageSheet>
    );
  }
  return (
    <SheetPage
      title={t("techJob.handBack.heading")}
      topInset={top}
      bottomInset={bottom}
      footer={answers}
    >
      <GroupCard
        role="radiogroup"
        aria-label={t("techJob.handBack.reasons")}
        title={t("techJob.handBack.title")}
        line={t("techJob.handBack.who")}
      >
        {reasons}
      </GroupCard>
      <Input {...why} multiline disabled={sending} />
    </SheetPage>
  );
}

type Outcome = ReturnType<typeof useHandBack>["outcome"];

/** Error and Offline offer to send again (same key); otherwise give back, then Keep the job. */
function Actions({
  outcome,
  sending,
  canSend,
  onSend,
  onKeep,
}: {
  outcome: Outcome;
  sending: boolean;
  canSend: boolean;
  onSend: () => void;
  onKeep: () => void;
}) {
  const isNewLook = useIsNewLook();
  const again =
    outcome?.kind === "failed"
      ? t("techJob.retry")
      : outcome?.kind === "offline"
        ? t("techJob.handBack.checkConnection")
        : null;
  return (
    <>
      {again ? (
        <Button loading={sending} loadingLabel={t("working.sending")} onPress={onSend}>
          {again}
        </Button>
      ) : (
        // The job goes to another tech: nothing is lost, so the new look has it blue.
        <Button
          variant={isNewLook ? "primary" : "destructive"}
          loading={sending}
          disabled={!canSend && outcome?.kind === "empty"}
          onPress={onSend}
        >
          {t("techJob.handBack.give")}
        </Button>
      )}
      <Button variant="secondary" disabled={sending} onPress={onKeep}>
        {t("techJob.handBack.keep")}
      </Button>
    </>
  );
}

/** Both sentences in one alert. */
function AnswerNote(note: ComponentProps<typeof ReadNote>) {
  return (
    <View role="alert">
      <ReadNote {...note} />
    </View>
  );
}

/** What the last press answered, over the buttons. Only a send that failed is red. */
function Answer({ outcome, sending }: { outcome: Outcome; sending: boolean }) {
  if (sending) {
    return (
      <AnswerNote
        text={t("techJob.handBack.loading.title")}
        line={t("techJob.handBack.loading.body")}
      />
    );
  }
  switch (outcome?.kind) {
    case "empty":
      return <AnswerNote text={outcome.text} line={t("techJob.handBack.empty.body")} />;
    case "failed":
      return <AnswerNote isError text={outcome.text} line={t("techJob.handBack.error.body")} />;
    case "offline":
      return (
        <AnswerNote
          text={t("techJob.handBack.offline.title")}
          line={t("techJob.handBack.offline.body")}
        />
      );
    default:
      return null;
  }
}
