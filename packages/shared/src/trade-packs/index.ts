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
