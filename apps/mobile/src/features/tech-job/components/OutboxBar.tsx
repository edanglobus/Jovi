// Today: moves, photos and closes saved on this phone (F15) that the API refused, with the reason, until
// the tech dismisses them. The waiting count is on the offline bar of every tab (B94).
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
  if (notSent.length === 0) return null;
  return (
    <View style={styles.box} accessibilityRole="alert">
      {notSent.map((action) => (
        <View key={action.key} style={styles.row}>
          <Text style={styles.problem}>{notSentText(action)}</Text>
          <Button
            variant="ghost"
            size="small"
            label={t("outbox.dismiss")}
            // A failed write keeps it listed, to dismiss again; reporting waits on Sentry (ADR 0005).
            onPress={() =>
              void dismissAction(saved.outbox, saved.outbox.device, action).catch(() => undefined)
            }
          />
        </View>
      ))}
    </View>
  );
}

/** Which move, photo or close it was, and why the API refused it. */
function notSentText(action: SavedAction): string {
  const reason = action.notSent ? errorMessage(action.notSent) : "";
  if (action.kind === "photo") return t("outbox.photoNotSent", { reason });
  if (action.kind === "move") {
    return t("outbox.moveNotSent", {
      status: t(`techJob.status.${action.body.status}`),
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
