// Today: moves, photos and closes saved on this phone (F15) that the API refused, with the reason, until
// the tech dismisses them, and one row for the ones this phone can't read (B573). The waiting count is on the offline bar of every tab (B94).
// Specs: agent-os/specs/2026-12-14-2020-tech-offline, agent-os/specs/2026-12-15-0715-offline-moves
import { type Cents, formatMoney } from "@jovi/shared";
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { errorMessage, t } from "../../../i18n";
import { dismissAction, queueSummary, type SavedAction, savedMoney } from "../close-outbox";
import { useCloseOutbox } from "../hooks/use-close-outbox";

export function OutboxBar() {
  const saved = useCloseOutbox();
  if (!saved) return null;
  const { notSent } = queueSummary(saved.items);
  if (notSent.length + saved.broken === 0) return null;
  return (
    <View style={styles.box} accessibilityRole="alert">
      {notSent.map((action) => (
        <NotSentRow
          key={action.key}
          text={notSentText(action)}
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

/** Which move, photo or close it was, and why the API refused it. */
function notSentText(action: SavedAction): string {
  const reason = action.notSent ? errorMessage(action.notSent) : "";
  if (action.kind === "photo") return t("outbox.photoNotSent", { reason });
  if (action.kind === "move") {
    return t("outbox.moveNotSent", {
      status: t(`status.${action.body.status}`),
      reason,
    });
  }
  const money = savedMoney(action.body);
  const what = money
    ? t("close.savedMoneyShort", {
        method: t(`close.method.${money.method}`),
        amount: formatMoney(money.amountCents as Cents),
      })
    : t("close.canceledTitle");
  return t("outbox.notSent", { what, reason });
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
