// Delete my account (B323, Apple 5.1.1(v)): the caller reads what deleting does, asks for a code
// at their login email (B391: a stolen session alone can't delete), then deletes with it.
// The database decides what blocks and what closes; this keeps the answers typed.
import { type AccountDeletion, err, ok, type Result } from "@jovi/shared";
import {
  type EmailCodeDeps,
  type RequestEmailCodeError,
  rightCodeId,
  sendUnderLimits,
  underVerifyLimit,
} from "./email-codes";
import type { AccountRepo, EmailCodeStore, LimitsHmac, UserLoginStore } from "./ports";
import type { RequestScope } from "./sms-codes";

export type DeleteAccountError =
  | "open_balance"
  | "started_job"
  | "no_login_email"
  | "code_invalid"
  | "rate_limited";

export interface DeletedAccount {
  deletedAt: string;
  closedBusinessIds: string[];
}

export const getAccountDeletion =
  ({ account }: { account: AccountRepo }) =>
  (userId: string): Promise<AccountDeletion> =>
    account.deletion(userId);

/** Emails a code to the caller's current login email, bound to them and that address. */
export const requestAccountDeletionCode =
  (deps: Parameters<typeof sendUnderLimits>[0] & Pick<EmailCodeDeps, "logins">) =>
  async (
    userId: string,
    ip: string,
    scope?: RequestScope,
  ): Promise<Result<void, RequestEmailCodeError | "no_login_email">> => {
    const login = await deps.logins.loginOf(userId);
    if (!login) return err("no_login_email");
    return sendUnderLimits(
      deps,
      login.email,
      { kind: "code", purpose: "account_delete", to: login.email, userId },
      ip,
      scope,
    );
  };

export const deleteMyAccount =
  (deps: {
    account: AccountRepo;
    store: Pick<EmailCodeStore, "tryVerifyCall">;
    logins: Pick<UserLoginStore, "loginOf">;
    hmac: LimitsHmac;
  }) =>
  async (
    userId: string,
    code: string,
    ip: string,
  ): Promise<Result<DeletedAccount, DeleteAccountError>> => {
    const now = new Date();
    if (!(await underVerifyLimit(deps, ip, now))) return err("rate_limited");
    const login = await deps.logins.loginOf(userId);
    // Asked even with no login email: an account already deleted has none and answers again.
    const answer = await deps.account.delete(
      userId,
      login && {
        addressHmac: deps.hmac("email", login.email),
        isRight: async (tx) => (await rightCodeId(deps.hmac, tx, code, now)) !== null,
      },
    );
    if (answer.outcome === "deleted") {
      return ok({ deletedAt: answer.deletedAt, closedBusinessIds: answer.closedBusinessIds });
    }
    if (answer.outcome === "code_invalid" && !login) return err("no_login_email");
    return err(answer.outcome);
  };
