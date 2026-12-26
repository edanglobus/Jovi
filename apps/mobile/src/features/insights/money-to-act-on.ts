// Unpaid money and estimates on Insights (B593, design/v4/insights/phone-insights.png), as of today: the read
// and what their card says, with the row of customers who come back under them (B465). The API decides every number.
// Spec: agent-os/specs/2026-12-25-1946-phone-insights-cards
import {
  getMoneyToActOn,
  isRefused,
  type MoneyToActOn,
  refusedOf,
  unlessRefused,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";
import type { ComeBackRow } from "./customers-back";
import type { ActOnRow } from "./insights";
import {
  dollars,
  loadingBody,
  type OwnAsk,
  ownPayKey,
  ownPayLife,
  type Read,
  staleLine,
} from "./own-pay";

/** No month in the key: the numbers are today's under every month. */
export const moneyToActOnOptions = (ask: OwnAsk) => {
  const { call, userId, businessId, canOpen, isFront } = ask;
  return queryOptions({
    queryKey: [...ownPayKey(userId), "toActOn", businessId],
    enabled: canOpen && isFront,
    queryFn: async () => {
      const answer = await call(getMoneyToActOn, { query: { businessId } });
      return refusedOf(answer) ?? valueOrThrow(answer);
    },
    ...ownPayLife,
  });
};

function unpaidRow({ title }: MoneyToActOn["unpaid"]): ActOnRow {
  const id = "unpaid";
  if (title.kind === "nothing_unpaid") return { id, title: t("insights.nothingUnpaid") };
  return {
    id,
    title: t("insights.unpaidAmount", { amount: dollars(title.totalCents) }),
    ...(title.olderCents > 0 && {
      line: t("insights.forOverMonth", { amount: dollars(title.olderCents) }),
    }),
  };
}

function estimatesRow({ title, results }: MoneyToActOn["estimates"]): ActOnRow {
  const id = "estimates";
  if (title.kind === "no_estimates") return { id, title: t("insights.noEstimates") };
  const waiting = results.find((row) => row.result === "waiting" && row.estimates > 0);
  const amount = waiting && dollars(waiting.totalCents);
  const only = title.counted === 1 && results.find((row) => row.estimates > 0);
  if (only) {
    return { id, title: t(`insights.oneEstimate.${only.result}`), ...(amount && { line: amount }) };
  }
  const words = t("insights.becameJobs", { count: title.becameJobs, counted: title.counted });
  if (!waiting || !amount) return { id, title: words };
  return {
    id,
    title: t("insights.estimatesWaiting", { count: waiting.estimates }),
    line: t("insights.waitingLine", { amount, words }),
  };
}

export interface MoneyToActOnCard {
  /** On an earlier month: the numbers are still today's. */
  title: string | null;
  rows: ActOnRow[];
  /** The rows are from before. */
  note: string | null;
}

function moneyRows({ data, errorCode }: Read<MoneyToActOn>): ActOnRow[] {
  const money = unlessRefused(data);
  if (money) return [unpaidRow(money.unpaid), estimatesRow(money.estimates)];
  return errorCode === null
    ? [{ id: "loading", title: loadingBody().text }]
    : [{ id: "failed", title: t("insights.toActOnError"), retry: t("myMonth.retry") }];
}

/**
 * Null: no card. `earlier`: the page shows a month before the running one. `comeBack` null: that read is
 * refused. With both reads on their way there is one row for both.
 */
export function moneyToActOnCard(input: {
  read: Read<MoneyToActOn>;
  comeBack: ComeBackRow | null;
  earlier: boolean;
}): MoneyToActOnCard | null {
  const { read, comeBack, earlier } = input;
  if (isRefused(read.data)) return null;
  const isLoading = read.data === undefined && read.errorCode === null;
  const second = comeBack && !(isLoading && comeBack.isLoading) ? [comeBack.row] : [];
  return {
    title: earlier ? t("insights.today") : null,
    rows: [...moneyRows(read), ...second],
    note: (read.data && staleLine(read.errorCode)) ?? comeBack?.note ?? null,
  };
}
