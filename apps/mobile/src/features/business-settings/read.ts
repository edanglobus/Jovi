// Business settings' reads (B476): one key per read, so Money's settle-up day, the page and the edit
// pages see the same answer. A refusal is an answer (`Refused`), never an error.
import {
  type ApiClient,
  type ApiResult,
  getBusinessDetails,
  getBusinessSplit,
  type Refused,
  refusedOf,
  valueOrThrow,
} from "@jovi/shared";
import { queryOptions } from "@tanstack/react-query";

type Call = ApiClient["call"];

/** One read as the pages see it. */
export interface Read<T> {
  data: T | Refused | undefined;
  errorCode: string | null;
}

/** The token's actions per business. */
export type Businesses = Readonly<Record<string, readonly string[]>>;

/** What the token allows here. Display only: the API checks each call. */
export function accessOf(businessId: string, businesses: Businesses) {
  const actions = businesses[businessId] ?? [];
  return { business: actions.includes("business.manage"), team: actions.includes("team.manage") };
}
export type Access = ReturnType<typeof accessOf>;

const answerOf = <T>(answer: ApiResult<T>): T | Refused =>
  refusedOf(answer) ?? valueOrThrow(answer);

export const detailsKey = (businessId: string) => ["businessDetails", businessId] as const;
export const splitKey = (businessId: string) => ["businessSplit", businessId] as const;

export const detailsOptions = (call: Call, businessId: string) =>
  queryOptions({
    queryKey: detailsKey(businessId),
    queryFn: async () => {
      const answer = answerOf(await call(getBusinessDetails, { params: { businessId } }));
      return "refused" in answer ? answer : answer.business;
    },
  });

export const splitOptions = (call: Call, businessId: string) =>
  queryOptions({
    queryKey: splitKey(businessId),
    queryFn: async () => {
      const answer = answerOf(await call(getBusinessSplit, { params: { businessId } }));
      return "refused" in answer ? answer : answer.split;
    },
  });
