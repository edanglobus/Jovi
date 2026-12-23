import { type Business, type JobType, type TradePack, tradePacks } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createBusiness, type NewBusiness } from "./create-business";
import type { BusinessesRepo, CreateBusinessOutcome, JobTypesLoader } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const input: NewBusiness = {
  id: "0193b6a0-7c00-7000-8000-00000000000a",
  name: "Key Pro",
  timeZone: "America/New_York",
  tradePack: "locksmith",
  defaultTechPercent: 35,
};
const business: Business = {
  id: input.id,
  name: input.name,
  timeZone: input.timeZone,
  defaultTechPercent: 35,
};

function setup(outcome: CreateBusinessOutcome) {
  const loads: { userId: string; businessId: string; pack: TradePack }[] = [];
  const businesses: BusinessesRepo = { create: async () => outcome };
  const jobTypes: JobTypesLoader = {
    loadTradePack: async (userId, businessId, pack) => {
      loads.push({ userId, businessId, pack });
      return pack.jobTypes.map(
        (type, n): JobType => ({ ...type, id: `0193b6a0-7c00-7000-8000-00000000010${n}` }),
      );
    },
  };
  return { run: createBusiness({ businesses, jobTypes }), loads };
}

describe("createBusiness", () => {
  it("given a new business, when it is created, then the chosen pack is loaded into it and its job types come back", async () => {
    const { run, loads } = setup({ outcome: "created", business, trade: "locksmith" });
    const result = await run(OLIVE, input);
    expect(result.ok && result.value.business).toEqual(business);
    expect(result.ok && result.value.jobTypes.map((type) => type.key)).toEqual(
      tradePacks.locksmith.jobTypes.map((type) => type.key),
    );
    expect(loads).toEqual([{ userId: OLIVE, businessId: input.id, pack: tradePacks.locksmith }]);
  });

  it("given a business this person already created, when it is created again, then the pack is loaded again (a no-op) and the saved business comes back", async () => {
    const { run, loads } = setup({ outcome: "existing", business, trade: "locksmith" });
    const result = await run(OLIVE, input);
    expect(result.ok && result.value.business).toEqual(business);
    expect(loads).toHaveLength(1);
  });

  // B537. Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade
  it("Given the first request saved the business but loaded no job types, when it is sent again with another trade, then the first trade's job types load", async () => {
    const { run, loads } = setup({ outcome: "existing", business, trade: "plumbing" });

    const result = await run(OLIVE, { ...input, tradePack: "electrical" });

    expect(loads.map((load) => load.pack)).toEqual([tradePacks.plumbing]);
    expect(result.ok && result.value.jobTypes.map((type) => type.key)).toEqual(
      tradePacks.plumbing.jobTypes.map((type) => type.key),
    );
  });

  it("Given a business from before (no trade), when its create is sent again, then the pack it was sent loads and the answer has no trade", async () => {
    const { run, loads } = setup({ outcome: "existing", business, trade: null });

    const result = await run(OLIVE, { ...input, tradePack: "electrical" });

    expect(loads.map((load) => load.pack)).toEqual([tradePacks.electrical]);
    expect(result.ok && result.value.business).toEqual(business);
  });

  it("given an id another person used, when it is created, then the answer is business_id_taken and no pack is loaded", async () => {
    const { run, loads } = setup({ outcome: "id_taken" });
    expect(await run(OLIVE, input)).toEqual({ ok: false, error: "business_id_taken" });
    expect(loads).toEqual([]);
  });

  it("given a person without a verified phone, when it is created, then the answer is phone_not_verified", async () => {
    const { run } = setup({ outcome: "phone_not_verified" });
    expect(await run(OLIVE, input)).toEqual({ ok: false, error: "phone_not_verified" });
  });

  it("given a person who owns the most businesses, when one more is created, then the answer is business_limit_reached and no pack is loaded", async () => {
    const { run, loads } = setup({ outcome: "business_limit_reached" });
    expect(await run(OLIVE, input)).toEqual({ ok: false, error: "business_limit_reached" });
    expect(loads).toEqual([]);
  });

  it("given a phone another live person has, when a business is created, then the answer is phone_taken and no pack is loaded", async () => {
    const { run, loads } = setup({ outcome: "phone_taken" });
    expect(await run(OLIVE, input)).toEqual({ ok: false, error: "phone_taken" });
    expect(loads).toEqual([]);
  });
});
