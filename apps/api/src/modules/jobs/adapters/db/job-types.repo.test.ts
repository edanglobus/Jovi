import { tradePacks } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createJobTypesRepo } from "./job-types.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const rekey = {
  id: "0193b6a0-7c00-7000-8000-000000000100",
  key: "rekey",
  name: "Rekey",
  icon: "key",
  duration_minutes: 60,
  price_min_cents: null,
  price_max_cents: null,
  fields: [{ key: "lock_count", label: "Number of locks", type: "number", required: true }],
};

describe("job types repo", () => {
  it("given a pack, when it is loaded, then its job types go to the database in snake case and the saved ones come back", async () => {
    const db = createFakeDb(() => [{ answer: [rekey] }]);
    const types = await createJobTypesRepo(db).loadTradePack(OLIVE, BUSINESS, tradePacks.locksmith);

    expect(types).toEqual([
      {
        id: rekey.id,
        key: "rekey",
        name: "Rekey",
        icon: "key",
        durationMinutes: 60,
        priceMinCents: null,
        priceMaxCents: null,
        fields: rekey.fields,
      },
    ]);
    const [call] = db.calls;
    expect(call?.userId).toBe(OLIVE);
    expect(call?.text).toBe("select jobs.load_trade_pack($1, $2, $3::text::jsonb) as answer");
    expect(call?.params.slice(0, 2)).toEqual([BUSINESS, "locksmith"]);
    const sent = JSON.parse(String(call?.params[2]));
    expect(sent).toHaveLength(tradePacks.locksmith.jobTypes.length);
    expect(sent[0]).toMatchObject({
      key: "house_lockout",
      duration_minutes: 30,
      price_min_cents: null,
    });
  });
});

describe("job types repo list", () => {
  it("given a business, when its job types are listed, then the caller's call goes to jobs.list_job_types and they come back in camel case", async () => {
    const db = createFakeDb(() => [{ answer: [rekey] }]);
    const types = await createJobTypesRepo(db).list(OLIVE, BUSINESS);

    expect(types.map((type) => [type.key, type.durationMinutes])).toEqual([["rekey", 60]]);
    expect(db.calls).toEqual([
      expect.objectContaining({
        userId: OLIVE,
        text: "select jobs.list_job_types($1) as answer",
        params: [BUSINESS],
      }),
    ]);
  });
});
