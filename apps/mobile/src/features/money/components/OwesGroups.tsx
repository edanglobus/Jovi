// Who owes whom in one business, in the new look (B912, design/v4/servlex-look "Money"): techs who owe
// you, techs you owe, then customers who didn't pay. ../owner-balances.ts has the words and the order.
import { tokens } from "@jovi/shared";
import { FormNote, GroupCard, JobRow } from "@jovi/ui";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { t } from "../../../i18n";
import { NotLoaded, useBusinessTimeZone } from "../../shell";
import { useJobsToSettle } from "../hooks/use-jobs-to-settle";
import { useOwnerBalances } from "../hooks/use-owner-balances";
import { useSettle } from "../hooks/use-settle";
import { toSettleRow, unpaidRow } from "../jobs-to-settle";
import { type OwesRow, owesGroups } from "../owner-balances";
import { NoBalances } from "./NoBalances";
import { NotRead } from "./NotRead";
import { SavedLine } from "./SavedLine";
import { SettleConfirm } from "./SettleConfirm";

export function OwesGroups({
  userId,
  businessId,
  actions,
  name,
  settleDay,
}: {
  userId: string;
  businessId: string;
  actions: readonly string[];
  /** The business, for someone who runs more than one. */
  name: string | null;
  /** "Settle-up day is Friday". */
  settleDay: string | null;
}) {
  const router = useRouter();
  const { query, balances, view, saved, canSend } = useOwnerBalances(businessId, actions);
  const timeZone = useBusinessTimeZone(businessId);
  const settle = useSettle({ userId, businessId, isRefused: view.state === "refused" });
  const retry = () => void query.refetch();
  if (!balances) {
    return (
      <View style={BLOCK}>
        {name ? <FormNote>{name}</FormNote> : null}
        {view.state === "failed" ? (
          <NotLoaded what={t("tabs.money")} tab="money" onRetry={retry} />
        ) : (
          <NotRead state={view.state} message={view.message} onRetry={retry} />
        )}
      </View>
    );
  }
  const { owed, owe, settled } = owesGroups(balances, { actions, timeZone, me: userId });
  const isEmpty = view.state === "empty";
  const rowOf = (row: OwesRow) => (
    <Tech
      key={row.techId}
      row={row}
      canSend={canSend}
      onOpen={() => router.push(`/balances/${businessId}/${row.techId}`)}
      onSettle={() => {
        const tech = balances.find((one) => one.techId === row.techId);
        if (tech) settle.open({ ...tech, shortName: row.title });
      }}
    />
  );
  return (
    <View style={BLOCK}>
      {name ? <FormNote>{name}</FormNote> : null}
      <SavedLine saved={saved} onRetry={retry} />
      {settle.note ? <FormNote tone="error">{settle.note}</FormNote> : null}
      {isEmpty ? (
        <NoBalances />
      ) : (
        <>
          <GroupCard
            title={t("money.owner.owedToYou")}
            titleStep="done"
            {...(owed.rows.length > 0 ? { amount: owed.total } : { note: t("money.nobodyOwes") })}
          >
            {owed.rows.map(rowOf)}
          </GroupCard>
          <GroupCard
            title={t("money.owner.youOwe")}
            titleStep="needsTech"
            {...(owe.rows.length > 0 ? { amount: owe.total } : { note: t("money.youOweNobody") })}
          >
            {owe.rows.map(rowOf)}
          </GroupCard>
        </>
      )}
      {settleDay ? <FormNote>{settleDay}</FormNote> : null}
      <Unpaid businessId={businessId} />
      {settled.length > 0 ? (
        <GroupCard title={t("money.settled")}>{settled.map(rowOf)}</GroupCard>
      ) : null}
      <SettleConfirm settle={settle} canSend={canSend} />
    </View>
  );
}

function Tech({
  row: { name, title, line, amount, settle },
  canSend,
  onOpen,
  onSettle,
}: {
  row: OwesRow;
  canSend: boolean;
  onOpen: () => void;
  onSettle: () => void;
}) {
  const words = { avatar: name, title, line, onPress: onOpen };
  if (!settle) return <JobRow {...words} end={{ top: amount }} />;
  return (
    <JobRow
      {...words}
      amount={amount}
      action={{ ...settle, disabled: !canSend, onPress: onSettle }}
    />
  );
}

/** Customers who didn't pay in red, or the plain way to the jobs to settle when none waits. */
function Unpaid({ businessId }: { businessId: string }) {
  const router = useRouter();
  const { query } = useJobsToSettle(businessId);
  const timeZone = useBusinessTimeZone(businessId);
  const unpaid = unpaidRow(query.data, { timeZone, now: new Date() });
  const onPress = () => router.push(`/jobs-to-settle/${businessId}`);
  if (!unpaid) {
    return (
      <GroupCard>
        <JobRow {...toSettleRow(query.data)} hasArrow onPress={onPress} />
      </GroupCard>
    );
  }
  return (
    <GroupCard title={t("money.customersDidntPay")} titleStep="late">
      <JobRow
        title={unpaid.title}
        line={unpaid.line}
        end={{ top: unpaid.amount }}
        hasArrow
        onPress={onPress}
      />
    </GroupCard>
  );
}

const BLOCK = { gap: tokens.space[4] } as const;
