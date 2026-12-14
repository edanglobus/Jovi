// Today: closes saved on this phone (F15). How many wait to send, and each one the API refused,
// with its reason, until the tech dismisses it. Spec: agent-os/specs/2026-12-14-2020-tech-offline
import { type Cents, formatMoney } from "@jovi/shared";
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View } from "react-native";
import { errorMessage, t } from "../../../i18n";
import type { CloseBody } from "../close-form";
import { outboxSummary, savedMoney } from "../close-outbox";
import { useCloseOutbox } from "../hooks/use-close-outbox";

export function OutboxBar() {
  const saved = useCloseOutbox();
  if (!saved) return null;
  const { waiting, notSent } = outboxSummary(saved.items);
  if (waiting === 0 && notSent.length === 0) return null;
  return (
    <View style={styles.box} accessibilityRole="alert">
      {waiting > 0 ? (
        <Text style={styles.headline}>{t("outbox.waiting", { count: waiting })}</Text>
      ) : null}
      {notSent.map((close) => (
        <View key={close.key} style={styles.row}>
          <Text style={styles.problem}>
            {t("outbox.notSent", {
              what: closeName(close.body),
              reason: close.notSent ? errorMessage(close.notSent) : "",
            })}
          </Text>
          <Button
            variant="ghost"
            size="small"
            label={t("outbox.dismiss")}
            onPress={() => void saved.outbox.remove(close.key).catch(() => undefined)}
          />
        </View>
      ))}
    </View>
  );
}

/** Which close it was: its amount and method, or "customer canceled". */
function closeName(body: CloseBody): string {
  const money = savedMoney(body);
  if (!money) return t("close.canceledTitle");
  return t("close.savedMoneyShort", {
    method: t(`close.method.${money.method}`),
    amount: formatMoney(money.amountCents as Cents),
  });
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
  headline: { ...textStyles.headline, color: colors.ink },
  row: { gap: space.xs },
  problem: { ...textStyles.footnote, color: colors.danger },
});
