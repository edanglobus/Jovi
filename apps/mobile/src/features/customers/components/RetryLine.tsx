import { tokens } from "@jovi/shared";
import { Button, FormNote } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";

/** A part of the page that couldn't load, with its own Try again. */
export function RetryLine({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <View style={styles.line}>
      <FormNote tone="error">{text}</FormNote>
      <Button variant="secondary" size="md" onPress={onRetry}>
        {t("customers.retry")}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { gap: tokens.space[3], padding: tokens.space[4] },
});
