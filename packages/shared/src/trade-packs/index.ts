// Trade packs: job types and custom fields as data, loaded into a business at signup.
import { applianceRepairPack } from "./appliance-repair";
import { electricalPack } from "./electrical";
import { garageDoorsPack } from "./garage-doors";
import { heatingAndAirPack } from "./heating-and-air";
import { locksmithPack } from "./locksmith";
import { otherPack } from "./other";
import { plumbingPack } from "./plumbing";
import type { TradePack } from "./schema";

export {
  type FieldDefinition,
  fieldDefinitionSchema,
  type JobTypeTemplate,
  jobTypeTemplateSchema,
  type TradePack,
  tradePackSchema,
} from "./schema";

/** In the order setup shows them. */
export const tradePackKeys = [
  "locksmith",
  "plumbing",
  "electrical",
  "heating_and_air",
  "garage_doors",
  "appliance_repair",
  "other",
] as const;
export type TradePackKey = (typeof tradePackKeys)[number];

export const tradePacks: Record<TradePackKey, TradePack> = {
  locksmith: locksmithPack,
  plumbing: plumbingPack,
  electrical: electricalPack,
  heating_and_air: heatingAndAirPack,
  garage_doors: garageDoorsPack,
  appliance_repair: applianceRepairPack,
  other: otherPack,
};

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
  "droplets",
  "faucet",
  "toilet",
  "flame",
  "zap",
  "plug",
  "lightbulb",
  "fan",
  "air-vent",
  "snowflake",
  "thermometer",
  "garage",
  "washer",
  "fridge",
  "stove",
  "microwave",
] as const;
export type JobTypeIcon = (typeof jobTypeIcons)[number];
