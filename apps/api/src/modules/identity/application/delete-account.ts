// Delete my account (B323, Apple 5.1.1(v)): the caller reads what deleting does, then deletes.
// The database decides what blocks and what closes; this keeps the answers typed.
import { type AccountDeletion, err, ok, type Result } from "@jovi/shared";
import type { AccountRepo } from "./ports";

export type DeleteAccountError = "open_balance" | "started_job";

export interface DeletedAccount {
  deletedAt: string;
  closedBusinessIds: string[];
}

export const getAccountDeletion =
  ({ account }: { account: AccountRepo }) =>
  (userId: string): Promise<AccountDeletion> =>
    account.deletion(userId);

export const deleteMyAccount =
  ({ account }: { account: AccountRepo }) =>
  async (userId: string): Promise<Result<DeletedAccount, DeleteAccountError>> => {
    const answer = await account.delete(userId);
    if (answer.outcome === "deleted") {
      return ok({ deletedAt: answer.deletedAt, closedBusinessIds: answer.closedBusinessIds });
    }
    return err(answer.outcome);
  };
