// One tech's balance and lines, opened from the owner's Balances (F5 "the tech sees the same
// screen", B89): the B19 card words, B91 LedgerLines for that tech, and Close week for someone
// who settles. Spec: agent-os/specs/2026-12-15-0630-owner-balances
import { type Cents, formatMoney, type PermissionKey } from "@jovi/shared";
import { LegacyButton as Button, radius, space, textStyles, themed } from "@jovi/ui";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useSettleUpWeekday } from "../../business-settings";
import { BackPage } from "../../shell";
import { LedgerLines } from "../components/LedgerLines";
import { SavedLine } from "../components/SavedLine";
import { SettleConfirm } from "../components/SettleConfirm";
import { useOwnerBalances } from "../hooks/use-owner-balances";
import { useSettle } from "../hooks/use-settle";
import {
  canCloseWeek,
  settleDayBusiness,
  settleDayLine,
  techBalanceHead,
  techScreenAsk,
} from "../owner-balances";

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
  actions: readonly PermissionKey[];
}) {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const { query, balances, view, saved, canSend } = useOwnerBalances(businessId, actions);
  const isRefused = view.state === "refused";
  const settle = useSettle({ userId, businessId, techId, isRefused });
  const head = techBalanceHead(balances, techId);
  const row = head?.row ?? null;
  const business = { [businessId]: actions };
  const weekday = useSettleUpWeekday(settleDayBusiness(business));
  const settleDay = settleDayLine(business, weekday);
  return (
    <BackPage
      title={head?.name ?? t("money.owner.oneBalance")}
      {...(settleDay && { subtitle: settleDay })}
      parent={{ label: t("tabs.money"), href: "/money" }}
    >
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + space.xxl }}>
        <View style={styles.card}>
          <SavedLine saved={saved} onRetry={() => void query.refetch()} />
          {head ? (
            <BalanceHead
              cents={head.cents}
              label={head.label}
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
    </BackPage>
  );
}

/** The tech's balance, words as on their own card, and Close week for someone who settles. */
function BalanceHead({
  cents,
  label,
  note,
  canSend,
  onCloseWeek,
}: {
  cents: number;
  label: string;
  note: string | null;
  /** False on old balances. */
  canSend: boolean;
  onCloseWeek: (() => void) | null;
}) {
  const styles = useStyles();
  return (
    <>
      <Text style={styles.label}>{label}</Text>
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
