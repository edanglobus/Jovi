// Heating and air pack. Durations are starting guesses; prices are left to the owner.
// Spec: agent-os/specs/2026-12-23-0043-trade-packs
import { otherJobType, simpleJobType } from "./job-type";
import type { TradePack } from "./pack-schema";

export const heatingAndAirPack: TradePack = {
  key: "heating_and_air",
  name: "Heating and air",
  icon: "air-vent",
  jobTypes: [
    simpleJobType("ac_repair", "AC repair", "snowflake", 90),
    simpleJobType("heating_repair", "Heating repair", "flame", 90),
    simpleJobType("tune_up", "Tune-up", "wrench", 60),
    simpleJobType("thermostat", "Thermostat", "thermometer", 60),
    simpleJobType("refrigerant", "Refrigerant", "snowflake", 60),
    simpleJobType("duct_work", "Duct work", "air-vent", 180),
    simpleJobType("system_install", "System install", "air-vent", 480),
    otherJobType,
  ],
};
