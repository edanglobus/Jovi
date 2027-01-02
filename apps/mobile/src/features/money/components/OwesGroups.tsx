// Money in the new look (B912, B958, design/v4/servlex-look picture 27): the blue bar, three numbers, one list of
// techs and who didn't pay. ../owner-balances.ts has the words and the order.
import { isRefused, tokens } from "@jovi/shared";
import { DayCard, DayNumbers, FormNote, GroupCard, JobRow, TextLink } from "@jovi/ui";
import { useRouter } from "expo-router";
import { View } from "react-native";
import { t } from "../../../i18n";
import { NotLoaded, useBusinessTimeZone } from "../../shell";
import { useJobsToSettle } from "../hooks/use-jobs-to-settle";
import { useMoneyPaid, useNobodyToSettle } from "../hooks/use-money-alone";
import { useOwnerBalances } from "../hooks/use-owner-balances";
import { useSettle } from "../hooks/use-settle";
import { aloneBar, moneyBar, type OwesRow, techRows } from "../owner-balances";
import { NoBalances } from "./NoBalances";
import { NotRead } from "./NotRead";
import { PaidGroup } from "./PaidGroup";
import { PaidLine, PayChecks, usePayChecks } from "./PayChecks";
import { SavedLine } from "./SavedLine";
import { SettleConfirm } from "./SettleConfirm";
import { UnpaidGroup } from "./UnpaidGroup";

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
  const toSettle = useJobsToSettle(businessId).query.data;
  const checks = usePayChecks();
  const isAlone = useNobodyToSettle(businessId);
  const paid = useMoneyPaid(businessId, timeZone, isAlone);
  const retry = () => void query.refetch();
  if (!balances) {
    return (
      <View style={BLOCK}>
        {name ? <FormNote>{name}</FormNote> : null}
        <Unread view={view} onRetry={retry} />
      </View>
    );
  }
  const list = toSettle && !isRefused(toSettle) ? toSettle : undefined;
  const rows = isAlone ? [] : techRows(balances, { actions, timeZone, me: userId });
  const { numbers, ...bar } =
    isAlone && timeZone
      ? aloneBar(list, paid.data, { timeZone, now: new Date() })
      : moneyBar(balances, list, settleDay);
  // Alone, only when both are read: an empty page is never a guess.
  const isNothingPaid = !isAlone || (list !== undefined && paid.data?.lately.length === 0);
  const isEmpty = rows.length === 0 && !list?.groups.length && isNothingPaid;
  const openAll = () => router.push(`/jobs-to-settle/${businessId}`);
  return (
    <View style={BLOCK}>
      {name ? <FormNote>{name}</FormNote> : null}
      <SavedLine saved={saved} onRetry={retry} />
      {settle.note ? <FormNote tone="error">{settle.note}</FormNote> : null}
      <PaidLine note={checks.note} />
      <View style={BAR}>
        <DayCard {...bar} />
        <DayNumbers items={numbers} />
      </View>
      {rows.length === 0 ? null : (
        <GroupCard
          title={t("money.yourTechs")}
          action={<TextLink onPress={openAll}>{t("money.toSettle.title")}</TextLink>}
        >
          {rows.map((row) => (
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
          ))}
        </GroupCard>
      )}
      <UnpaidGroup
        list={list}
        look={{ timeZone, now: new Date(), actions }}
        canSend={canSend}
        onMarkPaid={checks.show}
        onAll={openAll}
      />
      <PaidGroup paid={paid} timeZone={timeZone} />
      {isEmpty ? <NoBalances isAlone={isAlone} /> : null}
      <SettleConfirm settle={settle} canSend={canSend} />
      <PayChecks checks={checks} businessId={businessId} canSend={canSend} />
    </View>
  );
}

function Unread({
  view: { state, message },
  onRetry,
}: {
  view: ReturnType<typeof useOwnerBalances>["view"];
  onRetry: () => void;
}) {
  if (state === "failed") {
    return <NotLoaded what={t("tabs.money")} tab="money" onRetry={onRetry} />;
  }
  return <NotRead state={state} message={message} onRetry={onRetry} />;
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
  if (!settle) return <JobRow {...words} {...(amount !== undefined && { end: { top: amount } })} />;
  return (
    <JobRow
      {...words}
      amount={amount}
      action={{ ...settle, disabled: !canSend, onPress: onSettle }}
    />
  );
}

const BLOCK = { gap: tokens.space[4] } as const;
const BAR = { gap: tokens.space[2] } as const;
