// Until when an admin's 2-step code is good: platform.check_admin (migration 20261229100000, B680).
import { type Db, utcTime } from "../../../../platform/db";
import { asAdmin, type Caller } from "../../../../platform/http";

export const createAdminDoorRepo = (db: Db) => ({
  codeUntil: (caller: Caller): Promise<string> =>
    asAdmin(db, caller, async (query, sessionId) => {
      const [row] = await query("select platform.check_admin($1::uuid)::text as code_until", [
        sessionId,
      ]);
      return utcTime.parse(row?.code_until);
    }),
});
