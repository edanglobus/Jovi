// One tech's balance and lines, opened from the owner's Balances (F5 "the tech sees the same
// screen", B89): the B19 card words, B91 LedgerLines for that tech, and Close week for someone
// who settles. Spec: agent-os/specs/2026-12-15-0630-owner-balances
import { type Cents, formatMoney } from "@jovi/shared";
import {
  LegacyButton as Button,
  colors,
  Dialog,
  IconButton,
  radius,
  space,
  textStyles,
} from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { LedgerLines } from "../components/LedgerLines";
import { useOwnerBalances } from "../hooks/use-owner-balances";
import { useSettle } from "../hooks/use-settle";
import { canCloseWeek, techBalanceHead, techScreenAsk } from "../owner-balances";
import type { SettleDialog as SettleWords } from "../settle";

export function TechBalanceScreen() {
  const signedIn = useSignedIn();
  const params = useLocalSearchParams<{ businessId?: string; techId?: string }>();
  const businessId = params.businessId ?? "";
  const actions = signedIn?.businesses[businessId] ?? [];
  const ask = techScreenAsk(actions, businessId, params.techId ?? "");
  if (!ask) return null;
  return <TechBalance businessId={ask.businessId} techId={ask.techId} actions={actions} />;
}

function TechBalance({
  businessId,
  techId,
  actions,
}: {
  businessId: string;
  techId: string;
  actions: readonly string[];
}) {
  const router = useRouter();
  const { query, view } = useOwnerBalances(businessId);
  const settle = useSettle(businessId, techId);
  const head = techBalanceHead(query.data, techId);
  const row = head?.row ?? null;
  const words = row !== null ? settle.words : null;
  const { outcome } = settle;
  const failed = outcome?.kind === "failed" ? outcome.text : null;
  const note =
    outcome?.kind === "already_settled" || outcome?.kind === "balance_changed"
      ? outcome.text
      : null;
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.bar}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel={t("money.owner.back")}
          onPress={() => router.back()}
        />
        <Text style={styles.barText}>{t("money.owner.back")}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          {head ? (
            <BalanceHead
              cents={head.cents}
              title={head.title}
              note={note}
              onCloseWeek={
                row !== null && canCloseWeek(actions, head.cents) ? () => settle.open(row) : null
              }
            />
          ) : (
            <NotReady
              message={view.message}
              onRetry={view.state === "loading" ? null : () => void query.refetch()}
            />
          )}
          <LedgerLines businessId={businessId} techId={techId} />
        </View>
      </ScrollView>
      <SettleConfirm words={words} failed={failed} settle={settle} />
    </SafeAreaView>
  );
}

/** Confirm settlement (design owner-companion-balances): failed, Confirm becomes Try again. */
function SettleConfirm({
  words,
  failed,
  settle,
}: {
  words: SettleWords | null;
  failed: string | null;
  settle: ReturnType<typeof useSettle>;
}) {
  return (
    <Dialog
      visible={words !== null}
      title={words?.title ?? ""}
      body={words?.body ?? ""}
      failed={failed}
      main={{
        label: failed ? t("money.retry") : (words?.confirm ?? ""),
        loading: settle.sending,
        onPress: () => void settle.confirm(),
      }}
      second={{ label: words?.cancel ?? "", onPress: settle.cancel }}
      onClose={settle.cancel}
    />
  );
}

/** The tech's balance, words as on their own card, and Close week for someone who settles. */
function BalanceHead({
  cents,
  title,
  note,
  onCloseWeek,
}: {
  cents: number;
  title: string;
  note: string | null;
  onCloseWeek: (() => void) | null;
}) {
  return (
    <>
      {title ? (
        <Text accessibilityRole="header" style={styles.label}>
          {title}
        </Text>
      ) : null}
      {cents === 0 ? null : (
        <Text style={styles.amount}>{formatMoney(Math.abs(cents) as Cents)}</Text>
      )}
      {note ? <Text style={styles.muted}>{note}</Text> : null}
      {onCloseWeek ? (
        <Button variant="accent" label={t("money.owner.closeWeek")} onPress={onCloseWeek} />
      ) : null}
    </>
  );
}

/** Loading, offline or failed with nothing read yet; Try again where a read failed. */
function NotReady({ message, onRetry }: { message: string | null; onRetry: (() => void) | null }) {
  return (
    <>
      <Text style={styles.muted}>{message}</Text>
      {onRetry ? <Button variant="tinted" label={t("money.retry")} onPress={onRetry} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg },
  barText: { ...textStyles.body, color: colors.accent },
  content: { padding: space.xxl, gap: space.lg },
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
