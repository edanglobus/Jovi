// A screen's loading, empty, failed or offline card, with at most one button under it (designs
// states-today and states-search-and-filters). The screen picks the words; this draws them.
import { StyleSheet, Text, View } from "react-native";
import { colors, radius, space, textStyles } from "../tokens";
import { LegacyButton as Button, type LegacyButtonVariant } from "./LegacyButton";

export type StateCardTone = "neutral" | "danger" | "warning";

export interface StateCardProps {
  tone: StateCardTone;
  title: string;
  /** No body (loading): the title shows muted. */
  body?: string | null;
  action?: { label: string; onPress: () => void; variant?: LegacyButtonVariant } | null;
  /** Inside a scroll under other content: no full-height layout. */
  inline?: boolean;
}

const fills: Record<StateCardTone, string> = {
  neutral: colors.surface,
  danger: colors.dangerSoft,
  warning: colors.warningSoft,
};

export function StateCard({ tone, title, body, action, inline = false }: StateCardProps) {
  return (
    <View style={inline ? styles.inline : styles.wrap}>
      <View style={[styles.card, { backgroundColor: fills[tone] }]} accessible>
        <Text style={body ? styles.headline : styles.muted}>{title}</Text>
        {body ? <Text style={styles.muted}>{body}</Text> : null}
      </View>
      {action ? (
        <Button
          variant={action.variant ?? "primary"}
          label={action.label}
          onPress={action.onPress}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "space-between", gap: space.lg },
  inline: { gap: space.lg },
  card: {
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  headline: { ...textStyles.headline, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});
