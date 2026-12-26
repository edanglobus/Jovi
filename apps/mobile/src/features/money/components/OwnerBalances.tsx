// Who owes you in one business (design v4 phone-money): the total, then one row per tech with
// Settle up. A tap on the words opens that tech's balance and lines. Words, order and who may
// settle come from ../owner-balances.ts.
import { tokens } from "@jovi/shared";
import { Button, Card, FormNote, GroupCard, ListRow } from "@jovi/ui";
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { t } from "../../../i18n";
import { useOwnerBalances } from "../hooks/use-owner-balances";
import { useSettle } from "../hooks/use-settle";
import { balancesTotal } from "../owner-balances";
import { NoBalances } from "./NoBalances";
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
  const { query, view, saved, canSend } = useOwnerBalances(businessId, actions);
  const settle = useSettle({ userId, businessId });
  const isEmpty = view.state === "empty";
  const total = query.data ? balancesTotal(query.data) : null;
  const underTotal = isEmpty ? t("money.owner.nothingOpen") : total?.youOwe;
  const settleWith = (techId: string) => {
    const tech = query.data?.find((one) => one.techId === techId);
    if (tech) settle.open(tech);
  };
  return (
    <View style={styles.block}>
      {number === null ? null : <FormNote>{t("money.businessNumber", { number })}</FormNote>}
      {(isEmpty || view.state === "ready") && total ? (
        <>
          <SavedLine saved={saved} onRetry={() => void query.refetch()} />
          <Card accessible>
            <Text style={styles.small}>{t("money.owner.owedToYou")}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.amount}>
              {total.owedToYou}
            </Text>
            {underTotal ? <Text style={styles.small}>{underTotal}</Text> : null}
          </Card>
          <ToSettleRow businessId={businessId} />
        </>
      ) : (
        <NotReady
          message={view.message ?? ""}
          onRetry={
            view.state === "offline" || view.state === "failed" ? () => void query.refetch() : null
          }
        />
      )}
      {settle.note ? <FormNote tone="error">{settle.note}</FormNote> : null}
      {view.rows.length > 0 ? (
        <GroupCard title={t("money.owner.settleUp")}>
          {view.rows.map((row) => (
            <ListRow
              key={row.techId}
              avatar={row.name}
              title={row.title}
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

/** Loading, offline or a failed read with no list; Try again where a read failed. */
function NotReady({ message, onRetry }: { message: string; onRetry: (() => void) | null }) {
  return (
    <Card>
      <View style={styles.state}>
        <FormNote>{message}</FormNote>
        {onRetry ? (
          <Button variant="secondary" size="md" onPress={onRetry}>
            {t("money.retry")}
          </Button>
        ) : null}
      </View>
    </Card>
  );
}

const { text } = tokens.color.semantic;

const styles = StyleSheet.create({
  block: { gap: tokens.space[4] },
  state: { gap: tokens.space[3] },
  small: { ...tokens.text.bodySmall, color: text.tertiary },
  amount: { ...tokens.text.display, fontVariant: ["tabular-nums"], color: text.primary },
});
