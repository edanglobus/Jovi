// Now, between the jobs that started and the rest.
import { tokens } from "@jovi/shared";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";

export function NowLine({ time }: { time: string }) {
  return (
    <View accessible aria-label={t("calendar.now", { time })} style={styles.row}>
      <Text style={styles.time}>{time}</Text>
      <View style={styles.line} />
    </View>
  );
}

const ink = tokens.color.semantic.text.primary;

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: tokens.space[2] },
  time: { ...tokens.text.caption, fontWeight: "600", fontVariant: ["tabular-nums"], color: ink },
  line: { flex: 1, height: 1.5, backgroundColor: ink },
});
