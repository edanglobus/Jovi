// The dashboard's API calls through the web's typed client. A failure throws its error code.
import { getBoard, listBalances } from "@jovi/shared";
import { getApi } from "../../api";
import { valueOrThrow } from "../../api-failure";

export { codeOf } from "../../api-failure";

export const readBoard = async (businessId: string) =>
  valueOrThrow(await getApi().call(getBoard, { query: { businessId } }));

export const readBalances = async (businessId: string) =>
  valueOrThrow(await getApi().call(listBalances, { query: { businessId } })).balances;
