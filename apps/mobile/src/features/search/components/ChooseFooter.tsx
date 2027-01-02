// What can be done with the chosen jobs (B943, picture 07): one blue button that says how many, and two small ones.

import { tokens } from "@jovi/shared";
import { type ActionTile, ActionTiles, Button, FormNote } from "@jovi/ui";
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
  const tiles: ActionTile[] = [];
  if (time) {
    const label = t("search.choose.time");
    const spoken = t("search.choose.timeSpoken");
    tiles.push({ label, spoken, icon: "clock", disabled: time.disabled, onPress: onTime });
  }
  if (cancel) {
    const { label, disabled } = cancel;
    tiles.push({ label, icon: "x", isDanger: true, disabled, onPress: onCancel });
  }
  return (
    <>
      {why ? <FormNote>{why}</FormNote> : null}
      <View style={styles.row}>
        {give ? (
          <Button icon="user-plus" style={styles.give} disabled={give.disabled} onPress={onGive}>
            {give.label}
          </Button>
        ) : null}
        <View style={styles.tiles}>
          <ActionTiles actions={tiles} />
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  // With large text the small ones go under the blue one.
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: tokens.space[2] },
  give: { flexGrow: 1, flexBasis: 176 },
  tiles: { flexGrow: 1, flexBasis: 152 },
});
