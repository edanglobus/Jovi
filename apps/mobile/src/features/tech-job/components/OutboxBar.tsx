// Today: moves, photos and closes saved on this phone (F15) that the API refused, with the reason, until
// the tech dismisses them, and one row for the ones this phone can't read (B573). The waiting count is on the offline bar of every tab (B94).
// Specs: agent-os/specs/2026-12-14-2020-tech-offline, agent-os/specs/2026-12-15-0715-offline-moves
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { dismissAction, queueSummary } from "../close-outbox";
import { useCloseOutbox } from "../hooks/use-close-outbox";
import { notSentText } from "../not-sent";

export function OutboxBar() {
  const saved = useCloseOutbox();
  const userId = useSignedIn()?.userId ?? null;
  if (!saved) return null;
  const { notSent } = queueSummary(saved.items);
  if (notSent.length + saved.broken === 0) return null;
  return (
    <View style={styles.box} accessibilityRole="alert">
      {notSent.map((action) => (
        <NotSentRow
          key={action.key}
          text={notSentText(action, userId)}
          dismiss={() => dismissAction(saved.outbox, saved.outbox.device, action)}
        />
      ))}
      {saved.broken > 0 && (
        <NotSentRow
          text={t("outbox.broken", { count: saved.broken })}
          dismiss={saved.outbox.dropBroken}
        />
      )}
    </View>
  );
}

function NotSentRow({ text, dismiss }: { text: string; dismiss: () => Promise<void> }) {
  return (
    <View style={styles.row}>
      <Text style={styles.problem}>{text}</Text>
      <Button
        variant="ghost"
        size="small"
        label={t("outbox.dismiss")}
        // A failed write keeps it listed, to dismiss again; reporting waits on Sentry (ADR 0005).
        onPress={() => void dismiss().catch(() => undefined)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.separator,
  },
  row: { gap: space.xs },
  problem: { ...textStyles.footnote, color: colors.danger },
});
