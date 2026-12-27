// One tech's balance and lines, opened from the owner's Balances (F5 "the tech sees the same
// screen", B89): what is owed, the jobs behind it, and Settle up in the thumb's reach for someone
// who settles. Spec: agent-os/specs/2026-12-15-0630-owner-balances
import { type Cents, formatMoney, type PermissionKey, tokens } from "@jovi/shared";
import { AmountCard, Button, FormNote, PageFooter } from "@jovi/ui";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useSignedIn } from "../../auth";
import { useSettleUpWeekday } from "../../business-settings";
import { BackPage } from "../../shell";
import { myBalance } from "../balance";
import { LedgerLines } from "../components/LedgerLines";
import { NotRead } from "../components/NotRead";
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
  const { bottom } = useSafeAreaInsets();
  const { query, balances, view, saved, canSend } = useOwnerBalances(businessId, actions);
  const isRefused = view.state === "refused";
  const settle = useSettle({ userId, businessId, techId, isRefused });
  const head = techBalanceHead(balances, techId);
  const tech = head?.row ?? null;
  const row = view.rows.find((one) => one.techId === techId);
  const business = { [businessId]: actions };
  const weekday = useSettleUpWeekday(settleDayBusiness(business));
  const settleDay = settleDayLine(business, weekday);
  return (
    <BackPage
      title={head?.name ?? t("money.owner.oneBalance")}
      {...(settleDay && { subtitle: settleDay })}
      parent={{ label: t("tabs.money"), href: "/money" }}
      footer={
        tech !== null && canCloseWeek(actions, tech.balanceCents) ? (
          <PageFooter bottomInset={bottom}>
            <Button disabled={!canSend} onPress={() => settle.open(tech)}>
              {t("money.owner.settleUp")}
            </Button>
          </PageFooter>
        ) : undefined
      }
    >
      <ScrollView contentContainerStyle={styles.content}>
        <SavedLine saved={saved} onRetry={() => void query.refetch()} />
        {settle.note ? <FormNote tone="error">{settle.note}</FormNote> : null}
        {head ? (
          <AmountCard
            label={head.label}
            amount={head.cents === 0 ? undefined : formatMoney(Math.abs(head.cents) as Cents)}
            line={row?.line ?? undefined}
          />
        ) : (
          <NotRead state={view.state} message={view.message} onRetry={() => void query.refetch()} />
        )}
        {isRefused ? null : (
          <LedgerLines
            businessId={businessId}
            techId={techId}
            look={{
              isOwner: true,
              balance: balances ? myBalance(balances, techId).kind : undefined,
            }}
          />
        )}
      </ScrollView>
      <SettleConfirm settle={settle} canSend={canSend} />
    </BackPage>
  );
}

const styles = StyleSheet.create({
  content: { gap: tokens.space[4], paddingBottom: tokens.space[6] },
});
