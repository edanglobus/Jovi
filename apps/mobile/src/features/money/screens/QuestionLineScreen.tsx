// "Question a line" (B69): the tech picks what's wrong with one of their money lines and sends it
// to the owner. Thin: words and rules in ../question-line.ts, data in ../hooks/use-question-line.
// Design: design/mobile/new-technician-life-and-notifications/earnings-settle-up-dispute-a-line.png
import { MAX_FIX_NOTE_CHARS } from "@jovi/shared";
import {
  LegacyButton as Button,
  ChoiceChips,
  radius,
  space,
  TextField,
  textStyles,
  themed,
} from "@jovi/ui";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { BackPage } from "../../shell";
import { useQuestionLine } from "../hooks/use-question-line";
import { questionScreen } from "../question-line";

export function QuestionLineScreen() {
  const params = useLocalSearchParams<{ businessId?: string; jobId?: string }>();
  if (!params.businessId || !params.jobId) return null;
  return <QuestionLine businessId={params.businessId} jobId={params.jobId} />;
}

function QuestionLine({ businessId, jobId }: { businessId: string; jobId: string }) {
  const styles = useStyles();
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
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {shown && form ? (
          <>
            <View style={styles.card}>
              <View style={styles.words}>
                <Text style={styles.lineTitle}>{shown.title}</Text>
                <Text style={styles.muted}>{shown.detail}</Text>
              </View>
              <Text style={styles.amount}>{shown.amount}</Text>
            </View>
            <ChoiceChips
              label={t("money.question.reasons")}
              choices={shown.chips.map((chip) => ({ value: chip.reason, label: chip.label }))}
              picked={form.reason}
              onPick={(reason) => change({ reason })}
              disabled={shown.readOnly}
            />
            <TextField
              label={shown.noteLabel}
              value={form.note}
              onChangeText={(note) => change({ note })}
              editable={!shown.readOnly}
              maxLength={MAX_FIX_NOTE_CHARS}
              error={failed}
            />
          </>
        ) : (
          <>
            <Text style={styles.muted}>{load.text}</Text>
            {load.retry ? (
              <Button variant="tinted" label={load.retry} onPress={() => void query.refetch()} />
            ) : null}
          </>
        )}
      </ScrollView>
      {shown ? (
        <View style={{ paddingBottom: bottom + space.lg }}>
          <Button
            variant="accent"
            size="large"
            label={shown.send.label}
            disabled={shown.send.disabled}
            loading={sending}
            onPress={() => void send()}
          />
        </View>
      ) : null}
    </BackPage>
  );
}

const useStyles = themed((colors) => ({
  content: { gap: space.lg, paddingBottom: space.lg },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  words: { flex: 1, gap: space.xs },
  lineTitle: { ...textStyles.body, color: colors.legacy.ink },
  amount: { ...textStyles.headline, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
