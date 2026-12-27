// The person's own balance in one business (F5, ADR 0010), then the jobs behind it (B91).
// Business names wait on B80.
import { formatMoney, isRefused } from "@jovi/shared";
import { AmountCard, FormNote } from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { balanceState, type MyBalance } from "../balance";
import { useMyBalance } from "../hooks/use-my-balance";
import { linesAsk } from "../ledger-lines";
import { openQuestionLine } from "../question-line";
import { LedgerLines } from "./LedgerLines";
import { NotRead } from "./NotRead";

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
  const router = useRouter();
  const ask = linesAsk(actions, businessId, userId);
  const { query, errorCode } = useMyBalance(businessId, userId);
  const { data, isPending } = query;
  const refused = isRefused(data);
  const shown = isRefused(data) ? undefined : data;
  const state = balanceState({ isPending, hasData: data !== undefined, errorCode });
  return (
    <>
      {shown ? (
        <Shown balance={shown} number={number} />
      ) : (
        <>
          {/* Which of two businesses can't be read. */}
          {number === null ? null : <FormNote>{t("money.businessNumber", { number })}</FormNote>}
          <NotRead
            state={refused ? "refused" : state}
            message={t(refused ? "money.refused" : `money.${state === "ready" ? "failed" : state}`)}
            onRetry={() => void query.refetch()}
          />
        </>
      )}
      {ask && !refused ? (
        <LedgerLines
          businessId={ask.businessId}
          techId={ask.techId}
          look={{ balance: shown?.kind }}
          onAskFix={openQuestionLine(ask.businessId, (href) => router.push(href))}
        />
      ) : null}
    </>
  );
}

function Shown({
  balance: { kind, cents },
  number,
}: {
  balance: MyBalance;
  number: number | null;
}) {
  return (
    <AmountCard
      label={t(`money.${kind}`)}
      amount={kind === "settled" ? undefined : formatMoney(cents)}
      line={number === null ? undefined : t("money.businessNumber", { number })}
    />
  );
}
