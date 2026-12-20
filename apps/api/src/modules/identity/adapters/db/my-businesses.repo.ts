// Postgres side of MyBusinessesRepo: identity.my_businesses (migration 20261219235800, B80).
import type { MyBusiness } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { MyBusinessesRepo } from "../../application/ports";

const listAnswer: z.ZodType<MyBusiness[]> = z.array(
  z.object({ id: z.string(), name: z.string(), owner: z.boolean() }),
);

export function createMyBusinessesRepo(db: Db): MyBusinessesRepo {
  return {
    list: (userId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select identity.my_businesses() as answer");
        return listAnswer.parse(row?.answer ?? []);
      }),
  };
}
