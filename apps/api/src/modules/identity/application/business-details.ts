// Business details (F18, B113): the name, phone, address and time zone customer messages and
// receipts show.
import { type BusinessDetails, err, ok, type Result } from "@jovi/shared";
import type {
  BusinessDetailsChange,
  BusinessDetailsRepo,
  BusinessTaxRateRepo,
  BusinessTimeZoneRepo,
} from "./ports";

export type UpdateBusinessDetailsError =
  | "not_found"
  | "unknown_time_zone"
  | "invalid_name"
  | "invalid_address"
  | "invalid_google_place"
  | "invalid_tax_rate";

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

// B164: every active member reads the zone; the database checks the membership live.
export const getBusinessTimeZone =
  ({ businesses }: { businesses: BusinessTimeZoneRepo }) =>
  async (
    userId: string,
    businessId: string,
  ): Promise<Result<{ timeZone: string }, "not_found">> => {
    const timeZone = await businesses.timeZone(userId, businessId);
    return timeZone === null ? err("not_found") : ok({ timeZone });
  };

// B597: who prices jobs reads only the rate; the database checks the action live.
export const getBusinessTaxRate =
  ({ businesses }: { businesses: BusinessTaxRateRepo }) =>
  async (
    userId: string,
    businessId: string,
  ): Promise<Result<{ taxBasisPoints: number | null }, "not_found">> => {
    const answer = await businesses.taxRate(userId, businessId);
    return answer.outcome === "found"
      ? ok({ taxBasisPoints: answer.taxBasisPoints })
      : err("not_found");
  };
