// Garage doors pack. Durations are starting guesses; prices are left to the owner.
// Spec: agent-os/specs/2026-12-23-0043-trade-packs
import { otherJobType, simpleJobType } from "./job-type";
import type { TradePack } from "./pack-schema";

export const garageDoorsPack: TradePack = {
  key: "garage_doors",
  name: "Garage doors",
  icon: "garage",
  jobTypes: [
    simpleJobType("spring_replacement", "Spring replacement", "garage", 60),
    simpleJobType("opener_repair", "Opener repair", "garage", 60),
    simpleJobType("door_off_track", "Door off track", "garage", 90),
    simpleJobType("cable_or_roller", "Cable or roller", "garage", 60),
    simpleJobType("opener_install", "Opener install", "garage", 120),
    simpleJobType("panel_replacement", "Panel replacement", "garage", 120),
    simpleJobType("new_door", "New door", "garage", 240),
    simpleJobType("tune_up", "Tune-up", "wrench", 45),
    otherJobType,
  ],
};
