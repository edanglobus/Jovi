import type { Business, Invite } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createInvite, joinInvite } from "./invites";
import type { CreateInviteOutcome, InvitesRepo, JoinInviteOutcome, NewInviteRow } from "./ports";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const TIA = "0193b6a0-7c00-7000-8000-0000000000c1";
const TOKEN = "t".repeat(43);
const hashInviteToken = (token: string) => `hash of ${token}`;
const row: NewInviteRow = {
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  phone: "+15551234567",
  name: "Tia",
};
const invite: Invite = {
  ...row,
  id: "0193b6a0-7c00-7000-8000-0000000000f1",
  techPercent: 35,
  expiresAt: "2026-12-20T20:00:00.000Z",
};
const business: Business = {
  id: row.businessId,
  name: "Key Pro",
  timeZone: "America/New_York",
  defaultTechPercent: 35,
};

function setup(created: CreateInviteOutcome, joined: JoinInviteOutcome = { outcome: "not_found" }) {
  const calls: unknown[][] = [];
  const invites: InvitesRepo = {
    create: async (...args) => {
      calls.push(args);
      return created;
    },
    join: async (...args) => {
      calls.push(args);
      return joined;
    },
    preview: async () => null,
    listPending: async () => [],
    resend: async () => ({ outcome: "not_found" }),
    cancel: async () => ({ outcome: "not_found" }),
  };
  const deps = { invites, newToken: () => TOKEN, hashToken: hashInviteToken };
  return { create: createInvite(deps), join: joinInvite(deps), calls };
}

describe("createInvite", () => {
  it("given an owner, when they invite a phone, then only the token hash goes to the database and the token comes back", async () => {
    const { create, calls } = setup({ outcome: "created", invite });
    const result = await create(OLIVE, row);
    expect(result).toEqual({ ok: true, value: { invite, token: TOKEN } });
    expect(calls).toEqual([[OLIVE, row, hashInviteToken(TOKEN)]]);
  });

  it("given a phone that is already an active member, when it is invited, then the error is already_member", async () => {
    const { create } = setup({ outcome: "already_member" });
    expect(await create(OLIVE, row)).toEqual({ ok: false, error: "already_member" });
  });
});

describe("joinInvite", () => {
  it("given the invited person, when they join with the token, then the database gets its hash and the business comes back", async () => {
    const { join, calls } = setup({ outcome: "already_member" }, { outcome: "joined", business });
    expect(await join(TIA, TOKEN)).toEqual({ ok: true, value: { business } });
    expect(calls).toEqual([[TIA, hashInviteToken(TOKEN)]]);
  });

  it("given an expired invite or one for someone else, when they join, then the errors are invite_expired and invite_not_found", async () => {
    expect(
      await setup({ outcome: "already_member" }, { outcome: "expired" }).join(TIA, TOKEN),
    ).toEqual({ ok: false, error: "invite_expired" });
    expect(await setup({ outcome: "already_member" }).join(TIA, TOKEN)).toEqual({
      ok: false,
      error: "invite_not_found",
    });
  });
});
