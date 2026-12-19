// Trade packs: job types and custom fields as data, loaded into a business at signup.
import { locksmithPack } from "./locksmith";
import type { TradePack } from "./schema";

export {
  type FieldDefinition,
  fieldDefinitionSchema,
  type JobTypeTemplate,
  jobTypeTemplateSchema,
  type TradePack,
  tradePackSchema,
} from "./schema";

export const tradePackKeys = ["locksmith"] as const;
export type TradePackKey = (typeof tradePackKeys)[number];

export const tradePacks: Record<TradePackKey, TradePack> = { locksmith: locksmithPack };

// Spec: agent-os/specs/2026-12-15-2100-edit-job-types
/** Icons an owner may pick for a job type they add: every icon the app can draw for a pack. */
export const jobTypeIcons = [
  "home",
  "car",
  "building",
  "key",
  "lock",
  "car-key",
  "safe",
  "wrench",
] as const;
export type JobTypeIcon = (typeof jobTypeIcons)[number];
