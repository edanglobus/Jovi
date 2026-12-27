// "Question a line" (B69): the tech picks what's wrong with one of their money lines and sends it
// to the owner. Thin: words and rules in ../question-line.ts, data in ../hooks/use-question-line.
// Design: design/mobile/new-technician-life-and-notifications/earnings-settle-up-dispute-a-line.png
import { MAX_FIX_NOTE_CHARS, tokens } from "@jovi/shared";
import { Button, ChoiceChips, GroupCard, Input, ListRow, PageFooter } from "@jovi/ui";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { BackPage, ReadNote } from "../../shell";
import { useQuestionLine } from "../hooks/use-question-line";
import { questionScreen } from "../question-line";

export function QuestionLineScreen() {
  const params = useLocalSearchParams<{ businessId?: string; jobId?: string }>();
  if (!params.businessId || !params.jobId) return null;
  return <QuestionLine businessId={params.businessId} jobId={params.jobId} />;
}

function QuestionLine({ businessId, jobId }: { businessId: string; jobId: string }) {
  const { bottom } = useSafeAreaInsets();
  const { query, load, line, form, sending, failed, change, send } = useQuestionLine(
    businessId,
    jobId,
  );
  const shown = line && form ? questionScreen({ line, form, sending }) : null;
  return (
    <BackPage
      title={t("money.question.title")}
      {...(shown && { subtitle: shown.header })}
      parent={{ label: t("tabs.money"), href: "/money" }}
      footer={
        shown ? (
          <PageFooter bottomInset={bottom}>
            <Button
              disabled={shown.send.disabled}
              loading={sending}
              loadingLabel={t("working.sending")}
              onPress={() => void send()}
            >
              {shown.send.label}
            </Button>
          </PageFooter>
        ) : undefined
      }
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {shown && form ? (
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
            <Input
              label={shown.noteLabel}
              value={form.note}
              onChangeText={(note) => change({ note })}
              disabled={shown.readOnly}
              maxLength={MAX_FIX_NOTE_CHARS}
              multiline
              error={failed ?? undefined}
            />
          </>
        ) : (
          <ReadNote
            text={load.text ?? ""}
            isError={load.state === "failed"}
            retry={
              load.retry ? { label: load.retry, onPress: () => void query.refetch() } : undefined
            }
          />
        )}
      </ScrollView>
    </BackPage>
  );
}

const styles = StyleSheet.create({
  content: { gap: tokens.space[5], paddingBottom: tokens.space[6] },
});
