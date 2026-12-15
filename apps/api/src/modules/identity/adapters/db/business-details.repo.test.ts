// B113. Spec: agent-os/specs/2026-12-14-2350-business-details
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createBusinessDetailsRepo } from "./business-details.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const saved = {
  id: BUSINESS,
  name: "Key Pro",
  phone: null,
  address: null,
  time_zone: "America/New_York",
};
const details = {
  id: BUSINESS,
  name: "Key Pro",
  phone: null,
  address: null,
  timeZone: "America/New_York",
};
const dallas = {
  street: "100 Main St",
  unit: null,
  city: "Dallas",
  region: "TX",
  postalCode: "75201",
  country: "US",
};
const dallasRow = {
  street: "100 Main St",
  unit: null,
  city: "Dallas",
  region: "TX",
  postal_code: "75201",
  country: "US",
};

describe("business details repo", () => {
  it("given a live business, when its details are read, then identity.business_details runs as the caller and the answer is mapped", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "found", business: saved } }]);
    expect(await createBusinessDetailsRepo(db).details(OLIVE, BUSINESS)).toEqual({
      outcome: "found",
      business: details,
    });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select identity.business_details($1) as answer",
        params: [BUSINESS],
      },
    ]);
  });

  it("given phone null and no time zone, when the change is saved, then the phone is cleared and the time zone kept", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "updated", business: saved } }]);
    expect(await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, { phone: null })).toEqual({
      outcome: "updated",
      business: details,
    });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select identity.update_business($1, $2, $3, $4, $5, $6::text::jsonb, $7) as answer",
        params: [BUSINESS, null, null, true, null, null, false],
      },
    ]);
  });

  it("given a new name and phone, when the change is saved, then both are sent and the phone is not cleared", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);
    const change = { name: "Key Pro Locks", phone: "+12145550106" };
    expect(await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, change)).toEqual({
      outcome: "not_found",
    });
    expect(db.calls[0]?.params).toEqual([
      BUSINESS,
      "Key Pro Locks",
      "+12145550106",
      false,
      null,
      null,
      false,
    ]);
  });

  it("given an address, when the change is saved, then its parts are sent with database names and the saved address is mapped back", async () => {
    const db = createFakeDb(() => [
      { answer: { outcome: "updated", business: { ...saved, address: dallasRow } } },
    ]);
    expect(
      await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, { address: dallas }),
    ).toEqual({ outcome: "updated", business: { ...details, address: dallas } });
    expect(db.calls[0]?.params).toEqual([
      BUSINESS,
      null,
      null,
      false,
      null,
      JSON.stringify(dallasRow),
      false,
    ]);
  });

  it("given address null, when the change is saved, then the address is cleared", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "updated", business: saved } }]);
    await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, { address: null });
    expect(db.calls[0]?.params).toEqual([BUSINESS, null, null, false, null, null, true]);
  });

  it("given the database refuses the name or the address, when the change is saved, then the outcome is kept", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "invalid_address" } }]);
    expect(
      await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, { address: dallas }),
    ).toEqual({ outcome: "invalid_address" });
  });

  it("given an answer outside the known shape, when it is read, then it throws instead of guessing", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "updated" } }]);
    await expect(
      createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, { name: "X" }),
    ).rejects.toThrow();
  });
});
