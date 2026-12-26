// B113. Spec: agent-os/specs/2026-12-14-2350-business-details
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  google_place: null,
  settle_up_weekday: 5,
  tech_shares_tax: false,
  // B537: null is not known.
  trade: null,
  works_alone: null,
};
const details = {
  id: BUSINESS,
  name: "Key Pro",
  phone: null,
  address: null,
  timeZone: "America/New_York",
  googlePlace: null,
  // B195: Monday Dec 21, 2026 in New York (the clock below); Friday is Dec 25.
  settleUp: { weekday: 5, nextOn: "2026-12-25" },
  techSharesTax: false,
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

const bright = {
  placeId: "ChIJbright-1",
  name: "Bright Home Services",
  address: "1910 Greenville Ave, Dallas, TX",
};
const brightRow = {
  place_id: "ChIJbright-1",
  name: "Bright Home Services",
  address: "1910 Greenville Ave, Dallas, TX",
};

describe("business details repo", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-21T15:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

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
        text: "select identity.update_business($1, $2, $3, $4, $5, $6::text::jsonb, $7, $8::text::jsonb, $9, $10, $11, $12, $13, $14) as answer",
        params: [
          BUSINESS,
          null,
          null,
          true,
          null,
          null,
          false,
          null,
          false,
          null,
          null,
          null,
          false,
          null,
        ],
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
      null,
      false,
      null,
      null,
      null,
      false,
      null,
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
      null,
      false,
      null,
      null,
      null,
      false,
      null,
    ]);
  });

  it("given address null, when the change is saved, then the address is cleared", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "updated", business: saved } }]);
    await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, { address: null });
    expect(db.calls[0]?.params).toEqual([
      BUSINESS,
      null,
      null,
      false,
      null,
      null,
      true,
      null,
      false,
      null,
      null,
      null,
      false,
      null,
    ]);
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

  // B295. Spec: agent-os/specs/2026-12-20-2025-google-review-link (Save and read)
  it("Given an owner, when they save googlePlace {placeId, name, address}, then it is sent whole with database names and the saved place is mapped back", async () => {
    const db = createFakeDb(() => [
      { answer: { outcome: "updated", business: { ...saved, google_place: brightRow } } },
    ]);

    const answer = await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, {
      googlePlace: bright,
    });

    expect(answer).toEqual({ outcome: "updated", business: { ...details, googlePlace: bright } });
    expect(db.calls[0]?.params).toEqual([
      BUSINESS,
      null,
      null,
      false,
      null,
      null,
      false,
      JSON.stringify(brightRow),
      false,
      null,
      null,
      null,
      false,
      null,
    ]);
  });

  it("Given a saved Google place, when the owner saves googlePlace null, then the place is cleared", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "updated", business: saved } }]);

    const answer = await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, {
      googlePlace: null,
    });

    expect(answer).toEqual({ outcome: "updated", business: details });
    expect(db.calls[0]?.params).toEqual([
      BUSINESS,
      null,
      null,
      false,
      null,
      null,
      false,
      null,
      true,
      null,
      null,
      null,
      false,
      null,
    ]);
  });

  it("Given a saved Google place, when the owner changes only the phone, then the Google place is kept (not sent, not cleared)", async () => {
    const db = createFakeDb(() => [
      { answer: { outcome: "updated", business: { ...saved, google_place: brightRow } } },
    ]);

    await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, { phone: "+12145550106" });

    expect(db.calls[0]?.params?.slice(7, 9)).toEqual([null, false]);
  });

  it("Given a business with a saved Google place, when its details are read, then googlePlace holds its Place ID, name and address", async () => {
    const db = createFakeDb(() => [
      { answer: { outcome: "found", business: { ...saved, google_place: brightRow } } },
    ]);

    const answer = await createBusinessDetailsRepo(db).details(OLIVE, BUSINESS);

    expect(answer).toEqual({ outcome: "found", business: { ...details, googlePlace: bright } });
  });

  // B537. Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade
  it.each([true, false])(
    "Given the owner sends `worksAlone` %s, when the change is saved, then only it is sent and it is mapped back with the trade",
    async (worksAlone) => {
      const db = createFakeDb(() => [
        {
          answer: {
            outcome: "updated",
            business: { ...saved, trade: "plumbing", works_alone: worksAlone },
          },
        },
      ]);

      const answer = await createBusinessDetailsRepo(db).update(OLIVE, BUSINESS, { worksAlone });

      expect(answer).toEqual({
        outcome: "updated",
        business: { ...details, trade: "plumbing", worksAlone },
      });
      expect(db.calls[0]?.params).toEqual([
        BUSINESS,
        null,
        null,
        false,
        null,
        null,
        false,
        null,
        false,
        null,
        worksAlone,
        null,
        false,
        null,
      ]);
    },
  );
});
