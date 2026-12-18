// Postgres side of SplitPercentsRepo: identity.set_member_percent and identity.set_business_split
// (migration 20261215060000), identity.business_split (migration 20261219000500).
import type { BusinessSplit, MemberPercent } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  ReadBusinessSplitOutcome,
  SetBusinessSplitOutcome,
  SetMemberPercentOutcome,
  SplitPercentsRepo,
} from "../../application/ports";

const memberRow = z
  .object({
    business_id: z.uuid(),
    user_id: z.uuid(),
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
  .object({ business_id: z.uuid(), default_tech_percent: z.number().int() })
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

const readAnswer: z.ZodType<ReadBusinessSplitOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), split: splitRow }),
  z.object({ outcome: z.literal("not_found") }),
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
    readBusinessSplit: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.business_split($1) as answer",
          [businessId],
        );
        return readAnswer.parse(row?.answer);
      }),
  };
}
