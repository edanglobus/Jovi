// The money page's API calls through the web's typed client. A failure throws its error code.
import {
  getJobsToSettle,
  getSettlement,
  listBalances,
  listFixRequests,
  listLedgerEntries,
  listSettlements,
  readMoneyPaid,
  valueOrThrow,
} from "@jovi/shared";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { getApi } from "../../api";
import { HISTORY_PAGE_SIZE, LINES_PAGE_SIZE } from "./money";
import { FIX_REQUESTS_PAGE_SIZE } from "./questions";

/** Every money query of one business sits under this key, so a settle-up reads them all again. */
export const moneyKey = (businessId: string) => ["money", businessId] as const;

/** Under ["jobs"], so every job action and Mark paid reads the list again; a settle-up asks for it too. */
const jobsToSettleKey = (businessId: string) => ["jobs", "to-settle", businessId] as const;

/** Every job with open money (B670): the list, and its count in Money. */
export const jobsToSettleQuery = (businessId: string | null) =>
  queryOptions({
    queryKey: jobsToSettleKey(businessId ?? ""),
    queryFn: async () =>
      valueOrThrow(
        await getApi().call(getJobsToSettle, { query: { businessId: businessId as string } }),
      ),
    enabled: businessId !== null,
    staleTime: 0,
  });

/** What customers paid, for an owner who works alone (B1018). Under the jobs to settle: Mark paid reads both again. */
export const moneyPaidQuery = (businessId: string | null, timeZone: string | null) =>
  queryOptions({
    queryKey: [...jobsToSettleKey(businessId ?? ""), "paid"],
    queryFn: () =>
      readMoneyPaid(getApi().call, {
        businessId: businessId as string,
        timeZone: timeZone as string,
        now: new Date(),
      }),
    enabled: businessId !== null && timeZone !== null,
    staleTime: 0,
  });

/** All a settle-up changes: balances, lines, history and the jobs to settle. */
export const readSettledAgain = async (client: QueryClient, businessId: string): Promise<void> => {
  await Promise.all([
    client.invalidateQueries({ queryKey: moneyKey(businessId) }),
    client.invalidateQueries({ queryKey: jobsToSettleKey(businessId) }),
  ]);
};

export const readBalances = async (businessId: string) =>
  valueOrThrow(await getApi().call(listBalances, { query: { businessId } }));

/** One page of a tech's open lines; `cursor` only when asking the next page. */
export const readLines = async (businessId: string, techId: string, cursor?: string) =>
  valueOrThrow(
    await getApi().call(listLedgerEntries, {
      query: { businessId, techId, limit: LINES_PAGE_SIZE, ...(cursor && { cursor }) },
    }),
  );

/** A tech's newest settlements for the history. */
export const readSettlements = async (businessId: string, techId: string) =>
  valueOrThrow(
    await getApi().call(listSettlements, {
      query: { businessId, techId, limit: HISTORY_PAGE_SIZE },
    }),
  );

export const readSettlement = async (businessId: string, settlementId: string) =>
  valueOrThrow(
    await getApi().call(getSettlement, { params: { settlementId }, query: { businessId } }),
  );

/** One page of every tech's open fix requests, newest first; `cursor` only for the next page. */
export const readFixRequests = async (businessId: string, cursor?: string) =>
  valueOrThrow(
    await getApi().call(listFixRequests, {
      query: {
        businessId,
        state: "open",
        limit: FIX_REQUESTS_PAGE_SIZE,
        ...(cursor && { cursor }),
      },
    }),
  );
