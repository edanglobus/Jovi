// The small picture of a Clock choice (B1040): one time, large, on the page's own color.
import type { ClockChoice } from "@jovi/shared";
import { themed } from "@jovi/ui";
import { Text, View } from "react-native";

/** The same time in both, so the difference is all there is to see. */
const SAMPLES: Record<ClockChoice, readonly [string, string?]> = {
  "12": ["2:30", "PM"],
  "24": ["14:30"],
};

export function ClockPicture({ clock }: { clock: ClockChoice }) {
  const styles = useStyles();
  const [time, half] = SAMPLES[clock];
  // A picture: it must not outgrow its frame with large text. The name under it grows.
  return (
    <View style={styles.page}>
      <Text allowFontScaling={false} style={styles.time}>
        {time}
      </Text>
      {half ? (
        <Text allowFontScaling={false} style={styles.half}>
          {half}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = themed((colors) => ({
  page: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg.page,
  },
  time: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    color: colors.text.primary,
  },
  half: { fontSize: 14, lineHeight: 18, color: colors.text.tertiary },
}));
