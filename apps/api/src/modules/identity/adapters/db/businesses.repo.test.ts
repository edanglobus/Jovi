import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createBusinessesRepo } from "./businesses.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const row = {
  id: "0193b6a0-7c00-7000-8000-00000000000a",
  name: "Key Pro",
  timeZone: "America/New_York",
  defaultTechPercent: 35,
};
/** B537: what the repo gets has the trade too; the database answers the saved one next to the rest. */
const wanted = { ...row, tradePack: "plumbing" as const };
const saved = {
  id: row.id,
  name: "Key Pro",
  time_zone: "America/New_York",
  default_tech_percent: 35,
  trade: "plumbing",
};

describe("businesses repo", () => {
  it("given a new business, when it is created, then the database function runs as the caller with every field and the answer is mapped", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "created", business: saved } }]);
    const outcome = await createBusinessesRepo(db).create(OLIVE, wanted);
    expect(outcome).toEqual({ outcome: "created", business: row, trade: "plumbing" });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select identity.create_business($1, $2, $3, $4::smallint, $5) as answer",
        params: [row.id, "Key Pro", "America/New_York", 35, "plumbing"],
      },
    ]);
  });

  it("Given a business from before (no trade), when its create is sent again, then no trade is answered", async () => {
    const db = createFakeDb(() => [
      { answer: { outcome: "existing", business: { ...saved, trade: null } } },
    ]);

    const outcome = await createBusinessesRepo(db).create(OLIVE, wanted);

    expect(outcome).toEqual({ outcome: "existing", business: row, trade: null });
  });

  it("given an id another person used, when it is created, then the outcome is id_taken", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "id_taken" } }]);
    expect(await createBusinessesRepo(db).create(OLIVE, wanted)).toEqual({ outcome: "id_taken" });
  });

  it("given an answer outside the known shape, when it is read, then it throws instead of guessing", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "created" } }]);
    await expect(createBusinessesRepo(db).create(OLIVE, wanted)).rejects.toThrow();
  });
});
