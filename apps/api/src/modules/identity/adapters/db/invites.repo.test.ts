import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createInvitesRepo } from "./invites.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const HASH = "ab".repeat(32);
const saved = {
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  business_id: BUSINESS,
  phone: "+15551234567",
  name: "Tia",
  tech_percent: 35,
  expires_at: "2026-12-20T20:00:00.123456+00:00",
};

describe("invites repo", () => {
  it("given a new invite, when it is created, then the database function runs as the caller with the hash and the answer is mapped", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "created", invite: saved } }]);
    const row = { businessId: BUSINESS, phone: "+15551234567", name: "Tia" };
    expect(await createInvitesRepo(db).create(OLIVE, row, HASH)).toEqual({
      outcome: "created",
      invite: {
        id: saved.id,
        businessId: BUSINESS,
        phone: "+15551234567",
        name: "Tia",
        techPercent: 35,
        expiresAt: "2026-12-20T20:00:00.123Z",
      },
    });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select identity.create_invite($1, $2, $3, $4::smallint, decode($5, 'hex')) as answer",
        params: [BUSINESS, "+15551234567", "Tia", null, HASH],
      },
    ]);
  });

  it("given an invite with a percent, when it is created, then the percent is sent", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "already_member" } }]);
    const row = { businessId: BUSINESS, phone: "+15551234567", name: "Tia", techPercent: 40 };
    expect(await createInvitesRepo(db).create(OLIVE, row, HASH)).toEqual({
      outcome: "already_member",
    });
    expect(db.calls[0]?.params[3]).toBe(40);
  });

  it("given a token hash, when the caller joins, then the business is mapped", async () => {
    const business = {
      id: BUSINESS,
      name: "Key Pro",
      time_zone: "America/New_York",
      default_tech_percent: 35,
    };
    const db = createFakeDb(() => [{ answer: { outcome: "joined", business } }]);
    expect(await createInvitesRepo(db).join(OLIVE, HASH)).toEqual({
      outcome: "joined",
      business: {
        id: BUSINESS,
        name: "Key Pro",
        timeZone: "America/New_York",
        defaultTechPercent: 35,
      },
    });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select identity.join_invite(decode($1, 'hex')) as answer",
        params: [HASH],
      },
    ]);
  });

  it("given an answer outside the known shape, when it is read, then it throws instead of guessing", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "joined" } }]);
    await expect(createInvitesRepo(db).join(OLIVE, HASH)).rejects.toThrow();
  });
});
