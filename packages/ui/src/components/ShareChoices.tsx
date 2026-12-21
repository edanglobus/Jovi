// Two choices for a tech share: follow a share set elsewhere, or a custom whole percent with a
// − and + stepper (Owner job's sheet, B187; Job types' sheet, B299). The caller picks the words
// and keeps the rules; this draws them.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, space, textStyles } from "../tokens";

export type ShareChoice = "follow" | "custom";

export interface ShareChoicesProps {
  /** The share set elsewhere; no detail: only the label shows. */
  follow: { label: string; detail?: string | null; picked: boolean };
  /** less and more: what a screen reader says for − and +. */
  custom: {
    label: string;
    hint: string;
    picked: boolean;
    percent: number;
    less: string;
    more: string;
  };
  onPick: (choice: ShareChoice) => void;
  onStep: (step: 1 | -1) => void;
}

export function ShareChoices({ follow, custom, onPick, onStep }: ShareChoicesProps) {
  return (
    <View style={styles.choices} accessibilityRole="radiogroup">
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: follow.picked }}
        onPress={() => onPick("follow")}
        style={[styles.choice, follow.picked && styles.choiceOn]}
      >
        <Text style={styles.headline}>{follow.label}</Text>
        {follow.detail ? <Text style={styles.muted}>{follow.detail}</Text> : null}
      </Pressable>
      <View style={styles.separator} />
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: custom.picked }}
        onPress={() => onPick("custom")}
        style={[styles.choice, styles.custom, custom.picked && styles.choiceOn]}
      >
        <View style={styles.grow}>
          <Text style={styles.headline}>{custom.label}</Text>
          <Text style={styles.muted}>{custom.hint}</Text>
        </View>
        {custom.picked ? (
          <View style={styles.stepper}>
            <Step label="−" name={custom.less} onPress={() => onStep(-1)} />
            <Text style={styles.percent}>{`${custom.percent}%`}</Text>
            <Step label="+" name={custom.more} onPress={() => onStep(1)} />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

function Step({ label, name, onPress }: { label: string; name: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      hitSlop={space.sm}
      onPress={onPress}
      style={styles.step}
    >
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choices: { borderRadius: radius.lg, backgroundColor: colors.background, overflow: "hidden" },
  choice: { gap: space.xs, padding: space.lg },
  choiceOn: { backgroundColor: colors.accentSoft },
  custom: { flexDirection: "row", alignItems: "center", gap: space.md },
  grow: { flex: 1, gap: space.xs },
  separator: { height: 1, marginHorizontal: space.lg, backgroundColor: colors.separator },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
  stepper: { flexDirection: "row", alignItems: "center", gap: space.md },
  step: { padding: space.sm },
  stepText: { ...textStyles.title2, color: colors.accent },
  percent: {
    ...textStyles.title2,
    color: colors.ink,
    minWidth: space.xxxl * 2,
    textAlign: "center",
  },
});
