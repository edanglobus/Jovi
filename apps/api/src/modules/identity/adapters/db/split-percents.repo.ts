// Postgres side of SplitPercentsRepo: identity.set_member_percent and identity.set_business_split
// (migration 20261215060000).
import type { BusinessSplit, MemberPercent } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  SetBusinessSplitOutcome,
  SetMemberPercentOutcome,
  SplitPercentsRepo,
} from "../../application/ports";

const memberRow = z
  .object({
    business_id: z.string(),
    user_id: z.string(),
    tech_percent: z.number().int().nullable(),
    percent_in_use: z.number().int(),
  })
  .transform(
    (m): MemberPercent => ({
      businessId: m.business_id,
      userId: m.user_id,
      techPercent: m.tech_percent,
      percentInUse: m.percent_in_use,
    }),
  );

const splitRow = z
  .object({ business_id: z.string(), default_tech_percent: z.number().int() })
  .transform(
    (s): BusinessSplit => ({
      businessId: s.business_id,
      defaultTechPercent: s.default_tech_percent,
    }),
  );

const refused = z.object({ outcome: z.enum(["not_found", "invalid_percent"]) });

const memberAnswer: z.ZodType<SetMemberPercentOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("changed"), member: memberRow }),
  refused,
]);

const splitAnswer: z.ZodType<SetBusinessSplitOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("changed"), split: splitRow }),
  refused,
]);

export function createSplitPercentsRepo(db: Db): SplitPercentsRepo {
  return {
    setMemberPercent: (userId, businessId, memberId, techPercent) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.set_member_percent($1, $2, $3, $4) as answer",
          [businessId, memberId, techPercent, techPercent === null],
        );
        return memberAnswer.parse(row?.answer);
      }),
    setBusinessSplit: (userId, businessId, defaultTechPercent) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.set_business_split($1, $2) as answer",
          [businessId, defaultTechPercent],
        );
        return splitAnswer.parse(row?.answer);
      }),
  };
}
