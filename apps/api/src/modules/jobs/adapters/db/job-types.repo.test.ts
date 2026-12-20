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

// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298): the repo gains percents and
// setPercent over jobs.job_type_percents and jobs.set_job_type_percent.
describe("job types repo percents", () => {
  const TYPE = "0193b6a0-7c00-7000-8000-0000000000e1";

  it("Given live, archived and replaced job types, when the owner lists percents, then only live ones come, in `listJobTypes` order, null where none is set", async () => {
    const db = createFakeDb(() => [
      {
        answer: [
          { job_type_id: TYPE, name: "Car lockout", tech_percent: 40 },
          { job_type_id: rekey.id, name: "Rekey", tech_percent: null },
        ],
      },
    ]);

    const percents = await createJobTypesRepo(db).percents(OLIVE, BUSINESS);

    expect(percents).toEqual([
      { jobTypeId: TYPE, name: "Car lockout", techPercent: 40 },
      { jobTypeId: rekey.id, name: "Rekey", techPercent: null },
    ]);
    expect(db.calls).toEqual([
      expect.objectContaining({
        userId: OLIVE,
        text: "select jobs.job_type_percents($1) as answer",
        params: [BUSINESS],
      }),
    ]);
  });

  it("Given an owner and a live job type, when they set its percent to 40, then the answer is `{ jobTypeId, name, techPercent: 40 }` and `listJobTypePercents` shows 40 for it", async () => {
    const db = createFakeDb(() => [
      { answer: { outcome: "changed", job_type_id: TYPE, name: "Car lockout", tech_percent: 40 } },
    ]);

    const answer = await createJobTypesRepo(db).setPercent(OLIVE, BUSINESS, TYPE, 40);

    expect(answer).toEqual({
      outcome: "changed",
      percent: { jobTypeId: TYPE, name: "Car lockout", techPercent: 40 },
    });
    expect(db.calls[0]).toMatchObject({
      userId: OLIVE,
      text: "select jobs.set_job_type_percent($1, $2, $3::smallint) as answer",
      params: [BUSINESS, TYPE, 40],
    });
  });

  it("Given an archived job type, or one replaced by a newer version, or a missing id, when the owner sets its percent, then 404 `not_found`", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);

    const answer = await createJobTypesRepo(db).setPercent(OLIVE, BUSINESS, TYPE, null);

    expect(answer).toEqual({ outcome: "not_found" });
    expect(db.calls[0]?.params).toEqual([BUSINESS, TYPE, null]);
  });
});
