// Postgres side of MyBusinessesRepo: identity.my_businesses (migrations 20261227010100, 20270102020000,
// B80, B677, B802).
import { myBusinessSchema, type PaidFeature, paidFeatures } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { MyBusinessesRepo } from "../../application/ports";

const known = (key: string): key is PaidFeature => paidFeatures.some((feature) => feature === key);

// A deploy migrates first, so the database may know a feature this API does not: that key is
// dropped. No list at all is a bug and fails, unlike the apps' reader, which shows nothing (B677).
const listAnswer = z.array(
  myBusinessSchema.extend({
    features: z.array(z.string()).transform((keys) => keys.filter(known)),
  }),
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
