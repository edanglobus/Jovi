// B29 and B111 API acceptance. Specs: agent-os/specs/2026-12-13-2205-disable-tech,
// agent-os/specs/2026-12-15-0600-re-enable-tech
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const CAL = "0193b6a0-7c00-7000-8000-0000000000c0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["team.manage", "job.create"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  cal: { userId: CAL, businesses: {} },
};

/** A database that answers like identity.disable_member. */
function setup(outcome: "disabled" | "protected_member" | "not_found" = "disabled") {
  const db = createFakeDb((_text, params) => {
    const [business_id, user_id] = params;
    if (outcome !== "disabled") return [{ answer: { outcome } }];
    return [{ answer: { outcome, member: { business_id, user_id, active: false } } }];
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
  const disable = (payload: unknown, token: string) =>
    app.request("/v1/members/disable", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  return { disable, db };
}

type EnableOutcome = "enabled" | "protected_member" | "not_found";

/** A database that answers like identity.enable_member. */
function setupEnable(outcome: EnableOutcome = "enabled") {
  const db = createFakeDb((_text, params) => {
    const [business_id, user_id] = params;
    if (outcome !== "enabled") return [{ answer: { outcome } }];
    return [{ answer: { outcome, member: { business_id, user_id, active: true } } }];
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
  const enable = (payload: unknown, token: string) =>
    app.request("/v1/members/enable", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  return { enable, db };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("POST /v1/members/disable", () => {
  it("given an owner, when they disable a tech, then they get 200 with the member not active", async () => {
    const { disable, db } = setup();
    const response = await disable({ businessId: BUSINESS, userId: ANN }, "olive");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      member: { businessId: BUSINESS, userId: ANN, active: false },
    });
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS, ANN]]);
  });

  it("given an owner, when they re-enable or disable a member who holds `business.manage`, then they get 409 protected_member", async () => {
    const { disable } = setup("protected_member");
    const response = await disable({ businessId: BUSINESS, userId: OLIVE }, "olive");
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("protected_member");
  });

  it("given an owner, when they disable someone not in the business, then they get 404 not_found", async () => {
    const { disable } = setup("not_found");
    const response = await disable({ businessId: BUSINESS, userId: ANN }, "olive");
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("given a tech, when they disable someone, then they get 403 and the database is not called", async () => {
    const { disable, db } = setup();
    const response = await disable({ businessId: BUSINESS, userId: OLIVE }, "ann");
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("given a business the caller is not in, when they disable someone in it, then they get 404 and the database is not called", async () => {
    const { disable, db } = setup();
    const response = await disable({ businessId: OTHER_BUSINESS, userId: ANN }, "olive");
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("given a body without a user id, when it is posted, then the answer is 400 validation_failed", async () => {
    const { disable, db } = setup();
    const response = await disable({ businessId: BUSINESS }, "olive");
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });
});

describe("POST /v1/members/enable", () => {
  it("given an owner, when they re-enable a disabled tech, then they get 200 with the member active", async () => {
    const { enable, db } = setupEnable();
    const response = await enable({ businessId: BUSINESS, userId: ANN }, "olive");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      member: { businessId: BUSINESS, userId: ANN, active: true },
    });
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS, ANN]]);
  });

  it("given an owner, when they re-enable an active tech, then they get 200 with the member active", async () => {
    const { enable } = setupEnable("enabled");
    const response = await enable({ businessId: BUSINESS, userId: ANN }, "olive");
    expect(response.status).toBe(200);
    expect(((await response.json()) as { member: { active: boolean } }).member.active).toBe(true);
  });

  it("given an owner, when they re-enable a member who holds `business.manage`, then they get 409 protected_member", async () => {
    const { enable } = setupEnable("protected_member");
    const response = await enable({ businessId: BUSINESS, userId: OLIVE }, "olive");
    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("protected_member");
  });

  it("given an owner, when they re-enable someone not in the business, then they get 404 not_found", async () => {
    const { enable } = setupEnable("not_found");
    const response = await enable({ businessId: BUSINESS, userId: CAL }, "olive");
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("given a tech, when they re-enable someone, then they get 403 permission_denied and the database is not called", async () => {
    const { enable, db } = setupEnable();
    const response = await enable({ businessId: BUSINESS, userId: OLIVE }, "ann");
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("given a business the caller is not in, when they re-enable someone in it, then they get 404 and the database is not called", async () => {
    const { enable, db } = setupEnable();
    const response = await enable({ businessId: OTHER_BUSINESS, userId: ANN }, "olive");
    expect(response.status).toBe(404);
    expect(db.calls).toEqual([]);
  });

  it("given a signed-in person with no business, when they re-enable someone, then they get 403 no_business", async () => {
    const { enable, db } = setupEnable();
    const response = await enable({ businessId: BUSINESS, userId: ANN }, "cal");
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("no_business");
    expect(db.calls).toEqual([]);
  });

  it("given a body without a user id or with a user id that is not a UUID, when it is posted, then the answer is 400 validation_failed", async () => {
    const { enable, db } = setupEnable();
    const missing = await enable({ businessId: BUSINESS }, "olive");
    const bad = await enable({ businessId: BUSINESS, userId: "not-a-uuid" }, "olive");
    expect(missing.status).toBe(400);
    expect((await errorOf(missing)).code).toBe("validation_failed");
    expect(bad.status).toBe(400);
    expect((await errorOf(bad)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });
});

const ZED = "0193b6a0-7c00-7000-8000-0000000000a2";

/** The rows identity.team_members answers: a jsonb array, snake_case keys. */
const teamRows = [
  {
    user_id: OLIVE,
    name: "Olive",
    phone: "+15550000001",
    role_key: "owner",
    role_name: "Owner",
    manages: true,
    takes_jobs: false,
    active: true,
    tech_percent: null,
    percent_in_use: 35,
    open_jobs: 0,
    login_email: "olive@keypro.test",
    notes: null,
    location_on: true,
  },
  {
    user_id: ANN,
    name: "Ann",
    phone: "+15550000002",
    role_key: "technician",
    role_name: "Technician",
    manages: false,
    takes_jobs: true,
    active: true,
    tech_percent: 40,
    percent_in_use: 40,
    open_jobs: 3,
    login_email: "ann@keypro.test",
    notes: null,
    location_on: true,
  },
  {
    user_id: ZED,
    name: null,
    phone: "+15550000003",
    role_key: "technician",
    role_name: "Technician",
    manages: false,
    takes_jobs: true,
    active: false,
    tech_percent: null,
    percent_in_use: 35,
    open_jobs: 1,
    login_email: null,
    notes: null,
    location_on: true,
  },
];

function setupTeam(rows: unknown[] = teamRows) {
  const db = createFakeDb(() => [{ answer: rows }]);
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
  const list = (query: string, token: string) =>
    app.request(`/v1/members${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { list, db };
}

describe("GET /v1/members", () => {
  it("given an owner, when they list members, then they get 200 with the members as the database answers them", async () => {
    const { list, db } = setupTeam();
    const response = await list(`?businessId=${BUSINESS}`, "olive");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      members: [
        {
          userId: OLIVE,
          name: "Olive",
          phone: "+15550000001",
          roleKey: "owner",
          roleName: "Owner",
          manages: true,
          takesJobs: false,
          active: true,
          techPercent: null,
          percentInUse: 35,
          openJobs: 0,
          loginEmail: "olive@keypro.test",
          notes: null,
          locationOn: true,
        },
        {
          userId: ANN,
          name: "Ann",
          phone: "+15550000002",
          roleKey: "technician",
          roleName: "Technician",
          manages: false,
          takesJobs: true,
          active: true,
          techPercent: 40,
          percentInUse: 40,
          openJobs: 3,
          loginEmail: "ann@keypro.test",
          notes: null,
          locationOn: true,
        },
        {
          userId: ZED,
          name: null,
          phone: "+15550000003",
          roleKey: "technician",
          roleName: "Technician",
          manages: false,
          takesJobs: true,
          active: false,
          techPercent: null,
          percentInUse: 35,
          openJobs: 1,
          loginEmail: null,
          notes: null,
          locationOn: true,
        },
      ],
    });
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS]]);
  });

  // B132 (spec 2026-12-15-0510-login-without-sms, choice 6): the phone is optional at sign up.
  it("given an owner who signed up with no contact phone, when the team list is read, then they are listed with phone null", async () => {
    const { list } = setupTeam([{ ...teamRows[0], phone: null }]);

    const response = await list(`?businessId=${BUSINESS}`, "olive");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      members: [expect.objectContaining({ userId: OLIVE, phone: null })],
    });
  });

  // B38 (spec 2026-12-21-0300-invite-a-tech-phone): with no phone match, the email shows who joined.
  it("Given an owner, when the team list shows a tech, then it has the tech's login email, and null for a person with no email login", async () => {
    const { list } = setupTeam();

    const response = await list(`?businessId=${BUSINESS}`, "olive");
    const { members } = (await response.json()) as {
      members: { userId: string; loginEmail?: string | null }[];
    };

    expect(response.status).toBe(200);
    const emails = Object.fromEntries(members.map((m) => [m.userId, m.loginEmail]));
    expect(emails).toEqual({ [OLIVE]: "olive@keypro.test", [ANN]: "ann@keypro.test", [ZED]: null });
  });

  it("Given a tech of a business, when they ask for its team list, then the answer is 403 permission_denied and no login email is returned", async () => {
    const { list, db } = setupTeam();

    const response = await list(`?businessId=${BUSINESS}`, "ann");
    const text = await response.text();

    expect(response.status).toBe(403);
    expect(text).toContain("permission_denied");
    expect(text).not.toMatch(/@keypro\.test|loginEmail/);
    expect(db.calls).toEqual([]);
  });

  it("Given business A's owner, when they read business B's team list, then no login email is returned", async () => {
    const { list, db } = setupTeam();

    const response = await list(`?businessId=${OTHER_BUSINESS}`, "olive");
    const text = await response.text();

    expect(response.status).toBe(404);
    expect(text).not.toMatch(/@keypro\.test|loginEmail/);
    expect(db.calls).toEqual([]);
  });

  it("given a tech, when they call the team list, then they get 403 permission_denied and the database is not called", async () => {
    const { list, db } = setupTeam();
    const response = await list(`?businessId=${BUSINESS}`, "ann");
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("given a business the caller is not in, when they call the team list for it, then they get 404 not_found and the database is not called", async () => {
    const { list, db } = setupTeam();
    expect((await list(`?businessId=${BUSINESS}`, "olive")).status).toBe(200);
    db.calls.length = 0;

    const response = await list(`?businessId=${OTHER_BUSINESS}`, "olive");
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("given a signed-in person with no business, when they call the team list, then they get 403 no_business", async () => {
    const { list, db } = setupTeam();
    const response = await list(`?businessId=${BUSINESS}`, "cal");
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("no_business");
    expect(db.calls).toEqual([]);
  });

  it("given a missing or non-UUID businessId, when the team list is called, then the answer is 400 validation_failed", async () => {
    const { list, db } = setupTeam();
    const missing = await list("", "olive");
    const bad = await list("?businessId=nope", "olive");
    expect(missing.status).toBe(400);
    expect((await errorOf(missing)).code).toBe("validation_failed");
    expect(bad.status).toBe(400);
    expect((await errorOf(bad)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });
});

// B116: a person leaves a business. Spec: agent-os/specs/2026-12-19-0215-tech-leaves-business

type LeaveOutcome = "left" | "last_manager" | "not_found";

/** A database that answers like identity.leave_business; the person is the caller (auth.uid()). */
function setupLeave(outcome: LeaveOutcome = "left") {
  const db = createFakeDb((_text, params) => {
    const [business_id] = params;
    if (outcome !== "left") return [{ answer: { outcome } }];
    return [{ answer: { outcome, member: { business_id, user_id: ANN, active: false } } }];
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
  const leave = (payload: unknown, token?: string) =>
    app.request("/v1/members/leave", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  return { leave, db };
}

describe("POST /v1/members/leave", () => {
  it("given a tech of the business, when they post leave, then the answer is 200 with their member not active", async () => {
    const { leave, db } = setupLeave();

    const response = await leave({ businessId: BUSINESS }, "ann");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      member: { businessId: BUSINESS, userId: ANN, active: false },
    });
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS]]);
  });

  it("given the database answers last_manager, when the owner posts leave, then the answer is 409 last_manager", async () => {
    const { leave } = setupLeave("last_manager");

    const response = await leave({ businessId: BUSINESS }, "olive");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("last_manager");
  });

  it("given the caller's token does not list the business, when they post leave, then the answer is 404 not_found and the database is not called", async () => {
    const { leave, db } = setupLeave();
    expect((await leave({ businessId: BUSINESS }, "ann")).status).toBe(200);
    db.calls.length = 0;

    const response = await leave({ businessId: OTHER_BUSINESS }, "ann");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("given the database answers not_found, when they post leave, then the answer is 404 not_found", async () => {
    const { leave, db } = setupLeave("not_found");

    const response = await leave({ businessId: BUSINESS }, "ann");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS]]);
  });

  it("given no sign in, when someone posts leave, then the answer is 401", async () => {
    const { leave, db } = setupLeave();

    const response = await leave({ businessId: BUSINESS });
    const signedIn = await leave({ businessId: BUSINESS }, "ann");

    expect(response.status).toBe(401);
    expect(signedIn.status).toBe(200);
    expect(db.calls).toHaveLength(1);
  });

  it("given a body with no business id, when they post leave, then the answer is 400 validation_failed", async () => {
    const { leave, db } = setupLeave();

    const response = await leave({}, "ann");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });

  it("given a tech of Key Pro, when they leave, then only their own membership changes (the body names no other person)", async () => {
    const { leave, db } = setupLeave();

    const response = await leave({ businessId: BUSINESS, userId: OLIVE }, "ann");

    expect(response.status).toBe(200);
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS]]);
    expect(db.calls.flatMap((c) => c.params)).not.toContain(OLIVE);
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179). The team is read from the database
// on every call; a 304 saves bytes only, and access is checked first.
function setupTeamReads() {
  const state = { rows: [...teamRows] };
  const db = createFakeDb((text) => {
    if (text.includes("disable_member")) {
      state.rows = state.rows.map((row) => (row.user_id === ANN ? { ...row, active: false } : row));
      return [
        {
          answer: {
            outcome: "disabled",
            member: { business_id: BUSINESS, user_id: ANN, active: false },
          },
        },
      ];
    }
    return [{ answer: state.rows }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = callers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const read = (token: string, headers: Record<string, string> = {}) =>
    app.request(`/v1/members?businessId=${BUSINESS}`, {
      headers: { authorization: `Bearer ${token}`, ...headers },
    });
  const turnOff = () =>
    app.request("/v1/members/disable", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer olive" },
      body: JSON.stringify({ businessId: BUSINESS, userId: ANN }),
    });
  return { read, turnOff, db };
}

describe("GET /v1/members revalidates (B179)", () => {
  it("Given an owner who read the team, when they read again with that `ETag`, then the answer is `Cache-Control: no-store` and 304; after a tech is turned off it is 200 with a new `ETag`", async () => {
    const { read, turnOff } = setupTeamReads();
    const first = await read("olive");
    const etag = first.headers.get("etag") ?? "";

    const same = await read("olive", { "if-none-match": etag });
    await turnOff();
    const changed = await read("olive", { "if-none-match": etag });

    expect(first.status).toBe(200);
    expect(etag).toMatch(/^W\/"/);
    expect(first.headers.get("cache-control")).toBe("no-store");
    expect(same.status).toBe(304);
    expect(same.headers.get("etag")).toBe(etag);
    expect(await same.text()).toBe("");
    expect(changed.status).toBe(200);
    expect(changed.headers.get("etag")).toMatch(/^W\/"/);
    expect(changed.headers.get("etag")).not.toBe(etag);
  });

  it("Given `If-None-Match: *`, when an owner reads the team, then the answer is 304", async () => {
    const { read } = setupTeamReads();

    const res = await read("olive", { "if-none-match": "*" });

    expect(res.status).toBe(304);
  });

  it("Given a tech (no `team.manage`), when they read the team with an owner's `ETag`, then they get the same refusal as without it", async () => {
    const { read, db } = setupTeamReads();
    const etag = (await read("olive")).headers.get("etag") ?? "";
    db.calls.length = 0;

    const res = await read("ann", { "if-none-match": etag });

    expect(etag).toMatch(/^W\//);
    expect(res.status).toBe(403);
    expect(res.headers.get("etag")).toBeNull();
    expect((await errorOf(res)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });
});

// B232: a tech's deletion request goes through the owner.
// Spec: agent-os/specs/2026-12-19-2300-tech-deletion-request (acceptance, route lines).

const ERASED_AT = "2026-12-19T23:00:00.000Z";

/** An owner who may erase (`team.erase`); Olive above only manages the team. */
const eraseCallers: Record<string, Caller> = {
  ...callers,
  owner: { userId: OLIVE, businesses: { [BUSINESS]: ["team.manage", "team.erase"] } },
};

type EraseOutcome = "erased" | "protected_member" | "member_has_started_job" | "not_found";

/** A database that answers like identity.erase_member. */
function setupErase(outcome: EraseOutcome = "erased") {
  const db = createFakeDb((_text, params) => {
    const [business_id, user_id] = params;
    if (outcome !== "erased") return [{ answer: { outcome } }];
    return [{ answer: { outcome, member: { business_id, user_id, erased_at: ERASED_AT } } }];
  });
  const verifyToken = async (token: string): Promise<Caller> => {
    const caller = eraseCallers[token];
    if (!caller) throw new Error("unknown test token");
    return caller;
  };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
  });
  const erase = (payload: unknown, token?: string) =>
    app.request("/v1/members/erase", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
  return { erase, db };
}

describe("POST /v1/members/erase", () => {
  it("Given the owner of the business, when they post erase for a tech, then the answer is 200 with the tech's business id, user id and erased time", async () => {
    const { erase, db } = setupErase();

    const response = await erase({ businessId: BUSINESS, userId: ANN }, "owner");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      member: { businessId: BUSINESS, userId: ANN, erasedAt: ERASED_AT },
    });
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS, ANN]]);
  });

  it("Given the database answers protected_member, when the owner posts erase, then the answer is 409 protected_member", async () => {
    const { erase } = setupErase("protected_member");

    const response = await erase({ businessId: BUSINESS, userId: OLIVE }, "owner");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("protected_member");
  });

  it("Given the database answers member_has_started_job, when the owner posts erase, then the answer is 409 member_has_started_job", async () => {
    const { erase } = setupErase("member_has_started_job");

    const response = await erase({ businessId: BUSINESS, userId: ANN }, "owner");

    expect(response.status).toBe(409);
    expect((await errorOf(response)).code).toBe("member_has_started_job");
  });

  it("Given the database answers not_found, when the owner posts erase, then the answer is 404 not_found", async () => {
    const { erase, db } = setupErase("not_found");

    const response = await erase({ businessId: BUSINESS, userId: CAL }, "owner");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS, CAL]]);
  });

  it("Given the caller's token does not list the business, when they post erase, then the answer is 404 not_found and the database is not called", async () => {
    const { erase, db } = setupErase();
    expect((await erase({ businessId: BUSINESS, userId: ANN }, "owner")).status).toBe(200);
    db.calls.length = 0;

    const response = await erase({ businessId: OTHER_BUSINESS, userId: ANN }, "owner");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("Given a caller without team.erase, when they post erase, then the answer is 403 and the database is not called", async () => {
    const { erase, db } = setupErase();
    expect((await erase({ businessId: BUSINESS, userId: ANN }, "owner")).status).toBe(200);
    db.calls.length = 0;

    const manager = await erase({ businessId: BUSINESS, userId: ANN }, "olive");
    const tech = await erase({ businessId: BUSINESS, userId: OLIVE }, "ann");

    expect([manager.status, tech.status]).toEqual([403, 403]);
    expect((await errorOf(manager)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("Given no sign in, when someone posts erase, then the answer is 401", async () => {
    const { erase, db } = setupErase();

    const response = await erase({ businessId: BUSINESS, userId: ANN });
    const signedIn = await erase({ businessId: BUSINESS, userId: ANN }, "owner");

    expect(response.status).toBe(401);
    expect(signedIn.status).toBe(200);
    expect(db.calls).toHaveLength(1);
  });

  it("Given a body with no user id, when the owner posts erase, then the answer is 400 validation_failed", async () => {
    const { erase, db } = setupErase();
    expect((await erase({ businessId: BUSINESS, userId: ANN }, "owner")).status).toBe(200);
    db.calls.length = 0;

    const response = await erase({ businessId: BUSINESS }, "owner");

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(db.calls).toEqual([]);
  });
});

// B305: Past members and Erase on the web Team page. The owner lists the techs who left on their
// own. Spec: agent-os/specs/2026-12-21-0026-web-past-members-erase (acceptance, route lines; who
// is listed is pgTAP supabase/tests/past_members.sql).
// Assumed: the handler calls identity.past_members(businessId), which answers a jsonb array with
// snake_case keys (user_id, name, phone, left_at, jobs, erased_at), as identity.team_members.

const JORDAN = "0193b6a0-7c00-7000-8000-0000000000d0";
const LOCK_CO_OWNER = "0193b6a0-7c00-7000-8000-0000000000b0";
const LEFT_AT = "2026-12-03T17:00:00.000Z";

/** Owners of Key Pro (BUSINESS) and Lock Co (OTHER_BUSINESS), each holding team.erase in their own. */
const pastCallers: Record<string, Caller> = {
  ...callers,
  owner: { userId: OLIVE, businesses: { [BUSINESS]: ["team.manage", "team.erase"] } },
  lockCoOwner: {
    userId: LOCK_CO_OWNER,
    businesses: { [OTHER_BUSINESS]: ["team.manage", "team.erase"] },
  },
};

const jordanRow = {
  user_id: JORDAN,
  name: "Jordan Hayes",
  phone: "+13475550188",
  left_at: LEFT_AT,
  jobs: 38,
  erased_at: null,
  balance_cents: null,
};

/** A database that answers like identity.past_members. */
function setupPast(rows: unknown[] = [jordanRow]) {
  const db = createFakeDb(() => [{ answer: rows }]);
  const verifyToken = async (token: string): Promise<Caller> => {
    const caller = pastCallers[token];
    if (!caller) throw new Error("unknown test token");
    return caller;
  };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
  });
  const listPast = (query: string, token: string) =>
    app.request(`/v1/past-members${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { listPast, db };
}

describe("GET /v1/past-members", () => {
  it("Given Jordan left Key Pro, when the owner lists past members, then Jordan shows with name, phone, leftAt the time he left, jobs the count of Key Pro jobs he still holds and erasedAt null", async () => {
    const { listPast, db } = setupPast();

    const response = await listPast(`?businessId=${BUSINESS}`, "owner");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      pastMembers: [
        {
          userId: JORDAN,
          name: "Jordan Hayes",
          phone: "+13475550188",
          leftAt: LEFT_AT,
          jobs: 38,
          erasedAt: null,
          balanceCents: null,
        },
      ],
    });
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS]]);
  });

  it("Given no one left Key Pro, when the owner lists past members, then the list is empty", async () => {
    const { listPast } = setupPast([]);

    const response = await listPast(`?businessId=${BUSINESS}`, "owner");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ pastMembers: [] });
  });

  it("Given a caller whose actions for Key Pro hold team.manage but not team.erase, when they list past members, then they get 403", async () => {
    const { listPast, db } = setupPast();
    expect((await listPast(`?businessId=${BUSINESS}`, "owner")).status).toBe(200);
    db.calls.length = 0;

    const response = await listPast(`?businessId=${BUSINESS}`, "olive");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("Given a tech of Key Pro, when they list past members, then they get 403", async () => {
    const { listPast, db } = setupPast();
    expect((await listPast(`?businessId=${BUSINESS}`, "owner")).status).toBe(200);
    db.calls.length = 0;

    const response = await listPast(`?businessId=${BUSINESS}`, "ann");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("Given the owner of Lock Co, when they list Key Pro's past members, then they get 404", async () => {
    const { listPast, db } = setupPast();
    expect((await listPast(`?businessId=${OTHER_BUSINESS}`, "lockCoOwner")).status).toBe(200);
    db.calls.length = 0;

    const response = await listPast(`?businessId=${BUSINESS}`, "lockCoOwner");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });

  it("Given a past members answer, when it is sent, then it is no-store", async () => {
    const { listPast } = setupPast();

    const response = await listPast(`?businessId=${BUSINESS}`, "owner");

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

// B320: the open balance on each past member. Spec:
// agent-os/specs/2026-12-21-1427-web-past-member-balance (acceptance, route lines; the sums and
// the balance.view_all gate are pgTAP supabase/tests/past_members.sql).
// Assumed: identity.past_members adds balance_cents to each row (bigint cents, as ledger.balances;
// null when the caller lacks balance.view_all), and the repo sends it as balanceCents.

const SAM = "0193b6a0-7c00-7000-8000-0000000000d1";
const PAST_ERASED_AT = "2026-12-16T18:00:00.000Z";

const balanceCallers: Record<string, Caller> = {
  ...pastCallers,
  eraser: { userId: ANN, businesses: { [BUSINESS]: ["team.manage", "team.erase"] } },
};

/** A database that answers like identity.past_members with balance_cents. */
function setupBalance(rows: unknown[]) {
  const db = createFakeDb(() => [{ answer: rows }]);
  const verifyToken = async (token: string): Promise<Caller> => {
    const caller = balanceCallers[token];
    if (!caller) throw new Error("unknown test token");
    return caller;
  };
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken,
    db,
  });
  const listPast = (query: string, token: string) =>
    app.request(`/v1/past-members${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { listPast, db };
}

const balancesOf = async (response: Response) =>
  ((await response.json()) as { pastMembers: { userId: string; balanceCents: unknown }[] })
    .pastMembers;

describe("GET /v1/past-members balance", () => {
  it("Given Jordan left Key Pro owing $416.50 in entries not settled, when the owner lists past members, then Jordan's balanceCents is -41650", async () => {
    const { listPast } = setupBalance([{ ...jordanRow, balance_cents: -41650 }]);

    const response = await listPast(`?businessId=${BUSINESS}`, "owner");

    expect(response.status).toBe(200);
    expect(await balancesOf(response)).toEqual([
      expect.objectContaining({ userId: JORDAN, balanceCents: -41650 }),
    ]);
  });

  it("Given Key Pro owes Sam $63.00 in entries not settled, when the owner lists past members, then Sam's balanceCents is 6300", async () => {
    const { listPast } = setupBalance([
      { ...jordanRow, user_id: SAM, name: "Sam", jobs: 1, balance_cents: 6300 },
    ]);

    const response = await listPast(`?businessId=${BUSINESS}`, "owner");

    expect(response.status).toBe(200);
    expect(await balancesOf(response)).toEqual([
      expect.objectContaining({ userId: SAM, balanceCents: 6300 }),
    ]);
  });

  it("Given Jordan left with no ledger entries, when the owner lists past members, then his balanceCents is 0", async () => {
    const { listPast } = setupBalance([{ ...jordanRow, balance_cents: 0 }]);

    const response = await listPast(`?businessId=${BUSINESS}`, "owner");

    expect(response.status).toBe(200);
    expect(await balancesOf(response)).toEqual([
      expect.objectContaining({ userId: JORDAN, balanceCents: 0 }),
    ]);
  });

  it("Given Jordan left owing $416.50 and the owner erased him, when the owner lists past members, then his row has erasedAt set and balanceCents -41650", async () => {
    const { listPast } = setupBalance([
      { ...jordanRow, name: null, phone: null, erased_at: PAST_ERASED_AT, balance_cents: -41650 },
    ]);

    const response = await listPast(`?businessId=${BUSINESS}`, "owner");

    expect(response.status).toBe(200);
    expect(await balancesOf(response)).toEqual([
      expect.objectContaining({ userId: JORDAN, erasedAt: PAST_ERASED_AT, balanceCents: -41650 }),
    ]);
  });

  it("Given a caller whose actions for Key Pro hold team.erase but not balance.view_all, when they list past members, then every balanceCents is null", async () => {
    const { listPast, db } = setupBalance([
      { ...jordanRow, balance_cents: null },
      { ...jordanRow, user_id: SAM, name: "Sam", jobs: 1, balance_cents: null },
    ]);

    const response = await listPast(`?businessId=${BUSINESS}`, "eraser");

    expect(response.status).toBe(200);
    expect((await balancesOf(response)).map((m) => m.balanceCents)).toEqual([null, null]);
    expect(db.calls.map((c) => c.params)).toEqual([[BUSINESS]]);
  });

  it("Given a caller whose actions for Key Pro hold team.manage but not team.erase, when they list past members, then they still get 403", async () => {
    const { listPast, db } = setupBalance([{ ...jordanRow, balance_cents: -41650 }]);

    const response = await listPast(`?businessId=${BUSINESS}`, "olive");

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(db.calls).toEqual([]);
  });

  it("Given the owner of Lock Co, when they list Key Pro's past members, then they still get 404", async () => {
    const { listPast, db } = setupBalance([{ ...jordanRow, balance_cents: -41650 }]);

    const response = await listPast(`?businessId=${BUSINESS}`, "lockCoOwner");

    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
    expect(db.calls).toEqual([]);
  });
});
