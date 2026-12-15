import { describe, expect, it } from "vitest";
import { jobTypeIcons, tradePackKeys, tradePackSchema, tradePacks } from "../index";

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
