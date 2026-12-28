// Who owes you in one business (design v4 phone-money): the total, then one row per tech with
// Settle up. A tap on the words opens that tech's balance and lines. Words, order and who may
// settle come from ../owner-balances.ts.
import { tokens } from "@jovi/shared";
import { AmountCard, Button, FormNote, GroupCard, ListRow } from "@jovi/ui";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { t } from "../../../i18n";
import { useOwnerBalances } from "../hooks/use-owner-balances";
import { useSettle } from "../hooks/use-settle";
import { balancesTotal } from "../owner-balances";
import { NoBalances } from "./NoBalances";
import { NotRead } from "./NotRead";
import { SavedLine } from "./SavedLine";
import { SettleConfirm } from "./SettleConfirm";
import { ToSettleRow } from "./ToSettleRow";

export function OwnerBalances({
  userId,
  businessId,
  actions,
  number,
}: {
  userId: string;
  businessId: string;
  actions: readonly string[];
  /** "Business 1", "Business 2" when the person runs more than one (names wait on B80). */
  number: number | null;
}) {
  const router = useRouter();
  const { query, balances, view, saved, canSend } = useOwnerBalances(businessId, actions);
  const settle = useSettle({ userId, businessId, isRefused: view.state === "refused" });
  const isEmpty = view.state === "empty";
  const total = balances ? balancesTotal(balances) : null;
  const underTotal = isEmpty ? t("money.owner.nothingOpen") : total?.youOwe;
  const settleWith = (techId: string) => {
    const tech = balances?.find((one) => one.techId === techId);
    if (tech) settle.open(tech);
  };
  return (
    <View style={styles.block}>
      {number === null ? null : <FormNote>{t("money.businessNumber", { number })}</FormNote>}
      {(isEmpty || view.state === "ready") && total ? (
        <>
          <SavedLine saved={saved} onRetry={() => void query.refetch()} />
          <AmountCard
            label={t("money.owner.owedToYou")}
            amount={total.owedToYou}
            line={underTotal ?? undefined}
          />
          <ToSettleRow businessId={businessId} />
        </>
      ) : (
        <NotRead state={view.state} message={view.message} onRetry={() => void query.refetch()} />
      )}
      {settle.note ? <FormNote tone="error">{settle.note}</FormNote> : null}
      {view.rows.length > 0 ? (
        <GroupCard title={t("money.owner.settleUp")}>
          {view.rows.map((row) => (
            <ListRow
              key={row.techId}
              avatar={row.name}
              title={row.title}
              spokenTitle={row.spoken}
              line={row.line ?? undefined}
              onPress={() => router.push(`/balances/${businessId}/${row.techId}`)}
              end={
                row.settle ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!canSend}
                    aria-label={row.settle.spoken}
                    onPress={() => settleWith(row.techId)}
                  >
                    {row.settle.label}
                  </Button>
                ) : null
              }
            />
          ))}
        </GroupCard>
      ) : null}
      {isEmpty ? <NoBalances /> : null}
      <SettleConfirm settle={settle} canSend={canSend} />
    </View>
  );
}

const styles = StyleSheet.create({ block: { gap: tokens.space[4] } });
