// B113. Spec: agent-os/specs/2026-12-14-2350-business-details
import { describe, expect, it } from "vitest";
import { getBusinessDetails, updateBusinessDetails } from "./business-details";
import type { BusinessDetailsRepo, UpdateBusinessOutcome } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const business = {
  id: BUSINESS,
  name: "Key Pro",
  phone: null,
  address: null,
  timeZone: "America/New_York",
  googlePlace: null,
  settleUp: { weekday: 5, nextOn: "2026-12-25" },
};

function repo(update: UpdateBusinessOutcome = { outcome: "updated", business }) {
  const calls: unknown[] = [];
  const businesses: BusinessDetailsRepo = {
    details: async (...args) => {
      calls.push(["details", ...args]);
      return { outcome: "found", business };
    },
    update: async (...args) => {
      calls.push(["update", ...args]);
      return update;
    },
  };
  return { businesses, calls };
}

describe("business details use cases", () => {
  it("given a live business, when its details are read, then they are answered", async () => {
    const { businesses } = repo();
    expect(await getBusinessDetails({ businesses })(OLIVE, BUSINESS)).toEqual({
      ok: true,
      value: { business },
    });
  });

  it("given a change, when it is saved, then the repo gets the fields as sent and the whole business is answered", async () => {
    const { businesses, calls } = repo();
    const result = await updateBusinessDetails({ businesses })(OLIVE, BUSINESS, { phone: null });
    expect(result).toEqual({ ok: true, value: { business } });
    expect(calls).toEqual([["update", OLIVE, BUSINESS, { phone: null }]]);
  });

  it("given a time zone the database does not know, when it is saved, then the error is unknown_time_zone", async () => {
    const { businesses } = repo({ outcome: "unknown_time_zone" });
    const result = await updateBusinessDetails({ businesses })(OLIVE, BUSINESS, {
      timeZone: "america/chicago",
    });
    expect(result).toEqual({ ok: false, error: "unknown_time_zone" });
  });

  it("given a name or an address the database refuses, when it is saved, then the error is invalid_name or invalid_address", async () => {
    const name = await updateBusinessDetails(repo({ outcome: "invalid_name" }))(OLIVE, BUSINESS, {
      name: "x",
    });
    const address = await updateBusinessDetails(repo({ outcome: "invalid_address" }))(
      OLIVE,
      BUSINESS,
      { address: null },
    );
    expect([name, address]).toEqual([
      { ok: false, error: "invalid_name" },
      { ok: false, error: "invalid_address" },
    ]);
  });

  // B295. Spec: agent-os/specs/2026-12-20-2025-google-review-link (Save and read)
  it("Given an owner, when they save googlePlace {placeId, name, address}, then the repo gets the place as sent", async () => {
    const { businesses, calls } = repo();
    const googlePlace = {
      placeId: "ChIJbright-1",
      name: "Bright Home Services",
      address: "1910 Greenville Ave, Dallas, TX",
    };

    await updateBusinessDetails({ businesses })(OLIVE, BUSINESS, { googlePlace });

    expect(calls).toEqual([["update", OLIVE, BUSINESS, { googlePlace }]]);
  });
});
