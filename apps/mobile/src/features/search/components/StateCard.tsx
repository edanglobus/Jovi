// Loading, empty, failed and offline (design states-search-and-filters: Jobs / Empty, Loading,
// Error, Offline). The words and the button come from stateCard in search.ts.
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { type TextKey, t } from "../../../i18n";
import type { JobsListState, StateAction } from "../search";

type CardState = Exclude<JobsListState, "ready">;

const looks: Record<CardState, { fill: string; body: TextKey | null }> = {
  loading: { fill: colors.surface, body: null },
  empty: { fill: colors.surface, body: "search.emptyBody" },
  failed: { fill: colors.dangerSoft, body: "search.failedBody" },
  offline: { fill: colors.warningSoft, body: "search.offlineBody" },
};

export function StateCard({
  state,
  title,
  action,
  onAction,
}: {
  state: CardState;
  title: string;
  action: StateAction;
  onAction: () => void;
}) {
  const look = looks[state];
  return (
    <View style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: look.fill }]} accessible>
        <Text style={look.body ? styles.headline : styles.muted}>{title}</Text>
        {look.body ? <Text style={styles.muted}>{t(look.body)}</Text> : null}
      </View>
      {action ? <Button variant="accent" label={action.label} onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "space-between", gap: space.lg },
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
