// Postgres side of AccountRepo: identity.my_account_deletion and identity.delete_my_account
// (migrations 20261222130000, B323, and 20261222201000, B391). The caller is auth.uid(): only
// their own account.
import type { AccountDeletion } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { AccountRepo, DeleteAccountOutcome } from "../../application/ports";
import { verifyTx } from "./email-codes.repo";

const readAnswer: z.ZodType<AccountDeletion> = z
  .object({
    can_delete: z.boolean(),
    businesses: z.array(
      z.object({
        business_id: z.string(),
        name: z.string(),
        closes: z.boolean(),
        balances: z.array(
          z.object({
            tech_id: z.string(),
            tech_name: z.string().nullable(),
            balance_cents: z.number().int(),
          }),
        ),
        started_jobs: z.number().int(),
      }),
    ),
  })
  .transform((a) => ({
    canDelete: a.can_delete,
    businesses: a.businesses.map((b) => ({
      businessId: b.business_id,
      name: b.name,
      closes: b.closes,
      balances: b.balances.map((x) => ({
        techId: x.tech_id,
        techName: x.tech_name,
        balanceCents: x.balance_cents,
      })),
      startedJobs: b.started_jobs,
    })),
  }));

const deleteAnswer: z.ZodType<DeleteAccountOutcome> = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.literal("deleted"),
      deleted_at: z.string(),
      closed_business_ids: z.array(z.string()),
    })
    .transform((a) => ({
      outcome: a.outcome,
      deletedAt: new Date(a.deleted_at).toISOString(),
      closedBusinessIds: a.closed_business_ids,
    })),
  z.object({ outcome: z.enum(["open_balance", "started_job", "code_invalid"]) }),
]);

export function createAccountRepo(db: Db): AccountRepo {
  return {
    deletion: (userId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.my_account_deletion() as answer",
        );
        return readAnswer.parse(row?.answer);
      }),
    // One transaction: a refusal keeps the wrong try, a failed delete keeps the code.
    delete: (userId, code) =>
      db.asCaller(userId, async (query) => {
        const codeOk =
          code !== null &&
          (await code.isRight(verifyTx(query, "account_delete", code.addressHmac, userId)));
        const [row] = await query<{ answer: unknown }>(
          "select identity.delete_my_account($1) as answer",
          [codeOk],
        );
        return deleteAnswer.parse(row?.answer);
      }),
  };
}
