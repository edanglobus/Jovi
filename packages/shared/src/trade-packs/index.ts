// Trade packs: job types and custom fields as data, loaded into a business at signup.
import { applianceRepairPack } from "./appliance-repair";
import { electricalPack } from "./electrical";
import { garageDoorsPack } from "./garage-doors";
import { heatingAndAirPack } from "./heating-and-air";
import { locksmithPack } from "./locksmith";
import { otherPack } from "./other";
import type { TradePack } from "./pack-schema";
import { plumbingPack } from "./plumbing";
import type { TradePackKey } from "./schema";

export {
  type JobTypeTemplate,
  jobTypeTemplateSchema,
  type TradePack,
  tradePackSchema,
} from "./pack-schema";
export {
  type FieldDefinition,
  fieldDefinitionSchema,
  fieldTypes,
  type JobTypeIcon,
  jobTypeIcons,
  keySchema,
  type TradePackKey,
  tradePackKeys,
} from "./schema";

export const tradePacks: Record<TradePackKey, TradePack> = {
  locksmith: locksmithPack,
  plumbing: plumbingPack,
  electrical: electricalPack,
  heating_and_air: heatingAndAirPack,
  garage_doors: garageDoorsPack,
  appliance_repair: applianceRepairPack,
  other: otherPack,
};
