// Something else: no job types, the owner adds their own.
// Spec: agent-os/specs/2026-12-23-0043-trade-packs
import type { TradePack } from "./pack-schema";

export const otherPack: TradePack = {
  key: "other",
  name: "Something else",
  icon: "more",
  jobTypes: [],
};
