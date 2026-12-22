// HTTP side of Delete my account (B323, spec 2026-12-22-0130-delete-my-account; the emailed code
// B391, spec 2026-12-22-1804-delete-account-code).
import {
  deleteMyAccount as deleteMyAccountRoute,
  getAccountDeletion as getAccountDeletionRoute,
  requestAccountDeletionCode as requestAccountDeletionCodeRoute,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { routePath } from "hono/route";
import { conflict } from "../../../../platform/errors";
import { type AppEnv, addressForLimits, clientIp, mountRoute } from "../../../../platform/http";
import type {
  DeleteAccountError,
  deleteMyAccount,
  getAccountDeletion,
  requestAccountDeletionCode,
} from "../../application/delete-account";
import { codeSent, sendError, verifyError } from "./email-codes.routes";

export interface AccountRouteDeps {
  getAccountDeletion: ReturnType<typeof getAccountDeletion>;
  requestAccountDeletionCode: ReturnType<typeof requestAccountDeletionCode>;
  deleteMyAccount: ReturnType<typeof deleteMyAccount>;
  trustedProxyCount: number;
}

const messages: Record<Exclude<DeleteAccountError, "rate_limited" | "code_invalid">, string> = {
  open_balance: "Settle what you owe or are owed first",
  started_job: "Finish or hand back your job on the way or arrived first",
  no_login_email: "This account has no login email to send a code to",
};

export function mountAccountRoutes(app: Hono<AppEnv>, deps: AccountRouteDeps) {
  /** The caller's address as the limits count it (an IPv6 /64 is one caller). */
  const limitAddress = (c: Context<AppEnv>) =>
    addressForLimits(clientIp(c, deps.trustedProxyCount));

  // noBusinessCheck: the database reads and changes only the caller's own account.
  mountRoute(app, getAccountDeletionRoute, async ({ caller }) => {
    return deps.getAccountDeletion(caller.userId);
  });

  mountRoute(app, requestAccountDeletionCodeRoute, async ({ caller, c }) => {
    const result = await deps.requestAccountDeletionCode(caller.userId, limitAddress(c), {
      logger: c.get("logger"),
      requestId: c.get("requestId"),
      route: routePath(c, -1),
    });
    if (result.ok) return codeSent;
    if (result.error === "no_login_email") throw conflict(result.error, messages[result.error]);
    throw sendError(result.error);
  });

  mountRoute(app, deleteMyAccountRoute, async ({ caller, body, c }) => {
    const result = await deps.deleteMyAccount(caller.userId, body.code, limitAddress(c));
    if (result.ok) return result.value;
    if (result.error === "rate_limited" || result.error === "code_invalid") {
      throw verifyError(result.error);
    }
    throw conflict(result.error, messages[result.error]);
  });
}
