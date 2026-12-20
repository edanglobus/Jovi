// B110 API acceptance. Spec: agent-os/specs/2026-12-15-0529-tech-percent
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const CAL = "0193b6a0-7c00-7000-8000-0000000000c0";
const ROSA = "0193b6a0-7c00-7000-8000-0000000000d0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const REMOVED_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000c";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["team.manage", "business.manage"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  cal: { userId: CAL, businesses: {} },
  // Owner of a business that was removed: a token issued after the removal no longer lists it.
  rosa: { userId: ROSA, businesses: { [OTHER_BUSINESS]: ["business.manage", "team.manage"] } },
};

type Outcome = "changed" | "not_found" | "invalid_percent";

/**
 * A database that answers like identity.set_member_percent(business, member, percent,
 * follow_default) and identity.set_business_split(business, percent), and keeps what they save.
 */
function setup(outcome: Outcome = "changed", businessDefault = 35) {
  let defaultPercent = businessDefault;
  const db = createFakeDb((text, params) => {
    if (outcome !== "changed") return [{ answer: { outcome } }];
    if (text.includes("set_member_percent")) {
      const [business_id, user_id, percent, follow_default] = params;
      const tech_percent = follow_default ? null : percent;
      return [
        {
          answer: {
            outcome,
            member: {
              business_id,
              user_id,
              tech_percent,
              percent_in_use: tech_percent ?? defaultPercent,
            },
          },
        },
      ];
    }
    const [business_id, percent] = params;
    defaultPercent = Number(percent);
    return [{ answer: { outcome, split: { business_id, default_tech_percent: defaultPercent } } }];
  });
  const verifyToken = async (token: string): Promise<Caller> => {
    const caller = callers[token];
    if (!caller) throw new Error("unknown test token");
    return caller;
  };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
  });
  const send = (method: string, path: string, payload: unknown, token: string) =>
    app.request(path, {
      method,
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  const setPercent = (payload: unknown, token = "olive") =>
    send("POST", "/v1/members/percent", payload, token);
  const setSplit = (payload: unknown, token = "olive", businessId = BUSINESS) =>
    send("PUT", `/v1/businesses/${businessId}/split`, payload, token);
  return { setPercent, setSplit, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/members/percent", () => {
  it("given a tech at 35%, when the owner sets their percent to 40, then the answer shows techPercent 40 and percentInUse 40", async () => {
    const { setPercent, db } = setup();

    const response = await setPercent({ businessId: BUSINESS, userId: ANN, techPercent: 40 });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      member: { businessId: BUSINESS, userId: ANN, techPercent: 40, percentInUse: 40 },
    });
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS, ANN, 40, false]]);
  });

  it("given a tech at 40%, when the owner sets their percent to null, then the answer shows techPercent null and percentInUse the business default", async () => {
    const { setPercent, db } = setup("changed", 35);

    const response = await setPercent({ businessId: BUSINESS, userId: ANN, techPercent: null });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      member: { businessId: BUSINESS, userId: ANN, techPercent: null, percentInUse: 35 },
    });
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS, ANN, null, true]]);
  });

  it("given a tech at 40%, when the owner sends 40 again, then it answers 200 with the same percent", async () => {
    const { setPercent } = setup();
    const first = await setPercent({ businessId: BUSINESS, userId: ANN, techPercent: 40 });

    const again = await setPercent({ businessId: BUSINESS, userId: ANN, techPercent: 40 });

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
  });

  it("given a tech, when the owner sets their percent to 0 or to 100, then it is saved", async () => {
    const { setPercent } = setup();

    const zero = await setPercent({ businessId: BUSINESS, userId: ANN, techPercent: 0 });
    const hundred = await setPercent({ businessId: BUSINESS, userId: ANN, techPercent: 100 });

    expect(zero.status).toBe(200);
    expect(hundred.status).toBe(200);
    expect(await zero.json()).toMatchObject({ member: { techPercent: 0, percentInUse: 0 } });
    expect(await hundred.json()).toMatchObject({ member: { techPercent: 100, percentInUse: 100 } });
  });

  it.each([37.5, 101, -1, "40"])(
    "given a percent of %j, when sent to the member route, then 400 validation_failed and nothing changes",
    async (techPercent) => {
      const { setPercent, db } = setup();

      const response = await setPercent({ businessId: BUSINESS, userId: ANN, techPercent });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toEqual([]);
    },
  );

  it("given a userId who is not in the business, a removed membership or a disabled tech, when the owner sets their percent, then 404 not_found", async () => {
    const { setPercent, db } = setup("not_found");

    const response = await setPercent({ businessId: BUSINESS, userId: CAL, techPercent: 40 });

    expect(db.calls).toHaveLength(1);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("given the database answers invalid_percent, when the owner sets a percent, then 400 validation_failed", async () => {
    const { setPercent } = setup("invalid_percent");

    const response = await setPercent({ businessId: BUSINESS, userId: ANN, techPercent: 40 });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
  });

  it("given a tech of the business, when they set their own or another tech's percent, then they get 403 permission_denied and nothing changes", async () => {
    const { setPercent, db } = setup();

    const own = await setPercent({ businessId: BUSINESS, userId: ANN, techPercent: 90 }, "ann");
    const other = await setPercent({ businessId: BUSINESS, userId: OLIVE, techPercent: 90 }, "ann");

    expect(own.status).toBe(403);
    expect(other.status).toBe(403);
    expect((await errorOf(own)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("given the owner of business A, when they set a percent of a tech in business B, then they get 404 not_found and B is unchanged", async () => {
    const { setPercent, db } = setup();

    const response = await setPercent({
      businessId: OTHER_BUSINESS,
      userId: ANN,
      techPercent: 40,
    });

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("given a signed-in person with no business, when they call the member route, then they get 403 no_business", async () => {
    const { setPercent, db } = setup();

    const response = await setPercent(
      { businessId: BUSINESS, userId: ANN, techPercent: 40 },
      "cal",
    );

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("no_business");
    expect(db.calls).toEqual([]);
  });
});

describe("PUT /v1/businesses/{businessId}/split", () => {
  it("given a business at 35%, when the owner sets the default to 30, then the answer shows defaultTechPercent 30", async () => {
    const { setSplit, db } = setup();

    const response = await setSplit({ defaultTechPercent: 30 });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      split: { businessId: BUSINESS, defaultTechPercent: 30 },
    });
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS, 30]]);
  });

  it("given a business at 30%, when the owner sends 30 again, then it answers 200 with the same default", async () => {
    const { setSplit } = setup();
    const first = await setSplit({ defaultTechPercent: 30 });

    const again = await setSplit({ defaultTechPercent: 30 });

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
  });

  it.each([37.5, 101, -1, "40"])(
    "given a percent of %j, when sent to the split route, then 400 validation_failed and nothing changes",
    async (defaultTechPercent) => {
      const { setSplit, db } = setup();

      const response = await setSplit({ defaultTechPercent });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
      expect(db.calls).toEqual([]);
    },
  );

  it("given a business default of null or a missing field, when sent, then 400 validation_failed", async () => {
    const { setSplit, db } = setup();

    const asNull = await setSplit({ defaultTechPercent: null });
    const missing = await setSplit({});

    expect(asNull.status).toBe(400);
    expect(missing.status).toBe(400);
    expect((await errorOf(asNull)).code).toBe("validation_failed");
    expect((await errorOf(missing)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("given a removed (soft deleted) business, when its owner sets the default, then 404 not_found", async () => {
    const { setSplit, db } = setup();

    const response = await setSplit({ defaultTechPercent: 30 }, "rosa", REMOVED_BUSINESS);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("given the database answers invalid_percent, when the owner sets the default, then 400 validation_failed", async () => {
    const { setSplit } = setup("invalid_percent");

    const response = await setSplit({ defaultTechPercent: 30 });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
  });

  it("given a tech of the business, when they set the default, then they get 403 permission_denied and nothing changes", async () => {
    const { setSplit, db } = setup();

    const response = await setSplit({ defaultTechPercent: 90 }, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("given the owner of business A, when they set B's default, then they get 404 not_found and B is unchanged", async () => {
    const { setSplit, db } = setup();

    const response = await setSplit({ defaultTechPercent: 30 }, "olive", OTHER_BUSINESS);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("given a signed-in person with no business, when they call the split route, then they get 403 no_business", async () => {
    const { setSplit, db } = setup();

    const response = await setSplit({ defaultTechPercent: 30 }, "cal");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("no_business");
    expect(db.calls).toEqual([]);
  });
});

// B254 acceptance. Spec: agent-os/specs/2026-12-18-2010-default-share-read
type ReadOutcome = "found" | "not_found" | "refused";

/**
 * A database that answers like identity.business_split(business) for the read and
 * identity.set_business_split(business, percent) for the change, sharing one saved default.
 */
function setupRead(businessDefault = 40, readOutcome: ReadOutcome = "found") {
  let defaultPercent = businessDefault;
  const db = createFakeDb((text, params) => {
    const [business_id, percent] = params;
    if (text.includes("set_business_split")) {
      defaultPercent = Number(percent);
      return [
        {
          answer: {
            outcome: "changed",
            split: { business_id, default_tech_percent: defaultPercent },
          },
        },
      ];
    }
    if (readOutcome === "refused") throw dbRefused("only someone who manages the team can read");
    if (readOutcome === "not_found") return [{ answer: { outcome: "not_found" } }];
    return [
      {
        answer: { outcome: "found", split: { business_id, default_tech_percent: defaultPercent } },
      },
    ];
  });
  const verifyToken = async (token: string): Promise<Caller> => {
    const caller = callers[token];
    if (!caller) throw new Error("unknown test token");
    return caller;
  };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
  });
  const readSplit = (token = "olive", businessId = BUSINESS) =>
    app.request(`/v1/businesses/${businessId}/split`, {
      method: "GET",
      headers: { authorization: `Bearer ${token}` },
    });
  const setSplit = (defaultTechPercent: number, token = "olive", businessId = BUSINESS) =>
    app.request(`/v1/businesses/${businessId}/split`, {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ defaultTechPercent }),
    });
  return { readSplit, setSplit, db };
}

describe("GET /v1/businesses/{businessId}/split", () => {
  it("given business A with default percent 40, when its owner reads GET /v1/businesses/{A}/split, then the answer is 200 { split: { businessId: A, defaultTechPercent: 40 } }", async () => {
    const { readSplit, db } = setupRead(40);

    const response = await readSplit();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      split: { businessId: BUSINESS, defaultTechPercent: 40 },
    });
    expect(db.calls).toEqual([
      { userId: OLIVE, text: "select identity.business_split($1) as answer", params: [BUSINESS] },
    ]);
  });

  it("given the owner set A's default to 45 with PUT /v1/businesses/{A}/split, when they read it again, then it reads 45", async () => {
    const { readSplit, setSplit } = setupRead(40);
    await setSplit(45);

    const response = await readSplit();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      split: { businessId: BUSINESS, defaultTechPercent: 45 },
    });
  });

  it("given a business id that is not a uuid, when it is read, then the answer is 400 validation_failed", async () => {
    const { readSplit, db } = setupRead();

    const response = await readSplit("olive", "key-pro");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("given business A was removed and a token issued after the removal, when its owner reads its split, then the answer is 404 not_found and the database is not called", async () => {
    const { readSplit, db } = setupRead();

    const response = await readSplit("rosa", REMOVED_BUSINESS);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("given a token that still lists team.manage but the database refuses (42501), when the owner reads the split, then the answer is 403 permission_denied with no database words", async () => {
    const { readSplit, db } = setupRead(40, "refused");

    const response = await readSplit();

    expect(db.calls).toHaveLength(1);
    expect(response.status).toBe(403);
    const text = await response.text();
    expect(JSON.parse(text).error.code).toBe("permission_denied");
    expect(text).not.toMatch(/manages the team/);
  });

  it("given the database answers not_found (a removal racing the read), when the owner reads the split, then the answer is 404 not_found", async () => {
    const { readSplit, db } = setupRead(40, "not_found");

    const response = await readSplit();

    expect(db.calls).toHaveLength(1);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("given the read, when it runs, then no audit row is written", async () => {
    const { readSplit, db } = setupRead(40);

    const response = await readSplit();

    expect(response.status).toBe(200);
    expect(db.calls.map((c) => c.text)).toEqual(["select identity.business_split($1) as answer"]);
  });

  it("given a tech of A (no team.manage), when they read A's split, then the answer is 403 permission_denied", async () => {
    const { readSplit, db } = setupRead();

    const response = await readSplit("ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("given the owner of A, when they read business B's split, then the answer is 404 not_found", async () => {
    const { readSplit, db } = setupRead();

    const response = await readSplit("olive", OTHER_BUSINESS);

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179).
describe("GET /v1/businesses/{businessId}/split is never cached (B179)", () => {
  it("Given a read not marked `revalidate` (business split), when it is answered, then it has `Cache-Control: no-store` and no `ETag`", async () => {
    const { readSplit } = setupRead(40);

    const response = await readSplit();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("etag")).toBeNull();
  });
});
