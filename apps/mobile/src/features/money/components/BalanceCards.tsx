// Money tab: the owner's Balances by tech where the person sees every balance (B89), else their
// own balance in each business (F5, ADR 0010). Business names wait on B80. The lines behind the
// number sit under it (B91).
import { formatMoney } from "@jovi/shared";
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useTabBarRoom } from "../../shell";
import { balanceBusinesses, balanceState } from "../balance";
import { useMyBalance } from "../hooks/use-my-balance";
import { linesAsk } from "../ledger-lines";
import { ownerBalanceBusinesses } from "../owner-balances";
import { openQuestionLine } from "../question-line";
import { LedgerLines } from "./LedgerLines";
import { OwnerBalances } from "./OwnerBalances";

export function BalanceCards() {
  const signedIn = useSignedIn();
  const room = useTabBarRoom();
  if (!signedIn) return null;
  const ids = balanceBusinesses(signedIn.businesses);
  const ownerIds = ownerBalanceBusinesses(signedIn.businesses);
  if (ids.length === 0 && ownerIds.length === 0) {
    return <Text style={styles.muted}>{t("money.none")}</Text>;
  }
  return (
    <ScrollView contentContainerStyle={[styles.list, { paddingBottom: room + space.xxl }]}>
      {ownerIds.map((businessId, index) => (
        <OwnerBalances
          key={businessId}
          businessId={businessId}
          number={ownerIds.length > 1 ? index + 1 : null}
        />
      ))}
      {ids.map((businessId, index) => (
        <BalanceCard
          key={businessId}
          businessId={businessId}
          userId={signedIn.userId}
          actions={signedIn.businesses[businessId] ?? []}
          number={ids.length > 1 ? index + 1 : null}
        />
      ))}
    </ScrollView>
  );
}

function BalanceCard({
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
            <Text style={styles.amount}>{formatMoney(query.data.cents)}</Text>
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
  list: { gap: space.lg },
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
