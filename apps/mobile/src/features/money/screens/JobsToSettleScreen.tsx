// Jobs to settle in one business (B670, design v4 phone-12, phone-13): who owes what, by customers and
// by tech. Words and states come from ../jobs-to-settle.ts.
import {
  isAllSettled,
  type JobsToSettle,
  type SettleListSide,
  settleGroupsOf,
  settleListSides,
  settleSideOf,
  tokens,
} from "@jovi/shared";
import { EmptyRow, FilterChips, FormNote, GroupCard, NewGroups } from "@jovi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "../../../i18n";
import { useIsNewLook } from "../../appearance";
import { useOffline, useSignedIn } from "../../auth";
import { MarkPaidCheck, type PaidNote } from "../../invoices";
import { MarkJobPaid } from "../../not-paid";
import { BackPage, ReadNote, useBusinessTimeZone } from "../../shell";
import { SavedLine } from "../components/SavedLine";
import { SettleConfirm } from "../components/SettleConfirm";
import { SettleGroups } from "../components/SettleGroups";
import { useJobsToSettle } from "../hooks/use-jobs-to-settle";
import { useSettle } from "../hooks/use-settle";
import { jobsToSettleKey, type SettleLook, type ToPay, toSettleView } from "../jobs-to-settle";

export function JobsToSettleScreen() {
  const signedIn = useSignedIn();
  const { businessId = "" } = useLocalSearchParams<{ businessId?: string }>();
  const actions = signedIn?.businesses[businessId] ?? [];
  const { bottom } = useSafeAreaInsets();
  const isNewLook = useIsNewLook();
  const page = (
    <BackPage
      title={t("money.toSettle.title")}
      subtitle={t("money.toSettle.subtitle")}
      parent={{ label: t("tabs.money"), href: "/money" }}
    >
      <ScrollView
        contentContainerStyle={{ gap: tokens.space[4], paddingBottom: bottom + tokens.space[6] }}
      >
        {signedIn && actions.includes("balance.view_all") ? (
          // The key: another person or business starts clean.
          <ToSettle
            key={`${signedIn.userId}/${businessId}`}
            userId={signedIn.userId}
            businessId={businessId}
            actions={actions}
          />
        ) : (
          <ReadNote text={t("money.toSettle.refused")} />
        )}
      </ScrollView>
    </BackPage>
  );
  return isNewLook ? <NewGroups>{page}</NewGroups> : page;
}

type Place = { userId: string; businessId: string };

function ToSettle({ actions, ...place }: Place & { actions: readonly string[] }) {
  const { query, errorCode } = useJobsToSettle(place.businessId);
  const { data, isPending, dataUpdatedAt } = query;
  const timeZone = useBusinessTimeZone(place.businessId);
  const offline = useOffline();
  const look = { timeZone, now: new Date(), actions };
  const view = toSettleView({ data, isPending, dataUpdatedAt, errorCode }, offline, look);
  const retry = { label: t("money.retry"), onPress: () => void query.refetch() };
  if (view.state === "waiting") {
    return <ReadNote text={view.message} {...(view.canRetry && { retry })} />;
  }
  return (
    <>
      <SavedLine saved={view.saved} onRetry={retry.onPress} />
      {/* On its own, so a refusal also drops an open sheet with its number and amount. */}
      <List list={view.list} look={look} canSend={view.canSend} {...place} />
    </>
  );
}

function List({
  list,
  look,
  canSend,
  userId,
  businessId,
}: Place & { list: JobsToSettle; look: SettleLook; canSend: boolean }) {
  const router = useRouter();
  const [picked, setPicked] = useState<SettleListSide>("all");
  const settle = useSettle({ userId, businessId });
  const queryClient = useQueryClient();
  const [toPay, setToPay] = useState<ToPay | null>(null);
  const [note, setNote] = useState<PaidNote | null>(null);
  const showCheck = (next: ToPay | null, said: PaidNote | null = null) => {
    setToPay(next);
    setNote(said);
  };
  const sides = settleListSides(list);
  const side = settleSideOf(list, picked);
  return (
    <>
      {settle.note ? <FormNote tone="error">{settle.note}</FormNote> : null}
      {note ? (
        <FormNote announce tone={note.isError ? "error" : "neutral"}>
          {note.text}
        </FormNote>
      ) : null}
      {isAllSettled(list) ? (
        <GroupCard>
          <EmptyRow
            tone="done"
            title={t("money.toSettle.allSettled")}
            body={t("money.toSettle.allSettledBody")}
          />
        </GroupCard>
      ) : (
        <>
          <FilterChips
            label={t("money.toSettle.filter")}
            chips={sides.map((id) => ({
              id,
              label: t(`money.toSettle.side.${id}`, { count: list.counts[id] }),
              on: id === side,
            }))}
            onPress={(id) => setPicked(sides.find((one) => one === id) ?? "all")}
          />
          <SettleGroups
            groups={settleGroupsOf(list, side)}
            look={look}
            canSend={canSend}
            onSettleUp={settle.open}
            onMarkPaid={showCheck}
            onTech={(techId) => router.push(`/balances/${businessId}/${techId}`)}
          />
        </>
      )}
      <SettleConfirm settle={settle} canSend={canSend} />
      {toPay && "job" in toPay ? (
        <MarkJobPaid
          businessId={businessId}
          job={toPay.job}
          canSend={canSend}
          onClose={(said) => showCheck(null, said)}
        />
      ) : null}
      {toPay && "invoice" in toPay ? (
        <MarkPaidCheck
          businessId={businessId}
          invoice={toPay.invoice}
          canSend={canSend}
          onChanged={() =>
            void queryClient.invalidateQueries({ queryKey: jobsToSettleKey(businessId) })
          }
          onClose={(said) => showCheck(null, said)}
        />
      ) : null}
    </>
  );
}
