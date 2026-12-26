// The sheet of one job type, or of a new one (B582, grown from B299's share sheet): name, usual price,
// what to ask, tech share, Save and Stop offering. State and calls: ../hooks/use-job-type-sheet.ts; words: ../job-types.ts.
import {
  LegacyButton as Button,
  Dialog,
  Input,
  radius,
  ShareChoices,
  StateCard,
  space,
  TextLink,
  textStyles,
  themed,
} from "@jovi/ui";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { t } from "../../../i18n";
import { type OpenedJobType, useJobTypeSheet } from "../hooks/use-job-type-sheet";
import type { JobTypesList } from "../hooks/use-job-types";
import { codeText, stopBody } from "../job-types";
import { QuestionFields } from "./QuestionFields";

type Sheet = ReturnType<typeof useJobTypeSheet>;

export function JobTypeSheet({
  businessId,
  opened,
  list,
  onClose,
}: {
  businessId: string;
  opened: OpenedJobType;
  list: JobTypesList;
  onClose: () => void;
}) {
  const styles = useStyles();
  const sheet = useJobTypeSheet({ businessId, opened, list, onClose });
  const { share, failure } = sheet;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={sheet.close}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("businessSettings.jobType.close")}
          style={styles.fill}
          onPress={sheet.close}
        />
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={styles.title}>
              {sheet.jobType?.name ?? t("businessSettings.jobType.add")}
            </Text>
            {list.canEdit ? <Fields sheet={sheet} /> : null}
            <ShareChoices
              label={t("businessSettings.share.title")}
              follow={share.ownChoice}
              custom={share.customChoice}
              onPick={(choice) =>
                sheet.choose(
                  choice === "follow"
                    ? { kind: "own" }
                    : { kind: "custom", percent: share.customChoice.percent },
                )
              }
              onStep={sheet.step}
              disabled={sheet.busy}
            />
            <Text style={styles.muted}>{t("businessSettings.share.body")}</Text>
            {failure ? (
              <StateCard
                inline
                tone={failure === "network" ? "warning" : "danger"}
                title={codeText(failure)}
              />
            ) : null}
            <Button
              variant="accent"
              label={t("businessSettings.jobType.save")}
              disabled={sheet.isOver}
              loading={sheet.busy}
              onPress={sheet.save}
            />
            {list.canEdit ? <StopOffering sheet={sheet} /> : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Fields({ sheet: { typed, lines, busy, type } }: { sheet: Sheet }) {
  const styles = useStyles();
  const price = lines.price && codeText(lines.price);
  return (
    <>
      <Input
        label={t("businessSettings.jobType.name")}
        value={typed.name}
        disabled={busy}
        onChangeText={(name) => type({ name })}
        {...(lines.name && { error: codeText(lines.name) })}
      />
      <View style={styles.prices}>
        <Input
          label={t("businessSettings.jobType.from")}
          style={styles.price}
          inputMode="decimal"
          value={typed.min}
          disabled={busy}
          onChangeText={(min) => type({ min })}
          {...(price && { error: price })}
        />
        <Input
          label={t("businessSettings.jobType.to")}
          style={styles.price}
          inputMode="decimal"
          value={typed.max}
          disabled={busy}
          onChangeText={(max) => type({ max })}
        />
      </View>
      <Text style={styles.muted}>{t("businessSettings.jobType.priceHint")}</Text>
      <QuestionFields
        questions={typed.questions ?? []}
        lines={lines.questions ?? {}}
        disabled={busy}
        onChange={(questions) => type({ questions })}
      />
    </>
  );
}

function StopOffering({ sheet }: { sheet: Sheet }) {
  const styles = useStyles();
  const { jobType, stopCheck, busy } = sheet;
  if (!jobType) return null;
  const failure = stopCheck?.failure;
  return (
    <View style={styles.stop}>
      <TextLink tone="danger" disabled={busy} onPress={sheet.askStop}>
        {t("businessSettings.jobType.stop")}
      </TextLink>
      <Text style={styles.muted}>{t("businessSettings.jobType.stopNote")}</Text>
      <Dialog
        visible={stopCheck !== null}
        title={t("businessSettings.jobType.stopTitle", { name: jobType.name })}
        body={stopBody(jobType)}
        failed={failure ? codeText(failure) : null}
        main={{ label: t("businessSettings.jobType.keep"), onPress: sheet.keep, disabled: busy }}
        second={{
          label: t("businessSettings.jobType.stopConfirm"),
          danger: true,
          loading: busy,
          onPress: sheet.stop,
        }}
        onClose={sheet.keep}
      />
    </View>
  );
}

const useStyles = themed((colors) => ({
  fill: { flex: 1 },
  sheet: {
    maxHeight: "85%",
    borderTopStartRadius: radius.xl,
    borderTopEndRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  content: { gap: space.lg, padding: space.xl },
  title: { ...textStyles.title2, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
  // Large text: the second price goes under the first.
  prices: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  price: { flexGrow: 1, flexBasis: 130 },
  stop: { alignItems: "center", gap: space.sm },
}));
