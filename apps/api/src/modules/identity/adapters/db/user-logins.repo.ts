// Postgres side of UserLoginStore (B132): identity.user_logins through definer functions only.
// No caller yet (sign up and reset come before a session), so every call runs as the system.
import type { Db } from "../../../../platform/db";
import type { UserLoginStore } from "../../application/ports";

export function createUserLoginsRepo(db: Db): UserLoginStore {
  return {
    userIdByEmail: (email) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ user_id: string | null }>(
          "select identity.user_login_by_email($1) as user_id",
          [email],
        );
        return row?.user_id ?? null;
      }),
    emailTaken: (email) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ taken: boolean }>(
          "select identity.user_login_email_taken($1) as taken",
          [email],
        );
        return row?.taken === true;
      }),
    createAccount: (account) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ outcome: string }>(
          "select identity.sign_up_account($1, $2, $3, $4, $5) as outcome",
          [account.userId, account.email, account.passwordHash, account.name, account.phone],
        );
        return row?.outcome === "created" ? "created" : "taken";
      }),
    savePassword: (userId, passwordHash) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ saved: boolean }>(
          "select identity.password_reset_save($1, $2) as saved",
          [userId, passwordHash],
        );
        return row?.saved === true;
      }),
  };
}
