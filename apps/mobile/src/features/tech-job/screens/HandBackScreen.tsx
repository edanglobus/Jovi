// Give job back (B115): the Reason prompt (design job-flow, Cancel job / Reason prompt) and its
// states (design states-job-flow: Empty, Loading, Error, Offline, Long content), with words for a
// hand-back. What shows and what is sent is decided in ../hand-back.ts.
import { Button, GroupCard, Input, ListRow, SheetPage } from "@jovi/ui";
import { type ComponentProps, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { ReadNote } from "../../shell";
import { HAND_BACK_REASONS, type HandBackChoice, noteMaxLength } from "../hand-back";
import { useHandBack } from "../hooks/use-hand-back";

export function HandBackScreen({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { give, keep, sending, outcome, clearOutcome } = useHandBack(businessId, jobId);
  const { top, bottom } = useSafeAreaInsets();
  const [choice, setChoice] = useState<HandBackChoice | null>(null);
  const [note, setNote] = useState("");
  const send = () => void give(choice, note);
  const pick = (value: HandBackChoice) => {
    setChoice(value);
    if (outcome?.kind === "empty" || outcome?.kind === "needs_note") clearOutcome();
  };

  return (
    <SheetPage
      title={t("techJob.handBack.heading")}
      topInset={top}
      bottomInset={bottom}
      footer={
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
      }
    >
      <GroupCard
        role="radiogroup"
        aria-label={t("techJob.handBack.reasons")}
        title={t("techJob.handBack.title")}
        line={t("techJob.handBack.who")}
      >
        {HAND_BACK_REASONS.map(({ value, label }) => (
          <ListRow
            key={value}
            title={t(label)}
            picked={choice === value}
            onPress={() => pick(value)}
          />
        ))}
      </GroupCard>
      <Input
        label={t("techJob.handBack.note")}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={noteMaxLength(choice)}
        disabled={sending}
        {...(outcome?.kind === "needs_note" && { error: t("techJob.handBack.noteNeeded") })}
      />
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
  const again =
    outcome?.kind === "failed"
      ? t("techJob.retry")
      : outcome?.kind === "offline"
        ? t("techJob.handBack.checkConnection")
        : null;
  return (
    <>
      {again ? (
        <Button loading={sending} onPress={onSend}>
          {again}
        </Button>
      ) : (
        <Button
          variant="destructive"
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

/** Both sentences in one alert: `ReadNote` reads out only the first by itself. */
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
