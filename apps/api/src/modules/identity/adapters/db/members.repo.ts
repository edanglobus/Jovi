// Postgres side of MembersRepo: identity.disable_member, identity.enable_member,
// identity.leave_business, identity.erase_member, identity.team_members and
// identity.past_members (migrations 20261213220500, 20261215064000, 20261219102000,
// 20261219230100, 20261215074000, 20261221003000, 20261221142700, 20261226010000,
// 20261229020000).
import type { ErasedMember, Member, PastMember, TeamMember } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  DisableMemberOutcome,
  EnableMemberOutcome,
  EraseMemberOutcome,
  LeaveBusinessOutcome,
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

const leaveAnswer: z.ZodType<LeaveBusinessOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("left"), member: memberRow }),
  z.object({ outcome: z.enum(["last_manager", "not_found"]) }),
]);

const erasedRow = z
  .object({ business_id: z.string(), user_id: z.string(), erased_at: z.string() })
  .transform(
    (m): ErasedMember => ({
      businessId: m.business_id,
      userId: m.user_id,
      erasedAt: new Date(m.erased_at).toISOString(),
    }),
  );

const eraseAnswer: z.ZodType<EraseMemberOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("erased"), member: erasedRow }),
  z.object({ outcome: z.enum(["protected_member", "member_has_started_job", "not_found"]) }),
]);

const teamAnswer = z.array(
  z
    .object({
      user_id: z.string(),
      name: z.string().nullable(),
      phone: z.string().nullable(),
      role_key: z.string(),
      role_name: z.string(),
      manages: z.boolean(),
      takes_jobs: z.boolean(),
      active: z.boolean(),
      tech_percent: z.int().nullable(),
      percent_in_use: z.int(),
      open_jobs: z.int(),
      login_email: z.string().nullable(),
      notes: z.string().nullable(),
      location_on: z.boolean(),
    })
    .transform(
      (m): TeamMember => ({
        userId: m.user_id,
        name: m.name,
        phone: m.phone,
        roleKey: m.role_key,
        roleName: m.role_name,
        manages: m.manages,
        takesJobs: m.takes_jobs,
        active: m.active,
        techPercent: m.tech_percent,
        percentInUse: m.percent_in_use,
        openJobs: m.open_jobs,
        loginEmail: m.login_email,
        notes: m.notes,
        locationOn: m.location_on,
      }),
    ),
);

const pastAnswer = z.array(
  z
    .object({
      user_id: z.string(),
      name: z.string().nullable(),
      phone: z.string().nullable(),
      left_at: z.string(),
      jobs: z.int(),
      erased_at: z.string().nullable(),
      balance_cents: z.int().nullable(),
    })
    .transform(
      (m): PastMember => ({
        userId: m.user_id,
        name: m.name,
        phone: m.phone,
        leftAt: new Date(m.left_at).toISOString(),
        jobs: m.jobs,
        erasedAt: m.erased_at === null ? null : new Date(m.erased_at).toISOString(),
        balanceCents: m.balance_cents,
      }),
    ),
);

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
    // The person is the caller (auth.uid()), so only the business goes to the database.
    leave: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.leave_business($1) as answer",
          [businessId],
        );
        return leaveAnswer.parse(row?.answer);
      }),
    erase: (userId, businessId, memberId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.erase_member($1, $2) as answer",
          [businessId, memberId],
        );
        return eraseAnswer.parse(row?.answer);
      }),
    list: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.team_members($1) as answer",
          [businessId],
        );
        return teamAnswer.parse(row?.answer);
      }),
    listPast: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.past_members($1) as answer",
          [businessId],
        );
        return pastAnswer.parse(row?.answer);
      }),
  };
}
