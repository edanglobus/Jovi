// Postgres side of MembersRepo: identity.disable_member and identity.enable_member
// (migrations 20261213220500, 20261215064000).
import type { Member } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  DisableMemberOutcome,
  EnableMemberOutcome,
  MembersRepo,
} from "../../application/ports";

const memberRow = z
  .object({ business_id: z.string(), user_id: z.string(), active: z.boolean() })
  .transform((m): Member => ({ businessId: m.business_id, userId: m.user_id, active: m.active }));

const refused = z.object({ outcome: z.enum(["protected_member", "not_found"]) });

const disableAnswer: z.ZodType<DisableMemberOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("disabled"), member: memberRow }),
  refused,
]);

const enableAnswer: z.ZodType<EnableMemberOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("enabled"), member: memberRow }),
  refused,
]);

export function createMembersRepo(db: Db): MembersRepo {
  return {
    disable: (userId, businessId, memberId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.disable_member($1, $2) as answer",
          [businessId, memberId],
        );
        return disableAnswer.parse(row?.answer);
      }),
    enable: (userId, businessId, memberId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.enable_member($1, $2) as answer",
          [businessId, memberId],
        );
        return enableAnswer.parse(row?.answer);
      }),
  };
}
