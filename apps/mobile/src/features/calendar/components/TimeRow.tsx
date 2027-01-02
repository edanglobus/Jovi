// The day's time column: a time with what belongs to it beside it. With large text the time goes over it.
import { tokens } from "@jovi/shared";
import { themed } from "@jovi/ui";
import type { ReactNode } from "react";
import { Text, useWindowDimensions, View } from "react-native";

/** "10:30" and "12 PM" at normal text. */
export const TIME_WIDTH = 56;
/** What the row needs at normal text to keep them side by side. */
const LEAST = 300;

export function TimeRow({
  time,
  half,
  children,
}: {
  time: string;
  half: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const isStacked = width / fontScale < LEAST;
  const column = { width: TIME_WIDTH * fontScale };
  // The card reads its time aloud itself.
  return isStacked ? (
    <View style={styles.stack}>
      <Text aria-hidden style={styles.time}>
        {`${time} ${half}`.trim()}
      </Text>
      <View style={styles.row}>{children}</View>
    </View>
  ) : (
    <View style={styles.row}>
      <View aria-hidden style={[styles.column, column]}>
        <Text style={styles.time}>{time}</Text>
        {half ? <Text style={styles.half}>{half}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const useStyles = themed((colors) => ({
  row: { flexDirection: "row", gap: 10 },
  stack: { gap: tokens.space[1] },
  column: { alignItems: "flex-end", paddingTop: 13 },
  time: {
    ...tokens.text.bodySmall,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    color: colors.text.secondary,
  },
  half: { ...tokens.text.caption, lineHeight: 16, color: colors.text.quaternary },
}));
