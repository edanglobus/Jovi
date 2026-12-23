// Owner onboarding (F18): the business, its owner and roles, then the trade pack's job types.
// Both steps are idempotent, so a device retry with the same id finishes a half-done signup.
// With another trade the first pack stays (jobs.load_trade_pack, B471).
import {
  type Business,
  err,
  type JobType,
  ok,
  type Result,
  type TradePackKey,
  tradePacks,
} from "@jovi/shared";
import type { BusinessesRepo, JobTypesLoader, NewBusinessRow } from "./ports";

export interface NewBusiness extends NewBusinessRow {
  tradePack: TradePackKey;
}

export type CreateBusinessError =
  | "business_id_taken"
  | "phone_not_verified"
  | "unknown_time_zone"
  | "business_limit_reached"
  | "phone_taken";

export interface CreateBusinessDeps {
  businesses: BusinessesRepo;
  jobTypes: JobTypesLoader;
}

export const createBusiness =
  ({ businesses, jobTypes }: CreateBusinessDeps) =>
  async (
    userId: string,
    { tradePack, ...row }: NewBusiness,
  ): Promise<Result<{ business: Business; jobTypes: JobType[] }, CreateBusinessError>> => {
    const saved = await businesses.create(userId, row);
    if (!("business" in saved)) {
      return err(saved.outcome === "id_taken" ? "business_id_taken" : saved.outcome);
    }
    const types = await jobTypes.loadTradePack(userId, saved.business.id, tradePacks[tradePack]);
    return ok({ business: saved.business, jobTypes: types });
  };
