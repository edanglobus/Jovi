// HTTP side of Delete my account (B323, spec 2026-12-22-0130-delete-my-account).
import {
  deleteMyAccount as deleteMyAccountRoute,
  getAccountDeletion as getAccountDeletionRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { conflict } from "../../../../platform/errors";
import { type AppEnv, mountRoute } from "../../../../platform/http";
import type {
  DeleteAccountError,
  deleteMyAccount,
  getAccountDeletion,
} from "../../application/delete-account";

export interface AccountRouteDeps {
  getAccountDeletion: ReturnType<typeof getAccountDeletion>;
  deleteMyAccount: ReturnType<typeof deleteMyAccount>;
}

const messages: Record<DeleteAccountError, string> = {
  open_balance: "Settle what you owe or are owed first",
  started_job: "Finish or hand back your job on the way or arrived first",
};

export function mountAccountRoutes(app: Hono<AppEnv>, deps: AccountRouteDeps) {
  // noBusinessCheck: the database reads and changes only the caller's own account.
  mountRoute(app, getAccountDeletionRoute, async ({ caller }) => {
    return deps.getAccountDeletion(caller.userId);
  });

  mountRoute(app, deleteMyAccountRoute, async ({ caller }) => {
    const result = await deps.deleteMyAccount(caller.userId);
    if (result.ok) return result.value;
    throw conflict(result.error, messages[result.error]);
  });
}
