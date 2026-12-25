// Unpaid money and estimates on Insights (B593, design/v4/insights/phone-insights.png), as of today: the read
// and what the card says. The API decides every number.
// Spec: agent-os/specs/2026-12-25-1946-phone-insights-cards
import {
  getMoneyToActOn,
  isRefused,
  type MoneyToActOn,
  refusedOf,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";
import { t } from "../../i18n";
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

interface MoneyRow {
  id: string;
  title: string;
  line?: string;
}

function unpaidRow({ title }: MoneyToActOn["unpaid"]): MoneyRow {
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

function estimatesRow({ title, results }: MoneyToActOn["estimates"]): MoneyRow {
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
  rows: MoneyRow[];
  /** The rows are from before. */
  note: string | null;
  /** Nothing could be read: the words of the button that asks again. */
  retry: string | null;
}

/** Null: no card. `earlier`: the page shows a month before the running one. */
export function moneyToActOnCard(input: {
  read: Read<MoneyToActOn>;
  earlier: boolean;
}): MoneyToActOnCard | null {
  const { data, errorCode } = input.read;
  if (isRefused(data)) return null;
  const card = { title: input.earlier ? t("insights.today") : null, note: null, retry: null };
  if (data) {
    const rows = [unpaidRow(data.unpaid), estimatesRow(data.estimates)];
    return { ...card, rows, note: staleLine(errorCode) };
  }
  if (errorCode === null) return { ...card, rows: [{ id: "loading", title: loadingBody().text }] };
  const rows = [{ id: "failed", title: t("insights.toActOnError") }];
  return { ...card, rows, retry: t("myMonth.retry") };
}
