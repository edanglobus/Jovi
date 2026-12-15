// Business details (F18, B113): the name, phone, address and time zone customer messages and
// receipts show.
import { type BusinessDetails, err, ok, type Result } from "@jovi/shared";
import type { BusinessDetailsChange, BusinessDetailsRepo } from "./ports";

export type UpdateBusinessDetailsError =
  | "not_found"
  | "unknown_time_zone"
  | "invalid_name"
  | "invalid_address";

export const getBusinessDetails =
  ({ businesses }: { businesses: BusinessDetailsRepo }) =>
  async (
    userId: string,
    businessId: string,
  ): Promise<Result<{ business: BusinessDetails }, "not_found">> => {
    const answer = await businesses.details(userId, businessId);
    return answer.outcome === "found" ? ok({ business: answer.business }) : err("not_found");
  };

export const updateBusinessDetails =
  ({ businesses }: { businesses: BusinessDetailsRepo }) =>
  async (
    userId: string,
    businessId: string,
    change: BusinessDetailsChange,
  ): Promise<Result<{ business: BusinessDetails }, UpdateBusinessDetailsError>> => {
    const answer = await businesses.update(userId, businessId, change);
    return answer.outcome === "updated" ? ok({ business: answer.business }) : err(answer.outcome);
  };
