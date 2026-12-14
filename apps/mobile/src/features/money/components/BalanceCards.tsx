// Money tab: the person's own balance in each business (F5, ADR 0010), from the API. Owner
// balances by tech wait on B89, the lines behind the number on B91, business names on B80.
import { formatMoney } from "@jovi/shared";
import { Button, colors, radius, space, textStyles } from "@jovi/ui";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { balanceBusinesses, balanceState } from "../balance";
import { useMyBalance } from "../hooks/use-my-balance";

export function BalanceCards() {
  const signedIn = useSignedIn();
  if (!signedIn) return null;
  const ids = balanceBusinesses(signedIn.businesses);
  if (ids.length === 0) return <Text style={styles.muted}>{t("money.none")}</Text>;
  return (
    <ScrollView contentContainerStyle={styles.list}>
      {ids.map((businessId, index) => (
        <BalanceCard
          key={businessId}
          businessId={businessId}
          userId={signedIn.userId}
          number={ids.length > 1 ? index + 1 : null}
        />
      ))}
    </ScrollView>
  );
}

function BalanceCard({
  businessId,
  userId,
  number,
}: {
  businessId: string;
  userId: string;
  number: number | null;
}) {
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
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.lg, paddingBottom: space.xxl },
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
