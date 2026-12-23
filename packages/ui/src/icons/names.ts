// One icon name map for both doors (ADR 0022): plain TypeScript, so @jovi/ui (phone) and
// @jovi/ui/web may both import it. Each name gives its Lucide file; `mirror` turns it in
// right-to-left (it points back or forward). Add a name only when a screen needs it, plus one
// import in each door's Icon.tsx (names.test.ts checks both).
export const ICONS = {
  home: { lucide: "house" },
  calendar: { lucide: "calendar" },
  list: { lucide: "list" },
  users: { lucide: "users" },
  user: { lucide: "user" },
  wallet: { lucide: "wallet" },
  chart: { lucide: "chart-column" },
  settings: { lucide: "settings" },
  "chevron-back": { lucide: "chevron-left", mirror: true },
  "chevron-forward": { lucide: "chevron-right", mirror: true },
  info: { lucide: "info" },
  warning: { lucide: "triangle-exclamation-point" },
  check: { lucide: "check" },
  "circle-check": { lucide: "circle-check" },
  "wifi-off": { lucide: "wifi-off" },
  x: { lucide: "x" },
  plus: { lucide: "plus" },
  minus: { lucide: "minus" },
  search: { lucide: "search" },
  sliders: { lucide: "sliders-horizontal" },
  download: { lucide: "download" },
  bell: { lucide: "bell" },
  sparkle: { lucide: "sparkles" },
  bookmark: { lucide: "bookmark" },
  undo: { lucide: "undo-2", mirror: true },
  more: { lucide: "ellipsis" },
  briefcase: { lucide: "briefcase" },
  menu: { lucide: "menu" },
  message: { lucide: "message-square" },
  phone: { lucide: "phone" },
  map: { lucide: "map-pin" },
  "arrow-up-right": { lucide: "arrow-up-right" },
  camera: { lucide: "camera" },
  // Trades and job types (B471): the packs in @jovi/shared name these.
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
} as const satisfies Record<string, { lucide: string; mirror?: true }>;

export type IconName = keyof typeof ICONS;

/** The same props on web and phone. `color` is a token value (`var(--color-*)` or `colors.*`). */
export interface IconProps {
  name: IconName;
  /** Pixels; 20 by default (design v4: 24 grid shown at 20). */
  size?: number;
  color?: string;
}

export const ICON_SIZE = 20;

/** True when the icon points back or forward, so it turns in right-to-left. */
export function mirrors(name: IconName): boolean {
  return "mirror" in ICONS[name];
}
