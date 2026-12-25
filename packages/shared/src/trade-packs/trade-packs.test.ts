import { describe, expect, it } from "vitest";
import { jobTypeIcons, type TradePack, tradePackKeys, tradePackSchema, tradePacks } from "../index";

const pack = tradePacks.locksmith;

describe("trade packs", () => {
  it("given the locksmith pack, when it is checked, then it passes the trade pack schema, its keys are unique and no type has a price", () => {
    expect(tradePackSchema.safeParse(pack).success).toBe(true);
    const keys = pack.jobTypes.map((type) => type.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const type of pack.jobTypes) {
      expect(type.priceMinCents).toBeNull();
      expect(type.priceMaxCents).toBeNull();
    }
  });

  it("given the pack list, when it is read, then every key names its own pack", () => {
    for (const key of tradePackKeys) expect(tradePacks[key].key).toBe(key);
  });

  it("given the locksmith pack, when a car job is picked, then it asks for vehicle make and model", () => {
    const car = pack.jobTypes.find((type) => type.key === "car_lockout");
    const required = car?.fields.filter((field) => field.required).map((field) => field.key);
    expect(required).toEqual(["vehicle_make", "vehicle_model"]);
  });

  it("given a pack with the same job type key twice, when it is checked, then it fails", () => {
    const twice = { ...pack, jobTypes: [pack.jobTypes[0], pack.jobTypes[0]] };
    expect(tradePackSchema.safeParse(twice).success).toBe(false);
  });

  it("given a select field with no options, when the pack is checked, then it fails", () => {
    const [first] = pack.jobTypes;
    const broken = {
      ...pack,
      jobTypes: [
        { ...first, fields: [{ key: "side", label: "Side", type: "select", required: false }] },
      ],
    };
    expect(tradePackSchema.safeParse(broken).success).toBe(false);
  });

  it("given a price range with min above max, when the pack is checked, then it fails", () => {
    const [first] = pack.jobTypes;
    const broken = { ...pack, jobTypes: [{ ...first, priceMinCents: 500, priceMaxCents: 100 }] };
    expect(tradePackSchema.safeParse(broken).success).toBe(false);
  });

  // Spec: agent-os/specs/2026-12-15-2100-edit-job-types (B112)
  it("given every pack, when its job type icons are read, then each is one an owner may pick (jobTypeIcons)", () => {
    const used = Object.values(tradePacks).flatMap((p) => p.jobTypes.map((type) => type.icon));

    const unknown = used.filter((icon) => !(jobTypeIcons as readonly string[]).includes(icon));

    expect(unknown).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-0043-trade-packs (B471). The tables are the ones in shape.md.
const TRADES = [
  ["locksmith", "Locksmith", "key"],
  ["plumbing", "Plumbing", "droplets"],
  ["electrical", "Electrical", "zap"],
  ["heating_and_air", "Heating and air", "air-vent"],
  ["garage_doors", "Garage doors", "garage"],
  ["appliance_repair", "Appliance repair", "washer"],
  ["other", "Something else", "more"],
] as const;

const OTHER = ["other", "Other", "wrench", 60] as const;
/** Other asks what the job is (B622, spec 2026-12-25-1700-qa-form-fixes). */
const WHAT = { key: "what", label: "What is the job?", type: "text", required: true };

/** Key, name, icon, minutes. */
const NEW_JOB_TYPES = {
  plumbing: [
    ["drain_cleaning", "Drain cleaning", "droplets", 60],
    ["leak_repair", "Leak repair", "droplets", 90],
    ["water_heater", "Water heater", "flame", 120],
    ["toilet_repair", "Toilet repair", "toilet", 60],
    ["faucet_or_sink", "Faucet or sink", "faucet", 60],
    ["sewer_line", "Sewer line", "wrench", 180],
    ["garbage_disposal", "Garbage disposal", "wrench", 60],
    OTHER,
  ],
  electrical: [
    ["outlet_or_switch", "Outlet or switch", "plug", 60],
    ["light_fixture", "Light fixture", "lightbulb", 60],
    ["breaker_repair", "Breaker repair", "zap", 60],
    ["power_loss", "Power loss", "zap", 90],
    ["ceiling_fan", "Ceiling fan", "fan", 90],
    ["wiring", "Wiring", "plug", 180],
    ["panel_upgrade", "Panel upgrade", "zap", 480],
    ["ev_charger", "EV charger", "car", 240],
    OTHER,
  ],
  heating_and_air: [
    ["ac_repair", "AC repair", "snowflake", 90],
    ["heating_repair", "Heating repair", "flame", 90],
    ["tune_up", "Tune-up", "wrench", 60],
    ["thermostat", "Thermostat", "thermometer", 60],
    ["refrigerant", "Refrigerant", "snowflake", 60],
    ["duct_work", "Duct work", "air-vent", 180],
    ["system_install", "System install", "air-vent", 480],
    OTHER,
  ],
  garage_doors: [
    ["spring_replacement", "Spring replacement", "garage", 60],
    ["opener_repair", "Opener repair", "garage", 60],
    ["door_off_track", "Door off track", "garage", 90],
    ["cable_or_roller", "Cable or roller", "garage", 60],
    ["opener_install", "Opener install", "garage", 120],
    ["panel_replacement", "Panel replacement", "garage", 120],
    ["new_door", "New door", "garage", 240],
    ["tune_up", "Tune-up", "wrench", 45],
    OTHER,
  ],
  appliance_repair: [
    ["refrigerator", "Refrigerator", "fridge", 90],
    ["washer", "Washer", "washer", 60],
    ["dryer", "Dryer", "washer", 60],
    ["dishwasher", "Dishwasher", "droplets", 60],
    ["oven_or_stove", "Oven or stove", "stove", 60],
    ["microwave", "Microwave", "microwave", 60],
    ["ice_maker", "Ice maker", "snowflake", 60],
    OTHER,
  ],
} as const;

const packOf = (key: string) => (tradePacks as Record<string, TradePack | undefined>)[key];
const rowsOf = (key: string) =>
  packOf(key)?.jobTypes.map((type) => [type.key, type.name, type.icon, type.durationMinutes]);

describe("trade packs for six more trades (B471)", () => {
  it.each(TRADES)(
    "Given the trade key %s, when its pack is checked, then it passes tradePackSchema, names its own key, and no job type has a price",
    (key, name, icon) => {
      const found = packOf(key);

      const parsed = tradePackSchema.safeParse(found);

      expect(parsed.error?.issues ?? []).toEqual([]);
      // The parsed answer, so the schema must know the icon too.
      expect(parsed.data).toMatchObject({ key, name, icon });
      const prices = found?.jobTypes.flatMap((type) => [type.priceMinCents, type.priceMaxCents]);
      expect(prices?.filter((price) => price !== null)).toEqual([]);
    },
  );

  it("Given the trade keys, then they are locksmith, plumbing, electrical, heating and air, garage doors, appliance repair and other, in this order", () => {
    expect(tradePackKeys).toEqual(TRADES.map(([key]) => key));
  });

  it.each(Object.entries(NEW_JOB_TYPES))(
    "Given the new trade %s, when its job types are read, then their keys, names, icons, minutes and order are the ones in shape.md, with Other last",
    (key, rows) => {
      const found = rowsOf(key);

      expect(found).toEqual(rows);
      expect(packOf(key)?.jobTypes.flatMap((type) => type.fields)).toEqual([WHAT]);
    },
  );

  it("Given the locksmith pack, then its job types are the same as before", () => {
    const vehicle = ["vehicle_make", "vehicle_model", "vehicle_year"];

    const found = pack.jobTypes.map((type) => [
      type.key,
      type.name,
      type.icon,
      type.durationMinutes,
      type.fields.map((field) => field.key),
    ]);

    expect(found).toEqual([
      ["house_lockout", "House lockout", "home", 30, []],
      ["car_lockout", "Car lockout", "car", 30, vehicle],
      ["business_lockout", "Business lockout", "building", 45, []],
      ["rekey", "Rekey", "key", 60, ["lock_count"]],
      ["lock_change", "Lock change or install", "lock", 60, ["lock_count"]],
      ["car_key", "Car key", "car-key", 60, vehicle],
      ["safe_opening", "Safe opening", "safe", 90, []],
      ["other", "Other", "wrench", 60, ["what"]],
    ]);
  });

  it('Given "other", then its pack has no job types and still passes tradePackSchema', () => {
    const other = packOf("other");

    const parsed = tradePackSchema.safeParse(other);

    expect(other?.jobTypes).toEqual([]);
    expect(parsed.success).toBe(true);
  });

  it("Given every pack, then each job type icon is one an owner may pick (jobTypeIcons)", () => {
    const wanted = Object.values(NEW_JOB_TYPES).flatMap((rows) => rows.map((row) => row[2]));
    const used = Object.values(tradePacks).flatMap((each) => each.jobTypes.map((t) => t.icon));

    const refused = [...wanted, ...used].filter(
      (icon) => !(jobTypeIcons as readonly string[]).includes(icon),
    );

    expect([...new Set(refused)]).toEqual([]);
  });
});
