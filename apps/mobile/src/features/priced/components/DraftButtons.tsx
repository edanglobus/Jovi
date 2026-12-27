// Save draft and Send by email, in the bar under a draft (B485).
import { tokens } from "@jovi/shared";
import { Button } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";

export function DraftButtons({
  isSaving,
  canSave,
  canSend,
  onSave,
  onSend,
}: {
  isSaving: boolean;
  canSave: boolean;
  canSend: boolean;
  onSave: () => void;
  onSend: () => void;
}) {
  return (
    <View style={styles.buttons}>
      <Button
        variant="secondary"
        style={styles.button}
        loading={isSaving}
        loadingLabel={t("working.saving")}
        disabled={!canSave}
        onPress={onSave}
      >
        {t("priced.save")}
      </Button>
      <Button icon="arrow-up-right" style={styles.button} disabled={!canSend} onPress={onSend}>
        {t("priced.send")}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  // Side by side while large text leaves room for both.
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space[2] },
  button: { flexGrow: 1, flexShrink: 1 },
});
