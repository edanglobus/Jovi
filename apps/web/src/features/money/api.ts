// The money page's API calls through the web's typed client. A failure throws its error code.
import {
  getSettlement,
  listBalances,
  listFixRequests,
  listLedgerEntries,
  listSettlements,
} from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";
import { HISTORY_PAGE_SIZE, LINES_PAGE_SIZE } from "./money";
import { FIX_REQUESTS_PAGE_SIZE } from "./questions";

/** Every money query of one business sits under this key, so a settle-up reads them all again. */
export const moneyKey = (businessId: string) => ["money", businessId] as const;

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
