// What can be done with the chosen jobs (B943, picture 07): one blue button that says how many, and two small ones.

import { tokens } from "@jovi/shared";
import { Button, FormNote } from "@jovi/ui";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import type { chooseView } from "../choose";

export function ChooseFooter({
  view: { why, give, time, cancel },
  onGive,
  onTime,
  onCancel,
}: {
  view: ReturnType<typeof chooseView>;
  onGive: () => void;
  onTime: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      {why ? <FormNote>{why}</FormNote> : null}
      {give ? (
        <Button icon="user-plus" disabled={give.disabled} onPress={onGive}>
          {give.label}
        </Button>
      ) : null}
      <View style={styles.row}>
        {time ? (
          <Button
            variant="soft"
            style={styles.half}
            aria-label={t("search.choose.timeSpoken")}
            disabled={time.disabled}
            onPress={onTime}
          >
            {t("search.choose.time")}
          </Button>
        ) : null}
        {cancel ? (
          <Button
            variant="quietDestructive"
            style={styles.half}
            disabled={cancel.disabled}
            onPress={onCancel}
          >
            {cancel.label}
          </Button>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  // With large text they go under each other.
  row: { flexDirection: "row", flexWrap: "wrap", gap: tokens.space[2] },
  half: { flexGrow: 1, flexBasis: "40%" },
});
