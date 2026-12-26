// One tech's balance and lines, opened from the owner's Balances (F5 "the tech sees the same
// screen", B89): the B19 card words, B91 LedgerLines for that tech, and Close week for someone
// who settles. Spec: agent-os/specs/2026-12-15-0630-owner-balances
import { type Cents, formatMoney } from "@jovi/shared";
import { LegacyButton as Button, IconButton, radius, space, textStyles, themed } from "@jovi/ui";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { LedgerLines } from "../components/LedgerLines";
import { SavedLine } from "../components/SavedLine";
import { SettleConfirm } from "../components/SettleConfirm";
import { useOwnerBalances } from "../hooks/use-owner-balances";
import { useSettle } from "../hooks/use-settle";
import { canCloseWeek, techBalanceHead, techScreenAsk } from "../owner-balances";

export function TechBalanceScreen() {
  const signedIn = useSignedIn();
  const params = useLocalSearchParams<{ businessId?: string; techId?: string }>();
  const businessId = params.businessId ?? "";
  const actions = signedIn?.businesses[businessId] ?? [];
  const ask = techScreenAsk(actions, businessId, params.techId ?? "");
  if (!signedIn || !ask) return null;
  // The key: another tech or another person never gets this screen's state.
  return (
    <TechBalance
      key={`${signedIn.userId}/${ask.businessId}/${ask.techId}`}
      userId={signedIn.userId}
      businessId={ask.businessId}
      techId={ask.techId}
      actions={actions}
    />
  );
}

function TechBalance({
  userId,
  businessId,
  techId,
  actions,
}: {
  userId: string;
  businessId: string;
  techId: string;
  actions: readonly string[];
}) {
  const styles = useStyles();
  const router = useRouter();
  const { query, balances, view, saved, canSend } = useOwnerBalances(businessId, actions);
  const isRefused = view.state === "refused";
  const settle = useSettle({ userId, businessId, techId, isRefused });
  const head = techBalanceHead(balances, techId);
  const row = head?.row ?? null;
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
          <SavedLine saved={saved} onRetry={() => void query.refetch()} />
          {head ? (
            <BalanceHead
              cents={head.cents}
              title={head.title}
              note={settle.note}
              canSend={canSend}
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
          {isRefused ? null : <LedgerLines businessId={businessId} techId={techId} />}
        </View>
      </ScrollView>
      <SettleConfirm settle={settle} canSend={canSend} />
    </SafeAreaView>
  );
}

/** The tech's balance, words as on their own card, and Close week for someone who settles. */
function BalanceHead({
  cents,
  title,
  note,
  canSend,
  onCloseWeek,
}: {
  cents: number;
  title: string;
  note: string | null;
  /** False on old balances. */
  canSend: boolean;
  onCloseWeek: (() => void) | null;
}) {
  const styles = useStyles();
  return (
    <>
      {title ? (
        <Text accessibilityRole="header" style={styles.label}>
          {title}
        </Text>
      ) : null}
      {cents === 0 ? null : (
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>
          {formatMoney(Math.abs(cents) as Cents)}
        </Text>
      )}
      {note ? <Text style={styles.muted}>{note}</Text> : null}
      {onCloseWeek ? (
        <Button
          variant="accent"
          label={t("money.owner.closeWeek")}
          disabled={!canSend}
          onPress={onCloseWeek}
        />
      ) : null}
    </>
  );
}

/** Loading, offline, refused or failed with nothing read yet; Try again where a read failed. */
function NotReady({ message, onRetry }: { message: string | null; onRetry: (() => void) | null }) {
  const styles = useStyles();
  return (
    <>
      <Text style={styles.muted}>{message}</Text>
      {onRetry ? <Button variant="tinted" label={t("money.retry")} onPress={onRetry} /> : null}
    </>
  );
}

const useStyles = themed((colors) => ({
  screen: { flex: 1, backgroundColor: colors.legacy.background },
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg },
  barText: { ...textStyles.body, color: colors.legacy.accent },
  content: { padding: space.xxl, gap: space.lg },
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
