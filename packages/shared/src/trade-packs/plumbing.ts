// Plumbing pack. Durations are starting guesses; prices are left to the owner.
// Spec: agent-os/specs/2026-12-23-0043-trade-packs
import { otherJobType, simpleJobType } from "./job-type";
import type { TradePack } from "./pack-schema";

export const plumbingPack: TradePack = {
  key: "plumbing",
  name: "Plumbing",
  icon: "droplets",
  jobTypes: [
    simpleJobType("drain_cleaning", "Drain cleaning", "droplets", 60),
    simpleJobType("leak_repair", "Leak repair", "droplets", 90),
    simpleJobType("water_heater", "Water heater", "flame", 120),
    simpleJobType("toilet_repair", "Toilet repair", "toilet", 60),
    simpleJobType("faucet_or_sink", "Faucet or sink", "faucet", 60),
    simpleJobType("sewer_line", "Sewer line", "wrench", 180),
    simpleJobType("garbage_disposal", "Garbage disposal", "wrench", 60),
    otherJobType,
  ],
};
