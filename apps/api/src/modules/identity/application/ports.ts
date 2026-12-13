// What the identity use cases need from the outside. Adapters implement these.
import type { Business, JobType, TradePack } from "@jovi/shared";

export interface NewBusinessRow {
  id: string;
  name: string;
  timeZone: string;
  defaultTechPercent: number;
}

export type CreateBusinessOutcome =
  | { outcome: "created" | "existing"; business: Business }
  | { outcome: "id_taken" | "phone_not_verified" | "unknown_time_zone" };

export interface BusinessesRepo {
  /** Creates the business owned by the caller, or answers the one they already made. */
  create(userId: string, business: NewBusinessRow): Promise<CreateBusinessOutcome>;
}

/** The jobs module loads job types; identity only asks for it (wired in app.ts). */
export interface JobTypesLoader {
  loadTradePack(userId: string, businessId: string, pack: TradePack): Promise<JobType[]>;
}
