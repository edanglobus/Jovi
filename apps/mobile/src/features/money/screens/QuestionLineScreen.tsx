// "Question a line" (B69): the tech picks what's wrong with one of their money lines and sends it
// to the owner. Thin: words and rules in ../question-line.ts, data in ../hooks/use-question-line.
// Design: design/mobile/new-technician-life-and-notifications/earnings-settle-up-dispute-a-line.png
import { type FixReason, MAX_FIX_NOTE_CHARS, tokens } from "@jovi/shared";
import { Button, ChoiceChips, GroupCard, Input, ListRow, PageFooter } from "@jovi/ui";
import { useLocalSearchParams } from "expo-router";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { BackPage, backOr, NoteRow, OverPageSheet, ReadNote } from "../../shell";
import { useQuestionLine } from "../hooks/use-question-line";
import { type QuestionScreen, questionScreen } from "../question-line";

export function QuestionLineScreen() {
  const params = useLocalSearchParams<{ businessId?: string; jobId?: string }>();
  if (!params.businessId || !params.jobId) return null;
  return <QuestionLine businessId={params.businessId} jobId={params.jobId} />;
}

function QuestionLine({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { bottom } = useSafeAreaInsets();
  const isNewLook = useIsNewLook();
  const { query, load, line, form, sending, failed, change, send } = useQuestionLine(
    businessId,
    jobId,
  );
  const shown = line && form ? questionScreen({ line, form, sending }) : null;
  const sendButton = shown && (
    <Button
      disabled={shown.send.disabled}
      loading={sending}
      loadingLabel={t("working.sending")}
      onPress={() => void send()}
    >
      {shown.send.label}
    </Button>
  );
  const note = shown &&
    form && {
      value: form.note,
      onChangeText: (text: string) => change({ note: text }),
      maxLength: MAX_FIX_NOTE_CHARS,
      error: failed ?? undefined,
    };
  const notRead = (
    <ReadNote
      text={load.text ?? ""}
      isError={load.state === "failed"}
      retry={load.retry ? { label: load.retry, onPress: () => void query.refetch() } : undefined}
    />
  );
  if (isNewLook) {
    return (
      <AskSheet
        shown={shown}
        isBusy={sending}
        note={note}
        footer={sendButton ?? undefined}
        onPick={(reason) => change({ reason })}
      >
        {notRead}
      </AskSheet>
    );
  }
  return (
    <BackPage
      title={t("money.question.title")}
      {...(shown && { subtitle: shown.header })}
      parent={{ label: t("tabs.money"), href: "/money" }}
      footer={sendButton ? <PageFooter bottomInset={bottom}>{sendButton}</PageFooter> : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {shown && form && note ? (
          <>
            <GroupCard>
              <ListRow accessible title={shown.title} line={shown.detail} amount={shown.amount} />
            </GroupCard>
            <ChoiceChips
              label={t("money.question.reasons")}
              choices={shown.chips.map((chip) => ({ value: chip.reason, label: chip.label }))}
              picked={form.reason}
              onPick={(reason) => change({ reason })}
              disabled={shown.readOnly}
            />
            <Input {...note} label={shown.noteLabel} disabled={shown.readOnly} multiline />
          </>
        ) : (
          notRead
        )}
      </ScrollView>
    </BackPage>
  );
}

/** The new look (design/v4/servlex-look/30-on-one-job, "A tech says it is wrong"); `children` until the line is read. */
function AskSheet({
  shown,
  isBusy,
  note,
  footer,
  onPick,
  children,
}: {
  shown: QuestionScreen | null;
  isBusy: boolean;
  note: Omit<ComponentProps<typeof NoteRow>, "label"> | null;
  footer: ReactElement | undefined;
  onPick: (reason: FixReason) => void;
  children: ReactNode;
}) {
  const isLocked = isBusy || shown?.readOnly === true;
  return (
    <OverPageSheet
      title={t("money.question.ask")}
      line={shown?.about}
      closeLabel={t("common.close")}
      isBusy={isBusy}
      onClose={() => backOr("/money")}
      footer={footer}
    >
      {shown && note ? (
        <>
          <GroupCard role="radiogroup" aria-label={t("money.question.reasons")}>
            {shown.chips.map((chip) => (
              <ListRow
                key={chip.reason}
                title={chip.label}
                picked={chip.selected}
                disabled={isLocked}
                onPress={() => onPick(chip.reason)}
              />
            ))}
          </GroupCard>
          <NoteRow {...note} label={t("money.question.shouldBe")} readOnly={isLocked} />
        </>
      ) : (
        children
      )}
    </OverPageSheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: tokens.space[5], paddingBottom: tokens.space[6] },
});
