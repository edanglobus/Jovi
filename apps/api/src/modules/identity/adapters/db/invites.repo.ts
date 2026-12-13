// Postgres side of InvitesRepo: identity.create_invite and identity.join_invite
// (migration 20261213200500). Hashes go as hex text and decode in SQL, so no driver bytea mapping.
import type { Invite } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { CreateInviteOutcome, InvitesRepo, JoinInviteOutcome } from "../../application/ports";
import { businessRow } from "./businesses.repo";

const inviteRow = z
  .object({
    id: z.string(),
    business_id: z.string(),
    phone: z.string(),
    name: z.string(),
    tech_percent: z.int(),
    expires_at: z.string(),
  })
  .transform(
    (i): Invite => ({
      id: i.id,
      businessId: i.business_id,
      phone: i.phone,
      name: i.name,
      techPercent: i.tech_percent,
      // Postgres writes "+00:00" and microseconds; the contract speaks ISO UTC with "Z".
      expiresAt: new Date(i.expires_at).toISOString(),
    }),
  );

const createAnswer: z.ZodType<CreateInviteOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("created"), invite: inviteRow }),
  z.object({ outcome: z.literal("already_member") }),
]);

const joinAnswer: z.ZodType<JoinInviteOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("joined"), business: businessRow }),
  z.object({ outcome: z.enum(["expired", "not_found"]) }),
]);

export function createInvitesRepo(db: Db): InvitesRepo {
  return {
    create: (userId, invite, tokenHash) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.create_invite($1, $2, $3, $4::smallint, decode($5, 'hex')) as answer",
          [invite.businessId, invite.phone, invite.name, invite.techPercent ?? null, tokenHash],
        );
        return createAnswer.parse(row?.answer);
      }),
    join: (userId, tokenHash) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.join_invite(decode($1, 'hex')) as answer",
          [tokenHash],
        );
        return joinAnswer.parse(row?.answer);
      }),
  };
}
