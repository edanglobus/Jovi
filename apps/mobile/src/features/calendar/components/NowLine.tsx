// Now, between the jobs that started and the rest.

import { tokens } from "@jovi/shared";
import { themed } from "@jovi/ui";
import { Text, View } from "react-native";
import { t } from "../../../i18n";

export function NowLine({ time }: { time: string }) {
  const styles = useStyles();
  return (
    <View accessible aria-label={t("calendar.now", { time })} style={styles.row}>
      <Text style={styles.time}>{time}</Text>
      <View style={styles.line} />
    </View>
  );
}

const useStyles = themed((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: tokens.space[2] },
  time: {
    ...tokens.text.caption,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: colors.text.primary,
  },
  line: { flex: 1, height: 1.5, backgroundColor: colors.text.primary },
}));
