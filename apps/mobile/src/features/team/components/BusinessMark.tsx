// The letters of a business over its invite (B938): black, so it reads as theirs and not as the app's own logo.
import { initialsOf } from "@jovi/shared";
import { themed } from "@jovi/ui";
import { Text, View } from "react-native";

export function BusinessMark({ name }: { name: string }) {
  const styles = useStyles();
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.mark}>
      <Text allowFontScaling={false} style={styles.letters}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

const SIZE = 64;

const useStyles = themed((colors) => ({
  mark: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.text.primary,
  },
  letters: { fontSize: 22, fontWeight: "600", color: colors.bg.card },
}));
