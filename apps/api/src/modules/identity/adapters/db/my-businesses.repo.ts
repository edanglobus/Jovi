// Postgres side of MyBusinessesRepo: identity.my_businesses (migration 20261227010100, B80, B677).
import { listMyBusinesses } from "@jovi/shared";
import type { Db } from "../../../../platform/db";
import type { MyBusinessesRepo } from "../../application/ports";

// The contract's reader: a deploy migrates first, so the database may know a feature this API
// does not (B677).
const listAnswer = listMyBusinesses.response.reads.shape.businesses;

export function createMyBusinessesRepo(db: Db): MyBusinessesRepo {
  return {
    list: (userId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select identity.my_businesses() as answer");
        return listAnswer.parse(row?.answer ?? []);
      }),
  };
}
