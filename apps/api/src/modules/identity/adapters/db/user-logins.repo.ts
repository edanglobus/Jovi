// Postgres side of UserLoginStore (B132, B37): identity.user_logins and identity.users.username
// through definer functions only. Log in and reset come before a session, and the Me changes pass
// the verified caller's id, so these calls run as the system. Only `nameOf` and `phoneOf` read as the caller.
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
    savePassword: (userId, passwordHash, nameHmacs, deviceHmac) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ saved: boolean }>(
          "select identity.password_reset_save($1, $2, $3::text[], $4::text) as saved",
          [userId, passwordHash, nameHmacs, deviceHmac],
        );
        return row?.saved === true;
      }),
    userIdByUsername: (username) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ user_id: string | null }>(
          "select identity.user_login_by_username($1) as user_id",
          [username],
        );
        return row?.user_id ?? null;
      }),
    loginOf: (userId) =>
      db.asSystem(async (query) => {
        const [row] = await query<{
          email: string;
          username: string | null;
          password_hash: string | null;
        }>("select email, username, password_hash from identity.user_login_of($1)", [userId]);
        return row
          ? { email: row.email, username: row.username, passwordHash: row.password_hash }
          : null;
      }),
    // The function reads the caller's own row (auth.uid()) and takes no id.
    nameOf: (userId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ name: string | null }>("select identity.my_name() as name");
        return row?.name?.trim() || null;
      }),
    phoneOf: (userId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ phone: string | null }>("select identity.my_phone() as phone");
        return row?.phone ?? null;
      }),
    saveUsername: (userId, username, reservedHmac, keepSession) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ outcome: string }>(
          "select identity.save_username($1, $2, $3, $4::uuid) as outcome",
          [userId, username, reservedHmac, keepSession],
        );
        return row?.outcome === "saved" ? "saved" : row?.outcome === "taken" ? "taken" : "gone";
      }),
    changePassword: (userId, passwordHash, keepSession) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ saved: boolean }>(
          "select identity.change_password($1, $2, $3::uuid) as saved",
          [userId, passwordHash, keepSession],
        );
        return row?.saved === true;
      }),
    changeEmail: (userId, email, keepSession) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ outcome: string; old_email: string | null }>(
          "select outcome, old_email from identity.change_login_email($1, $2, $3::uuid)",
          [userId, email, keepSession],
        );
        if (row?.outcome === "saved" && row.old_email) {
          return { outcome: "saved", oldEmail: row.old_email };
        }
        return { outcome: row?.outcome === "taken" ? "taken" : "gone" };
      }),
    recordLogin: async (userId, deviceHmac) => {
      await db.asSystem((query) =>
        query("select audit.record_login($1, 'password', $2::text)", [userId, deviceHmac]),
      );
    },
  };
}
