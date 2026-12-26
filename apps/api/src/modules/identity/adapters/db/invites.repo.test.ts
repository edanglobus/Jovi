import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createMemoryRateLimits } from "../../../../platform/rate-limit";
import { createTestEmailCap } from "../../../../platform/testing";
import { createInvitesRepo } from "./invites.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const HASH = "ab".repeat(32);
const saved = {
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  business_id: BUSINESS,
  phone: "+15551234567",
  email: null,
  channel: null,
  name: "Tia",
  tech_percent: 35,
  expires_at: "2026-12-20T20:00:00.123456+00:00",
};

describe("invites repo", () => {
  it("given a new invite, when it is created, then the database function runs as the caller with the hash and the answer is mapped", async () => {
    const db = createFakeDb(() => [
      { answer: { outcome: "created", invite: saved, business_name: "Key Pro" } },
    ]);
    const row = { businessId: BUSINESS, phone: "+15551234567", name: "Tia" };
    expect(
      await createInvitesRepo(db, createMemoryRateLimits(), createTestEmailCap()).create(
        OLIVE,
        row,
        HASH,
      ),
    ).toEqual({
      outcome: "created",
      invite: {
        id: saved.id,
        businessId: BUSINESS,
        phone: "+15551234567",
        email: null,
        channel: null,
        name: "Tia",
        techPercent: 35,
        expiresAt: "2026-12-20T20:00:00.123Z",
      },
      businessName: "Key Pro",
    });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select identity.create_invite($1, $2, $3, $4, $5, $6::smallint, decode($7, 'hex')) as answer",
        params: [BUSINESS, null, "+15551234567", null, "Tia", null, HASH],
      },
    ]);
  });

  it("given an invite with a percent, when it is created, then the percent is sent", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "already_member" } }]);
    const row = { businessId: BUSINESS, phone: "+15551234567", name: "Tia", techPercent: 40 };
    expect(
      await createInvitesRepo(db, createMemoryRateLimits(), createTestEmailCap()).create(
        OLIVE,
        row,
        HASH,
      ),
    ).toEqual({
      outcome: "already_member",
    });
    expect(db.calls[0]?.params[5]).toBe(40);
  });

  it("given a token hash, when the caller joins, then the business is mapped", async () => {
    const business = {
      id: BUSINESS,
      name: "Key Pro",
      time_zone: "America/New_York",
      default_tech_percent: 35,
    };
    const db = createFakeDb(() => [{ answer: { outcome: "joined", business } }]);
    expect(
      await createInvitesRepo(db, createMemoryRateLimits(), createTestEmailCap()).join(
        OLIVE,
        HASH,
        "+972501234567",
      ),
    ).toEqual({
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
        text: "select identity.join_invite(decode($1, 'hex'), $2) as answer",
        params: [HASH, "+972501234567"],
      },
    ]);
  });

  it("given an answer outside the known shape, when it is read, then it throws instead of guessing", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "joined" } }]);
    await expect(
      createInvitesRepo(db, createMemoryRateLimits(), createTestEmailCap()).join(
        OLIVE,
        HASH,
        "+972501234567",
      ),
    ).rejects.toThrow();
  });

  // B477
  it("given an email invite, when it is created or sent again, then the email and the channel are sent and no phone", async () => {
    const byEmail = { ...saved, phone: null, email: "tia@example.com", channel: "email" };
    const db = createFakeDb((text) => [
      {
        answer: {
          outcome: text.includes("resend") ? "resent" : "created",
          invite: byEmail,
          business_name: "Key Pro",
        },
      },
    ]);
    const repo = createInvitesRepo(db, createMemoryRateLimits(), createTestEmailCap());
    const contact = { channel: "email", email: "tia@example.com" } as const;

    const made = await repo.create(OLIVE, { businessId: BUSINESS, name: "Tia", ...contact }, HASH);
    const again = await repo.resend(OLIVE, BUSINESS, saved.id, contact, HASH);

    expect(made).toMatchObject({ invite: { phone: null, email: "tia@example.com" } });
    expect(again).toMatchObject({ invite: { channel: "email" }, businessName: "Key Pro" });
    expect(db.calls.map((call) => call.params)).toEqual([
      [BUSINESS, "email", null, "tia@example.com", "Tia", null, HASH],
      [BUSINESS, saved.id, "email", null, "tia@example.com", HASH],
    ]);
  });
});
