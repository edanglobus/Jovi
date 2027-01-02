// Icons of trades and job types (B471): the packs in @jovi/shared name these. In its own file, so
// the web loads them only with the pages that draw them (JobTypeIcon). `home` and `more` are in
// ICONS too. None points back or forward, so none mirrors.
// Spec: agent-os/specs/2026-12-23-0043-trade-packs
export const JOB_TYPE_ICONS = {
  home: { lucide: "house" },
  more: { lucide: "ellipsis" },
  droplets: { lucide: "droplets" },
  faucet: { lucide: "faucet" },
  toilet: { lucide: "toilet" },
  flame: { lucide: "flame" },
  zap: { lucide: "zap" },
  plug: { lucide: "plug" },
  lightbulb: { lucide: "lightbulb" },
  fan: { lucide: "fan" },
  "air-vent": { lucide: "air-vent" },
  snowflake: { lucide: "snowflake" },
  thermometer: { lucide: "thermometer" },
  garage: { lucide: "warehouse" },
  washer: { lucide: "washing-machine" },
  fridge: { lucide: "refrigerator" },
  stove: { lucide: "cooking-pot" },
  microwave: { lucide: "microwave" },
  car: { lucide: "car" },
  building: { lucide: "building" },
  key: { lucide: "key-round" },
  lock: { lucide: "lock" },
  "car-key": { lucide: "key-square" },
  safe: { lucide: "vault" },
  wrench: { lucide: "wrench" },
  // Rows of New job (B1034): only pages that load on demand draw them.
  tag: { lucide: "tag" },
  megaphone: { lucide: "megaphone" },
} as const satisfies Record<string, { lucide: string }>;

export type JobTypeIconName = keyof typeof JOB_TYPE_ICONS;
