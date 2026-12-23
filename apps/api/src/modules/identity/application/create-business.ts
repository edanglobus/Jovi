// Owner onboarding (F18): the business, its owner and roles, then the trade pack's job types.
// Both steps are idempotent, so a device retry with the same id finishes a half-done signup.
// The saved trade picks the pack, so a retry with another trade loads the first one's (B471, B537).
import { type Business, err, type JobType, ok, type Result, tradePacks } from "@jovi/shared";
import type { BusinessesRepo, JobTypesLoader, NewBusinessRow } from "./ports";

export type NewBusiness = NewBusinessRow;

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
    input: NewBusiness,
  ): Promise<Result<{ business: Business; jobTypes: JobType[] }, CreateBusinessError>> => {
    const saved = await businesses.create(userId, input);
    if (!("business" in saved)) {
      return err(saved.outcome === "id_taken" ? "business_id_taken" : saved.outcome);
    }
    // A business from before has no trade: the pack it was sent loads, as then.
    const pack = tradePacks[saved.trade ?? input.tradePack];
    const types = await jobTypes.loadTradePack(userId, saved.business.id, pack);
    return ok({ business: saved.business, jobTypes: types });
  };
