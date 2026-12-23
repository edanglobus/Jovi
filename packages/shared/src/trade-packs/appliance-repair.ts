// Appliance repair pack. Durations are starting guesses; prices are left to the owner.
// Spec: agent-os/specs/2026-12-23-0043-trade-packs
import { otherJobType, simpleJobType } from "./job-type";
import type { TradePack } from "./pack-schema";

export const applianceRepairPack: TradePack = {
  key: "appliance_repair",
  name: "Appliance repair",
  icon: "washer",
  jobTypes: [
    simpleJobType("refrigerator", "Refrigerator", "fridge", 90),
    simpleJobType("washer", "Washer", "washer", 60),
    simpleJobType("dryer", "Dryer", "washer", 60),
    simpleJobType("dishwasher", "Dishwasher", "droplets", 60),
    simpleJobType("oven_or_stove", "Oven or stove", "stove", 60),
    simpleJobType("microwave", "Microwave", "microwave", 60),
    simpleJobType("ice_maker", "Ice maker", "snowflake", 60),
    otherJobType,
  ],
};
