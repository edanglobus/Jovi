// Electrical pack. Durations are starting guesses; prices are left to the owner.
// Spec: agent-os/specs/2026-12-23-0043-trade-packs
import { otherJobType, simpleJobType } from "./job-type";
import type { TradePack } from "./pack-schema";

export const electricalPack: TradePack = {
  key: "electrical",
  name: "Electrical",
  icon: "zap",
  jobTypes: [
    simpleJobType("outlet_or_switch", "Outlet or switch", "plug", 60),
    simpleJobType("light_fixture", "Light fixture", "lightbulb", 60),
    simpleJobType("breaker_repair", "Breaker repair", "zap", 60),
    simpleJobType("power_loss", "Power loss", "zap", 90),
    simpleJobType("ceiling_fan", "Ceiling fan", "fan", 90),
    simpleJobType("wiring", "Wiring", "plug", 180),
    simpleJobType("panel_upgrade", "Panel upgrade", "zap", 480),
    simpleJobType("ev_charger", "EV charger", "car", 240),
    otherJobType,
  ],
};
