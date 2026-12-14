// The dashboard's API calls through the web's typed client. A failure throws its error code,
// because TanStack Query reads failures from throws.
import { type ApiResult, getBoard, listBalances } from "@jovi/shared";
import { getApi } from "../../api";

export class ApiFailure extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

function valueOrThrow<T>(result: ApiResult<T>): T {
  if (!result.ok) throw new ApiFailure(result.error.code);
  return result.value;
}

export const codeOf = (error: unknown): string | null =>
  error instanceof ApiFailure ? error.code : null;

export const readBoard = async (businessId: string) =>
  valueOrThrow(await getApi().call(getBoard, { query: { businessId } }));

export const readBalances = async (businessId: string) =>
  valueOrThrow(await getApi().call(listBalances, { query: { businessId } })).balances;
