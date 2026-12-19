// Postgres side of LoginAttemptStore (B37): identity.login_attempts through definer functions
// only. No caller yet at log in, so every call runs as the system.
import type { Db } from "../../../../platform/db";
import type { LoginAttemptStore } from "../../application/ports";

const iso = (date: Date) => date.toISOString();

export function createLoginAttemptsRepo(db: Db): LoginAttemptStore {
  return {
    take: ({ nameHmacs, ipHmac, at, since, nameLimit, ipLimit }) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ outcome: string; attempt_ids: string[] | null }>(
          `select outcome, attempt_ids
             from identity.login_attempt_take($1::text[], $2, $3::timestamptz, $4::timestamptz,
                                              $5, $6)`,
          [nameHmacs, ipHmac, iso(at), iso(since), nameLimit, ipLimit],
        );
        if (row?.outcome === "taken") return { outcome: "taken", ids: row.attempt_ids ?? [] };
        return { outcome: row?.outcome === "ip_limited" ? "ip_limited" : "locked" };
      }),
    forget: async (ids) => {
      await db.asSystem((query) =>
        query("select identity.login_attempt_forget($1::uuid[])", [ids]),
      );
    },
    clear: async (nameHmacs) => {
      await db.asSystem((query) =>
        query("select identity.login_attempts_clear($1::text[])", [nameHmacs]),
      );
    },
  };
}
