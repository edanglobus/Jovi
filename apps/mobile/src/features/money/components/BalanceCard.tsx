// The person's own balance in one business (F5, ADR 0010) with the lines behind it (B91).
// Business names wait on B80.
import { formatMoney } from "@jovi/shared";
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { balanceState } from "../balance";
import { useMyBalance } from "../hooks/use-my-balance";
import { linesAsk } from "../ledger-lines";
import { openQuestionLine } from "../question-line";
import { LedgerLines } from "./LedgerLines";

export function BalanceCard({
  businessId,
  userId,
  actions,
  number,
}: {
  businessId: string;
  userId: string;
  actions: readonly string[];
  number: number | null;
}) {
  const router = useRouter();
  const ask = linesAsk(actions, businessId, userId);
  const { query, errorCode } = useMyBalance(businessId, userId);
  const state = balanceState({
    isPending: query.isPending,
    hasData: query.data !== undefined,
    errorCode,
  });
  const title = number === null ? t("money.yourBalance") : t("money.businessNumber", { number });
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.muted}>
        {title}
      </Text>
      {/* query.data again only narrows the type: "ready" means it is there. */}
      {state === "ready" && query.data ? (
        <>
          <Text style={styles.label}>{t(`money.${query.data.kind}`)}</Text>
          {query.data.kind === "settled" ? null : (
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>
              {formatMoney(query.data.cents)}
            </Text>
          )}
        </>
      ) : state === "loading" ? (
        <Text style={styles.muted}>{t("money.loading")}</Text>
      ) : (
        <>
          <Text style={styles.muted}>
            {state === "offline" ? t("money.offline") : t("money.failed")}
          </Text>
          <Button variant="tinted" label={t("money.retry")} onPress={() => void query.refetch()} />
        </>
      )}
      {ask ? (
        <LedgerLines
          businessId={ask.businessId}
          techId={ask.techId}
          onAskFix={openQuestionLine(ask.businessId, (href) => router.push(href))}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  label: { ...textStyles.headline, color: colors.ink },
  amount: { ...textStyles.numberXl, color: colors.ink },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});
