import { describe, expect, it } from "vitest";
import { createFakeDb } from "../../../../platform/db";
import { createSplitPercentsRepo } from "./split-percents.repo";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const KEY_PRO = "0193b6a0-7c00-7000-8000-00000000000a";

describe("split percents repo", () => {
  it("given a null percent, when it is saved, then the function runs as the caller with follow_default true and the answer is mapped", async () => {
    const member = { business_id: KEY_PRO, user_id: ANN, tech_percent: null, percent_in_use: 35 };
    const db = createFakeDb(() => [{ answer: { outcome: "changed", member } }]);
    const outcome = await createSplitPercentsRepo(db).setMemberPercent(OLIVE, KEY_PRO, ANN, null);
    expect(outcome).toEqual({
      outcome: "changed",
      member: { businessId: KEY_PRO, userId: ANN, techPercent: null, percentInUse: 35 },
    });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select identity.set_member_percent($1, $2, $3, $4) as answer",
        params: [KEY_PRO, ANN, null, true],
      },
    ]);
  });

  it("given a new default, when it is saved, then the function runs as the caller and the answer is mapped", async () => {
    const split = { business_id: KEY_PRO, default_tech_percent: 30 };
    const db = createFakeDb(() => [{ answer: { outcome: "changed", split } }]);
    const outcome = await createSplitPercentsRepo(db).setBusinessSplit(OLIVE, KEY_PRO, 30);
    expect(outcome).toEqual({
      outcome: "changed",
      split: { businessId: KEY_PRO, defaultTechPercent: 30 },
    });
    expect(db.calls).toEqual([
      {
        userId: OLIVE,
        text: "select identity.set_business_split($1, $2) as answer",
        params: [KEY_PRO, 30],
      },
    ]);
  });

  it("given an answer with an id that is not a uuid, when it is read, then it throws instead of guessing", async () => {
    const split = { business_id: "key-pro", default_tech_percent: 30 };
    const db = createFakeDb(() => [{ answer: { outcome: "changed", split } }]);
    await expect(
      createSplitPercentsRepo(db).setBusinessSplit(OLIVE, KEY_PRO, 30),
    ).rejects.toThrow();
  });
});

describe("split percents repo: read the default (B254)", () => {
  it("given business A with default percent 40, when it is read, then the function runs as the caller and the answer is mapped", async () => {
    const split = { business_id: KEY_PRO, default_tech_percent: 40 };
    const db = createFakeDb(() => [{ answer: { outcome: "found", split } }]);

    const outcome = await createSplitPercentsRepo(db).readBusinessSplit(OLIVE, KEY_PRO);

    expect(outcome).toEqual({
      outcome: "found",
      split: { businessId: KEY_PRO, defaultTechPercent: 40 },
    });
    expect(db.calls).toEqual([
      { userId: OLIVE, text: "select identity.business_split($1) as answer", params: [KEY_PRO] },
    ]);
  });

  it("given business A was removed, when it is read, then the answer is not_found", async () => {
    const db = createFakeDb(() => [{ answer: { outcome: "not_found" } }]);

    const outcome = await createSplitPercentsRepo(db).readBusinessSplit(OLIVE, KEY_PRO);

    expect(outcome).toEqual({ outcome: "not_found" });
  });
});
