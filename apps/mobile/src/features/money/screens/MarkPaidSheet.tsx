// "Mark invoice 1021 for $320.00 as paid?" with how the customer paid (B670).
import { paymentMethods, tokens } from "@jovi/shared";
import { Button, ChoiceChips, FormNote } from "@jovi/ui";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import type { MarkPaid } from "../hooks/use-mark-paid";
import { markPaidWords } from "../mark-paid";

export function MarkPaidSheet({
  markPaid,
  canSend,
}: {
  markPaid: MarkPaid;
  /** False on a saved list: the invoice may have changed since. */
  canSend: boolean;
}) {
  const { bottom } = useSafeAreaInsets();
  const { sheet, cancel } = markPaid;
  if (!sheet) return null;
  const { way, sending, problem } = sheet;
  const { title, body } = markPaidWords(sheet.invoice);
  return (
    <Modal visible transparent animationType="slide" onRequestClose={cancel}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("money.markPaid.cancel")}
        disabled={sending}
        style={styles.shade}
        onPress={cancel}
      />
      <View style={styles.sheet} accessibilityViewIsModal>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottom + tokens.space[5] }]}
        >
          <View style={styles.words}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <FormNote>{body}</FormNote>
          </View>
          <ChoiceChips
            label={t("money.markPaid.way")}
            choices={paymentMethods.map((value) => ({ value, label: t(`close.method.${value}`) }))}
            picked={way}
            onPick={markPaid.onWay}
            disabled={sending}
          />
          {problem ? <FormNote tone="error">{problem}</FormNote> : null}
          <View style={styles.buttons}>
            <Button
              loading={sending}
              disabled={way === null || !canSend}
              onPress={() => void markPaid.confirm()}
            >
              {t("money.markPaid.confirm")}
            </Button>
            <Button variant="secondary" disabled={sending} onPress={cancel}>
              {t("money.markPaid.cancel")}
            </Button>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const { bg, text, border } = tokens.color.semantic;

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: text.primary, opacity: 0.4 },
  sheet: {
    maxHeight: "90%",
    borderTopStartRadius: tokens.radius.sheet,
    borderTopEndRadius: tokens.radius.sheet,
    borderWidth: 1,
    borderColor: border.default,
    backgroundColor: bg.surface,
  },
  content: { gap: tokens.space[5], padding: tokens.space[5] },
  words: { gap: tokens.space[1] },
  title: { ...tokens.text.title, color: text.primary },
  buttons: { gap: tokens.space[2] },
});
