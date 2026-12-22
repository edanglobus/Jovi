// The owner's Balances for one business (design owner-companion-balances, Balances / Default, and
// states-balances): the total card, then one row per tech. Tapping a row opens that tech's
// balance and lines. Words and order come from ../owner-balances.ts.
import { LegacyButton as Button, colors, radius, space, textStyles } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useOwnerBalances } from "../hooks/use-owner-balances";
import { balancesTotal } from "../owner-balances";

export function OwnerBalances({
  businessId,
  number,
}: {
  businessId: string;
  /** "Business 1", "Business 2" when the person runs more than one (names wait on B80). */
  number: number | null;
}) {
  const router = useRouter();
  const { query, view } = useOwnerBalances(businessId);
  const total = query.data ? balancesTotal(query.data) : null;
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        {number === null ? null : (
          <Text style={styles.muted}>{t("money.businessNumber", { number })}</Text>
        )}
        <Text accessibilityRole="header" style={styles.title}>
          {t("money.owner.title")}
        </Text>
        <Text style={styles.muted}>{t("money.owner.subtitle")}</Text>
      </View>
      {view.state === "ready" && total ? (
        <>
          <View style={styles.card} accessible>
            <Text style={styles.muted}>{t("money.owner.owedToYou")}</Text>
            <Text style={styles.amount}>{total.owedToYou}</Text>
            {total.youOwe ? <Text style={styles.muted}>{total.youOwe}</Text> : null}
            <View style={styles.note}>
              <Text style={styles.noteText}>{t("money.owner.note")}</Text>
            </View>
          </View>
          <View style={styles.head}>
            <Text accessibilityRole="header" style={styles.headline}>
              {t("money.owner.byTech")}
            </Text>
            <Text style={styles.muted}>{t("money.owner.byTechHint")}</Text>
          </View>
          <View style={styles.rows}>
            {view.rows.map((row, index) => (
              <Pressable
                key={row.techId}
                accessibilityRole="button"
                accessibilityLabel={`${row.name}, ${row.label}, ${row.amount}`}
                style={[styles.row, index > 0 && styles.rowLine]}
                onPress={() => router.push(`/balances/${businessId}/${row.techId}`)}
              >
                <View style={styles.initial}>
                  <Text style={styles.initialText}>{row.name.charAt(0)}</Text>
                </View>
                <View style={styles.words}>
                  <Text style={styles.headline}>{row.name}</Text>
                  <Text style={styles.muted}>{row.label}</Text>
                </View>
                <Text style={styles.headline}>{row.amount}</Text>
                <Text style={styles.arrow}>{t("money.owner.rowArrow")}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <View style={styles.card}>
          <Text style={view.state === "empty" ? styles.headline : styles.muted}>
            {view.message}
          </Text>
          {view.state === "offline" || view.state === "failed" ? (
            <Button
              variant="tinted"
              label={t("money.retry")}
              onPress={() => void query.refetch()}
            />
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.lg },
  head: { gap: space.xs },
  title: { ...textStyles.title1, color: colors.ink },
  card: {
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.separator,
    backgroundColor: colors.surface,
  },
  amount: { ...textStyles.numberXl, color: colors.ink },
  note: { padding: space.lg, borderRadius: radius.md, backgroundColor: colors.accentSoft },
  noteText: { ...textStyles.callout, color: colors.ink },
  rows: { borderRadius: radius.lg, backgroundColor: colors.surface },
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  rowLine: { borderTopWidth: 1, borderColor: colors.separator },
  initial: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
  },
  initialText: { ...textStyles.headline, color: colors.accent },
  words: { flex: 1, gap: space.xs },
  headline: { ...textStyles.headline, color: colors.ink },
  arrow: { ...textStyles.headline, color: colors.inkFaint },
  muted: { ...textStyles.callout, color: colors.inkMuted },
});
