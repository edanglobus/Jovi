// Trade packs: job types and custom fields as data, loaded into a business at signup.
import { applianceRepairPack } from "./appliance-repair";
import { electricalPack } from "./electrical";
import { garageDoorsPack } from "./garage-doors";
import { heatingAndAirPack } from "./heating-and-air";
import { locksmithPack } from "./locksmith";
import { otherPack } from "./other";
import { plumbingPack } from "./plumbing";
import type { TradePack, TradePackKey } from "./schema";

export {
  type FieldDefinition,
  fieldDefinitionSchema,
  type JobTypeIcon,
  type JobTypeTemplate,
  jobTypeIcons,
  jobTypeTemplateSchema,
  type TradePack,
  type TradePackKey,
  tradePackKeys,
  tradePackSchema,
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
