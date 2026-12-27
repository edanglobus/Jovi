// The person's own balance in one business (F5, ADR 0010) with the lines behind it (B91).
// Business names wait on B80.
import { formatMoney, isRefused } from "@jovi/shared";
import { LegacyButton as Button, radius, space, textStyles, themed } from "@jovi/ui";
import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { t } from "../../../i18n";
import { type BalanceState, balanceState } from "../balance";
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
  const styles = useStyles();
  const router = useRouter();
  const ask = linesAsk(actions, businessId, userId);
  const { query, errorCode } = useMyBalance(businessId, userId);
  const state = balanceState({
    isPending: query.isPending,
    hasData: query.data !== undefined,
    errorCode,
  });
  const refused = isRefused(query.data);
  const shown = isRefused(query.data) ? undefined : query.data;
  const title = number === null ? t("money.yourBalance") : t("money.businessNumber", { number });
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.muted}>
        {title}
      </Text>
      {/* shown again only narrows the type: "ready" means there is an answer. */}
      {state === "ready" && shown ? (
        <>
          <Text style={styles.label}>{t(`money.${shown.kind}`)}</Text>
          {shown.kind === "settled" ? null : (
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>
              {formatMoney(shown.cents)}
            </Text>
          )}
        </>
      ) : state === "loading" ? (
        <Text style={styles.muted}>{t("money.loading")}</Text>
      ) : (
        <NotReady state={refused ? "refused" : state} onRetry={() => void query.refetch()} />
      )}
      {ask && !refused ? (
        <LedgerLines
          businessId={ask.businessId}
          techId={ask.techId}
          own={{ balance: shown?.kind }}
          onAskFix={openQuestionLine(ask.businessId, (href) => router.push(href))}
        />
      ) : null}
    </View>
  );
}

/** Offline, refused or a failed read, with Try again. */
function NotReady({ state, onRetry }: { state: BalanceState | "refused"; onRetry: () => void }) {
  const styles = useStyles();
  return (
    <>
      <Text style={styles.muted}>{t(state === "ready" ? "money.failed" : `money.${state}`)}</Text>
      <Button variant="tinted" label={t("money.retry")} onPress={onRetry} />
    </>
  );
}

const useStyles = themed((colors) => ({
  card: {
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.legacy.separator,
    backgroundColor: colors.legacy.surface,
  },
  label: { ...textStyles.headline, color: colors.legacy.ink },
  amount: { ...textStyles.numberXl, color: colors.legacy.ink },
  muted: { ...textStyles.callout, color: colors.legacy.inkMuted },
}));
