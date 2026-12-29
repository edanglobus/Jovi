// A tech's own balance in one business, in the new look (B912, design/v4/servlex-look "Tech, money"): who
// owes whom by name, why, and the jobs behind it.
import { formatMoney, isRefused } from "@jovi/shared";
import { AmountCard, FormNote } from "@jovi/ui";
import { useRouter } from "expo-router";
import { t } from "../../../i18n";
import { balanceState, type MyBalance } from "../balance";
import { useMyBalance } from "../hooks/use-my-balance";
import { linesAsk } from "../ledger-lines";
import { openQuestionLine } from "../question-line";
import { NotRead } from "./NotRead";
import { WhyLines } from "./WhyLines";

export function OwnBalance({
  businessId,
  userId,
  actions,
  name,
  isOneOfMore,
}: {
  businessId: string;
  userId: string;
  actions: readonly string[];
  /** The business; null while it is not read. */
  name: string | null;
  /** The person has more than one business. */
  isOneOfMore: boolean;
}) {
  const router = useRouter();
  const { query, errorCode } = useMyBalance(businessId, userId);
  const { data, isPending } = query;
  const refused = isRefused(data);
  const shown = isRefused(data) ? undefined : data;
  const ask = refused ? null : linesAsk(actions, businessId, userId);
  const state = balanceState({ isPending, hasData: data !== undefined, errorCode });
  return (
    <>
      {shown ? (
        <Amount balance={shown} name={name} />
      ) : (
        <>
          {/* Which of two businesses can't be read. */}
          {isOneOfMore && name ? <FormNote>{name}</FormNote> : null}
          <NotRead
            state={refused ? "refused" : state}
            message={t(refused ? "money.refused" : `money.${state === "ready" ? "failed" : state}`)}
            onRetry={() => void query.refetch()}
          />
        </>
      )}
      {ask ? (
        <WhyLines
          {...ask}
          look={{ techFirst: null, balance: shown?.kind }}
          onAskFix={openQuestionLine(ask.businessId, (href) => router.push(href))}
        />
      ) : null}
    </>
  );
}

const WITH_NAME = {
  you_owe: "money.youOweBusiness",
  owed_to_you: "money.businessOwesYou",
} as const;
const WHY = { you_owe: "money.youOwe.why", owed_to_you: "money.owedToYou.why" } as const;

function Amount({ balance: { kind, cents }, name }: { balance: MyBalance; name: string | null }) {
  if (kind === "settled") {
    return <AmountCard label={t("money.settled")} line={name ?? undefined} />;
  }
  return (
    <AmountCard
      label={name === null ? t(`money.${kind}`) : t(WITH_NAME[kind], { name })}
      amount={formatMoney(cents)}
      line={t(WHY[kind])}
    />
  );
}
