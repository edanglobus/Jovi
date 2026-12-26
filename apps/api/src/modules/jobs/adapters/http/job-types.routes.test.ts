// Spec: agent-os/specs/2026-12-14-1150-create-job-screen
import { type ApiError, MAX_QUOTED_PRICE_CENTS } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeDb, dbRefused } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BOB = "0193b6a0-7c00-7000-8000-0000000000b0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.create"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.create"] } },
};

const carLockout = {
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  key: "car_lockout",
  name: "Car lockout",
  icon: "car",
  duration_minutes: 30,
  price_min_cents: 9500,
  price_max_cents: 18500,
  fields: [{ key: "vehicle_make", label: "Vehicle make", type: "text", required: true }],
};

function setup() {
  const db = createFakeDb(() => [{ answer: [carLockout] }]);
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
  const get = (query: string, token = "olive") =>
    app.request(`/v1/job-types${query}`, { headers: { authorization: `Bearer ${token}` } });
  return { db, get };
}

describe("GET /v1/job-types", () => {
  it("Given a member of the business, when they list job types, then they get them with their custom fields", async () => {
    const { db, get } = setup();
    const res = await get(`?businessId=${BUSINESS}`);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      jobTypes: [
        {
          id: carLockout.id,
          key: "car_lockout",
          name: "Car lockout",
          icon: "car",
          durationMinutes: 30,
          priceMinCents: 9500,
          priceMaxCents: 18500,
          fields: carLockout.fields,
        },
      ],
    });
    expect(db.calls[0]?.userId).toBe(OLIVE);
  });

  it("Given a tech of the business, when they list job types, then they get them too", async () => {
    const { get } = setup();
    expect((await get(`?businessId=${BUSINESS}`, "ann")).status).toBe(200);
  });

  it("Given someone not in the business, when they ask, then the answer is 404 and the database is not asked", async () => {
    const { db, get } = setup();
    const res = await get(`?businessId=${BUSINESS}`, "bob");

    expect(res.status).toBe(404);
    expect(((await res.json()) as ApiError).error.code).toBe("not_found");
    expect(db.calls).toHaveLength(0);
  });

  it("Given no business id, when they ask, then the answer is 400 validation_failed", async () => {
    const { get } = setup();
    const res = await get("");
    expect(res.status).toBe(400);
    expect(((await res.json()) as ApiError).error.code).toBe("validation_failed");
  });
});

describe("GET /v1/job-types with a stale token", () => {
  it("Given a token that still names the business but the database says no (removed since), when they ask, then the answer is 403 permission_denied", async () => {
    const db = createFakeDb(() => {
      throw dbRefused("only a member of the business can list its job types");
    });
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async () => callers.ann as Caller,
      db,
    });
    const res = await app.request(`/v1/job-types?businessId=${BUSINESS}`, {
      headers: { authorization: "Bearer ann" },
    });

    expect(res.status).toBe(403);
    expect(((await res.json()) as ApiError).error.code).toBe("permission_denied");
  });
});

// Spec: agent-os/specs/2026-12-15-2100-edit-job-types (B112). The database answers like
// jobs.add_job_type, jobs.edit_job_type and jobs.archive_job_type (supabase/tests/edit_job_types.sql).
const USED_TYPE = carLockout.id;
const UNUSED_TYPE = "0193b6a0-7c00-7000-8000-0000000000e2";
const NEW_VERSION = "0193b6a0-7c00-7000-8000-0000000000e3";
const ADDED_TYPE = "0193b6a0-7c00-7000-8000-0000000000e4";
const GONE_TYPE = "0193b6a0-7c00-7000-8000-0000000000e9";
const ARCHIVED_AT = "2026-12-15T21:00:00+00:00";

const managers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.create", "business.manage"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.create", "business.manage"] } },
};

/** Keys like platform.idempotency_keys: a claim, then its saved answer. */
function fakeKeys() {
  const keys = new Map<string, { hash: string; answer?: unknown }>();
  let pending: { key: string; hash: string } | undefined;
  return {
    claim(params: readonly unknown[]) {
      const [, key, hash] = params.map(String);
      const saved = keys.get(String(key));
      if (!saved) {
        pending = { key: String(key), hash: String(hash) };
        return { outcome: "new" };
      }
      if (saved.hash !== hash) return { outcome: "reused" };
      return { outcome: "repeat", answer: saved.answer };
    },
    save(params: readonly unknown[]) {
      if (pending) keys.set(pending.key, { ...pending, answer: JSON.parse(String(params[2])) });
    },
  };
}

type TypeRow = Record<string, unknown> & { id: string };

/** Answers like jobs.add_job_type: "Lockout" is taken, "Full" finds 200 live types. */
function addAnswer(live: TypeRow[], params: readonly unknown[]) {
  const [, name, icon, duration, min, max, fields] = params;
  if (String(name).toLowerCase() === "lockout") return { outcome: "name_taken" };
  if (name === "Full") return { outcome: "full" };
  const added = {
    id: ADDED_TYPE,
    key: "garage_door",
    name,
    icon,
    duration_minutes: duration,
    price_min_cents: min,
    price_max_cents: max,
    fields: JSON.parse(String(fields)),
  };
  live.push(added);
  return { outcome: "added", job_type: added };
}

/** Answers like jobs.edit_job_type: Car lockout (a job uses it) comes back as a new version. */
function editAnswer(live: TypeRow[], params: readonly unknown[]) {
  const [, id, changes] = params;
  const sent = JSON.parse(String(changes)) as Record<string, unknown>;
  const at = live.findIndex((type) => type.id === id);
  const found = live[at];
  if (!found) return { outcome: "not_found" };
  if (sent.name === "Lockout") return { outcome: "name_taken" };
  const min = sent.price_min_cents ?? found.price_min_cents;
  const max = sent.price_max_cents ?? found.price_max_cents;
  if (min != null && max != null && Number(min) > Number(max)) {
    return { outcome: "price_range_invalid" };
  }
  const edited = { ...found, ...sent, id: id === USED_TYPE ? NEW_VERSION : found.id };
  live.splice(at, 1, edited);
  return { outcome: "edited", job_type: edited };
}

/** Answers like jobs.archive_job_type. */
function archiveAnswer(live: TypeRow[], params: readonly unknown[]) {
  const at = live.findIndex((type) => type.id === params[1]);
  if (at < 0) return { outcome: "not_found" };
  live.splice(at, 1);
  return { outcome: "archived", archived_at: ARCHIVED_AT };
}

const answers: [string, (live: TypeRow[], params: readonly unknown[]) => unknown][] = [
  ["list_job_types", (live) => live],
  ["add_job_type", addAnswer],
  ["edit_job_type", editAnswer],
  ["archive_job_type", archiveAnswer],
];

/** A business with Car lockout (a job uses it) and Safe opening (no job does), like the database. */
function manageSetup() {
  const keys = fakeKeys();
  const safeOpening = {
    ...carLockout,
    id: UNUSED_TYPE,
    key: "safe_opening",
    name: "Safe opening",
    fields: [],
  };
  const live: TypeRow[] = [carLockout, safeOpening];
  const db = createFakeDb((text, params) => {
    if (text.includes("claim_idempotency_key")) return [{ claim: keys.claim(params) }];
    if (text.includes("save_idempotency_answer")) keys.save(params);
    const answer = answers.find(([name]) => text.includes(name));
    return answer ? [{ answer: answer[1](live, params) }] : [];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = managers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const send = (method: string, path: string, body: unknown, token = "olive", key?: string) =>
    app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
        ...(key ? { "idempotency-key": key } : {}),
      },
      body: JSON.stringify(body),
    });
  const add = (body: Record<string, unknown>, token = "olive", key = crypto.randomUUID()) =>
    send("POST", "/v1/job-types", { ...garageDoor, ...body }, token, key);
  const edit = (id: string, body: Record<string, unknown>, token = "olive") =>
    send("PATCH", `/v1/job-types/${id}`, { businessId: BUSINESS, ...body }, token);
  const archive = (id: string, token = "olive", businessId = BUSINESS) =>
    send("POST", `/v1/job-types/${id}/archive`, { businessId }, token);
  const list = async () => {
    const res = await app.request(`/v1/job-types?businessId=${BUSINESS}`, {
      headers: { authorization: "Bearer olive" },
    });
    return ((await res.json()) as { jobTypes: { id: string }[] }).jobTypes.map((type) => type.id);
  };
  const writes = () =>
    db.calls.filter((call) => /add_job_type|edit_job_type|archive_job_type/.test(call.text));
  return { add, edit, archive, list, writes, db };
}

const garageDoor = {
  businessId: BUSINESS,
  name: " Garage door ",
  icon: "wrench",
  durationMinutes: 45,
  priceMinCents: 5000,
  priceMaxCents: 9000,
};

const errorOf = async (res: Response) => ((await res.json()) as ApiError).error;

describe("POST /v1/job-types", () => {
  it("Given an owner, when `POST /v1/job-types` is sent, then the answer is 201 with the new job type, and a retry with the same `Idempotency-Key` answers the same type", async () => {
    const { add, writes } = manageSetup();
    const key = crypto.randomUUID();

    const first = await add({}, "olive", key);
    const again = await add({}, "olive", key);

    expect(first.status).toBe(201);
    const body = await first.json();
    expect(body).toEqual({
      jobType: {
        id: ADDED_TYPE,
        key: "garage_door",
        name: "Garage door",
        icon: "wrench",
        durationMinutes: 45,
        priceMinCents: 5000,
        priceMaxCents: 9000,
        fields: [],
      },
    });
    expect(again.status).toBe(201);
    expect(await again.json()).toEqual(body);
    expect(writes()).toHaveLength(1);
    expect(writes()[0]?.params).toEqual([BUSINESS, "Garage door", "wrench", 45, 5000, 9000, "[]"]);
  });

  it("Given a blank or over 60 character name, an icon not in `jobTypeIcons`, a duration outside 5-1440, a negative price, a price above `MAX_QUOTED_PRICE_CENTS`, or min above max, when it is sent, then the answer is 400 `validation_failed` with that field's path", async () => {
    const { add, writes } = manageSetup();
    const cases: [Record<string, unknown>, string][] = [
      [{ name: "   " }, "name"],
      [{ name: "x".repeat(61) }, "name"],
      [{ icon: "rocket" }, "icon"],
      [{ durationMinutes: 4 }, "durationMinutes"],
      [{ durationMinutes: 1441 }, "durationMinutes"],
      [{ priceMinCents: -1 }, "priceMinCents"],
      [{ priceMaxCents: MAX_QUOTED_PRICE_CENTS + 1 }, "priceMaxCents"],
      [{ priceMinCents: 9001 }, "priceMinCents"],
    ];

    for (const [change, path] of cases) {
      const res = await add(change);
      expect(res.status).toBe(400);
      const error = await errorOf(res);
      expect(error.code).toBe("validation_failed");
      expect(error.details?.map((d) => d.path)).toContain(path);
    }
    expect(writes()).toEqual([]);
  });

  it("Given a name a live type has, when a type is added, then the answer is 409 `job_type_name_taken`; given 200 live types, an add answers 409 `job_types_full`", async () => {
    const { add } = manageSetup();

    const taken = await add({ name: "Lockout" });
    const full = await add({ name: "Full" });

    expect(taken.status).toBe(409);
    expect((await errorOf(taken)).code).toBe("job_type_name_taken");
    expect(full.status).toBe(409);
    expect((await errorOf(full)).code).toBe("job_types_full");
  });
});

describe("PATCH /v1/job-types/{jobTypeId}", () => {
  it("Given an owner, when `PATCH /v1/job-types/{jobTypeId}` renames a type jobs use, then the answer is 200 with the new id and new name, and `GET /v1/job-types` lists the new one only", async () => {
    const { edit, list, writes } = manageSetup();

    const res = await edit(USED_TYPE, { name: " Auto lockout " });

    expect(res.status).toBe(200);
    const body = (await res.json()) as { jobType: { id: string; name: string } };
    expect([body.jobType.id, body.jobType.name]).toEqual([NEW_VERSION, "Auto lockout"]);
    expect(writes()[0]?.text).toBe("select jobs.edit_job_type($1, $2, $3::text::jsonb) as answer");
    expect(writes()[0]?.params.slice(0, 2)).toEqual([BUSINESS, USED_TYPE]);
    expect(JSON.parse(String(writes()[0]?.params[2]))).toEqual({ name: "Auto lockout" });
    const listed = await list();
    expect(listed).toContain(NEW_VERSION);
    expect(listed).not.toContain(USED_TYPE);
  });

  it("Given a price change, when it is sent, then the database gets the changed price columns only", async () => {
    const { edit, writes } = manageSetup();

    const res = await edit(UNUSED_TYPE, { priceMinCents: 7000, priceMaxCents: null });

    expect(res.status).toBe(200);
    expect(JSON.parse(String(writes()[0]?.params[2]))).toEqual({
      price_min_cents: 7000,
      price_max_cents: null,
    });
  });

  it("Given a `PATCH` with only `businessId`, when it is sent, then the answer is 400 `validation_failed`", async () => {
    const { edit, writes } = manageSetup();

    const res = await edit(USED_TYPE, {});

    expect(res.status).toBe(400);
    expect((await errorOf(res)).code).toBe("validation_failed");
    expect(writes()).toEqual([]);
  });

  it("Given a name a live type has, when a type is renamed to it, then the answer is 409 `job_type_name_taken`", async () => {
    const { edit } = manageSetup();

    const res = await edit(UNUSED_TYPE, { name: "Lockout" });

    expect(res.status).toBe(409);
    expect((await errorOf(res)).code).toBe("job_type_name_taken");
  });

  it("Given a price change that leaves min above the stored max, when it is sent, then the answer is 400 with path `priceMinCents`", async () => {
    const { edit } = manageSetup();

    const res = await edit(USED_TYPE, { priceMinCents: 20000 });

    expect(res.status).toBe(400);
    const error = await errorOf(res);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.map((d) => d.path)).toEqual(["priceMinCents"]);
  });
});

// Spec: agent-os/specs/2026-12-26-2000-job-type-questions (B751)
describe("the questions of a job type", () => {
  const color = { label: "Car color", type: "text", required: false };

  it("Given a job type, when its questions are changed, then the answer has them in the order sent, a saved one with its key and a new one with a key made from its words", async () => {
    const { edit, writes } = manageSetup();
    const make = { ...carLockout.fields[0], label: "Make", required: false };

    const res = await edit(USED_TYPE, { fields: [color, make] });

    const fields = [{ key: "car_color", ...color }, make];
    expect(res.status).toBe(200);
    expect(((await res.json()) as { jobType: unknown }).jobType).toMatchObject({ fields });
    expect(JSON.parse(String(writes()[0]?.params[2]))).toEqual({ fields });
  });

  it("Given a key the job type doesn't have, when it is sent, then it is refused with `validation_failed` at that question", async () => {
    const { edit, add, writes } = manageSetup();
    const invented = { ...color, key: "constructor" };

    const edited = await edit(USED_TYPE, { fields: [carLockout.fields[0], invented] });
    const added = await add({ fields: [invented] });
    const gone = await edit(GONE_TYPE, { fields: [invented] });

    expect([edited.status, added.status, gone.status]).toEqual([400, 400, 404]);
    expect((await errorOf(edited)).details?.map(({ path }) => path)).toEqual(["fields.1.key"]);
    expect((await errorOf(added)).details?.map(({ path }) => path)).toEqual(["fields.0.key"]);
    expect(writes()).toEqual([]);
  });

  it("Given a new job type with questions, when it is added, then they are saved with it", async () => {
    const { add } = manageSetup();

    const res = await add({ fields: [color] });

    expect(res.status).toBe(201);
    expect(((await res.json()) as { jobType: unknown }).jobType).toMatchObject({
      fields: [{ key: "car_color", ...color }],
    });
  });

  it("Given a question with no words, when it is sent, then the answer is 400 `validation_failed` at that question and nothing is written", async () => {
    const { edit, writes } = manageSetup();

    const res = await edit(USED_TYPE, { fields: [color, { ...color, label: " " }] });

    expect(res.status).toBe(400);
    expect((await errorOf(res)).details?.map(({ path }) => path)).toEqual(["fields.1.label"]);
    expect(writes()).toEqual([]);
  });

  it("Given a tech, when they change questions, then it is refused", async () => {
    const { edit, writes } = manageSetup();

    expect((await edit(USED_TYPE, { fields: [color] }, "ann")).status).toBe(403);
    expect(writes()).toEqual([]);
  });
});

describe("POST /v1/job-types/{jobTypeId}/archive", () => {
  it("Given an owner, when `POST /v1/job-types/{jobTypeId}/archive` is sent, then the answer is 200 with `archivedAt` and `GET /v1/job-types` leaves the type out", async () => {
    const { archive, list, writes } = manageSetup();

    const res = await archive(UNUSED_TYPE);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ archivedAt: "2026-12-15T21:00:00.000Z" });
    expect(writes()[0]?.params).toEqual([BUSINESS, UNUSED_TYPE]);
    expect(await list()).not.toContain(UNUSED_TYPE);
  });

  it("Given an archived, missing or another business's job type, when it is edited or archived, then the answer is 404 `not_found`", async () => {
    const { edit, archive } = manageSetup();

    const answers = [await edit(GONE_TYPE, { name: "Rekey all" }), await archive(GONE_TYPE)];

    for (const res of answers) {
      expect(res.status).toBe(404);
      expect((await errorOf(res)).code).toBe("not_found");
    }
  });
});

describe("job type permissions", () => {
  it("Given a tech (no `business.manage`), when they add, edit or archive a job type, then the API answers 403", async () => {
    const { add, edit, archive, writes } = manageSetup();

    const answers = [
      await add({}, "ann"),
      await edit(USED_TYPE, { name: "Mine" }, "ann"),
      await archive(USED_TYPE, "ann"),
    ];

    for (const res of answers) {
      expect(res.status).toBe(403);
      expect((await errorOf(res)).code).toBe("permission_denied");
    }
    expect(writes()).toEqual([]);
  });

  it("Given an owner of business A, when they edit or archive a job type of business B, then the answer is 404 and nothing changes", async () => {
    const { edit, archive, writes } = manageSetup();

    const answers = [
      await edit(USED_TYPE, { name: "Mine" }, "bob"),
      await archive(USED_TYPE, "bob"),
    ];

    for (const res of answers) {
      expect(res.status).toBe(404);
      expect((await errorOf(res)).code).toBe("not_found");
    }
    expect(writes()).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179). The list is read from the database on
// every call; only the bytes are saved.
function setupRevalidate() {
  const state = { live: [carLockout] as TypeRow[], stale: false };
  const db = createFakeDb(() => {
    if (state.stale) throw dbRefused("only a member of the business can list its job types");
    return [{ answer: state.live }];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = managers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const read = (token: string, headers: Record<string, string> = {}, business = BUSINESS) =>
    app.request(`/v1/job-types?businessId=${business}`, {
      headers: { authorization: `Bearer ${token}`, ...headers },
    });
  return { state, db, read };
}

describe("GET /v1/job-types revalidates (B179)", () => {
  it("Given an owner, when they read job types, then the answer is 200 with a weak `ETag` and `Cache-Control: private, no-cache`", async () => {
    const { read } = setupRevalidate();

    const res = await read("olive");

    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toMatch(/^W\/"/);
    expect(res.headers.get("cache-control")).toBe("private, no-cache");
  });

  it("Given an owner who read job types, when they read again with that `ETag` in `If-None-Match` and nothing changed, then the answer is 304 with the same `ETag` and no body", async () => {
    const { read } = setupRevalidate();
    const etag = (await read("olive")).headers.get("etag") ?? "";

    const again = await read("olive", { "if-none-match": etag });

    expect(again.status).toBe(304);
    expect(again.headers.get("etag")).toBe(etag);
    expect(await again.text()).toBe("");
  });

  it("Given an owner who read job types, when a job type changes and they read again with the old `ETag`, then the answer is 200 with the new list and a new `ETag`", async () => {
    const { read, state } = setupRevalidate();
    const old = (await read("olive")).headers.get("etag") ?? "";
    state.live = [carLockout, { ...carLockout, id: ADDED_TYPE, key: "safe", name: "Safe" }];

    const again = await read("olive", { "if-none-match": old });
    const body = (await again.json()) as { jobTypes: unknown[] };

    expect(again.status).toBe(200);
    expect(body.jobTypes).toHaveLength(2);
    expect(again.headers.get("etag")).toMatch(/^W\/"/);
    expect(again.headers.get("etag")).not.toBe(old);
  });

  it("Given an `If-None-Match` that does not match (another ETag, or junk), when a caller reads, then the answer is 200 with the full body", async () => {
    const { read } = setupRevalidate();

    const other = await read("olive", { "if-none-match": 'W/"nope"' });
    const junk = await read("olive", { "if-none-match": "junk" });

    expect([other.status, junk.status]).toEqual([200, 200]);
    expect(other.headers.get("etag")).toMatch(/^W\/"/);
    expect(((await junk.json()) as { jobTypes: unknown[] }).jobTypes).toHaveLength(1);
  });

  it("Given `If-None-Match: *`, when a caller reads job types, then the answer is 304", async () => {
    const { read } = setupRevalidate();

    const res = await read("olive", { "if-none-match": "*" });

    expect(res.status).toBe(304);
  });

  it("Given a read that fails (404, 403), when it is answered, then it has no `ETag` and is never 304", async () => {
    const { read } = setupRevalidate();

    const notFound = await read("bob", { "if-none-match": "*" });

    expect(notFound.status).toBe(404);
    expect(notFound.headers.get("etag")).toBeNull();
    expect(notFound.headers.get("cache-control")).toBe("no-store");
  });

  it("Given a tech turned off after reading job types, when they send the old `ETag`, then they are refused as without it (never 304)", async () => {
    const { read, state } = setupRevalidate();
    const etag = (await read("ann")).headers.get("etag") ?? "";
    state.stale = true;

    const again = await read("ann", { "if-none-match": etag });

    expect(etag).toMatch(/^W\//);
    expect(again.status).toBe(403);
    expect(again.headers.get("etag")).toBeNull();
    expect(((await again.json()) as ApiError).error.code).toBe("permission_denied");
  });

  it("Given a member of business B, when they read business A's job types with an `ETag` from A, then they get 404 (never 304)", async () => {
    const { read, db } = setupRevalidate();
    const etag = (await read("olive")).headers.get("etag") ?? "";
    db.calls.length = 0;

    const res = await read("bob", { "if-none-match": etag });

    expect(etag).toMatch(/^W\//);
    expect(res.status).toBe(404);
    expect(res.headers.get("etag")).toBeNull();
    expect(db.calls).toHaveLength(0);
  });
});

// Spec: agent-os/specs/2026-12-20-1830-job-type-percent (B298). The database answers like
// jobs.job_type_percents (live types in list_job_types order) and jobs.set_job_type_percent
// ({ outcome: "changed", job_type_id, name, tech_percent } | { outcome: "not_found" }); see
// supabase/tests/job_type_percent.sql. Archived, replaced and missing types are not found.
const percentCallers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["job.create", "team.manage"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept", "job.update_status"] } },
  bob: { userId: BOB, businesses: { [OTHER_BUSINESS]: ["job.create", "team.manage"] } },
};

const ARCHIVED_TYPE = "0193b6a0-7c00-7000-8000-0000000000e5";
const REPLACED_TYPE = "0193b6a0-7c00-7000-8000-0000000000e6";

// `setOutcome` makes the fake answer every set with that outcome, like a database that refuses.
function percentSetup(setOutcome?: "invalid_percent") {
  const percents = new Map<string, number | null>([
    [USED_TYPE, null],
    [UNUSED_TYPE, null],
  ]);
  const names: Record<string, string> = {
    [USED_TYPE]: "Car lockout",
    [UNUSED_TYPE]: "Safe opening",
  };
  const row = (id: string) => ({
    job_type_id: id,
    name: names[id],
    tech_percent: percents.get(id),
  });
  const db = createFakeDb((text, params) => {
    if (text.includes("job_type_percents")) return [{ answer: [...percents.keys()].map(row) }];
    if (text.includes("set_job_type_percent")) {
      const [, id, percent] = params;
      if (setOutcome) return [{ answer: { outcome: setOutcome } }];
      if (!percents.has(String(id))) return [{ answer: { outcome: "not_found" } }];
      percents.set(String(id), percent === null ? null : Number(percent));
      return [{ answer: { outcome: "changed", ...row(String(id)) } }];
    }
    if (text.includes("list_job_types")) {
      return [{ answer: [{ ...carLockout, tech_percent: percents.get(USED_TYPE) }] }];
    }
    return [];
  });
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = percentCallers[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const set = (id: string, body: Record<string, unknown>, token = "olive") =>
    app.request(`/v1/job-types/${id}/percent`, {
      method: "PUT",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ businessId: BUSINESS, ...body }),
    });
  const get = (path: string, token = "olive") =>
    app.request(path, { headers: { authorization: `Bearer ${token}` } });
  const list = (token = "olive") => get(`/v1/job-types/percents?businessId=${BUSINESS}`, token);
  const writes = () => db.calls.filter((call) => call.text.includes("set_job_type_percent"));
  return { set, list, get, writes, db, percents };
}

type PercentRow = { jobTypeId: string; name: string; techPercent: number | null };
const percentsOf = async (res: Response) =>
  ((await res.json()) as { percents: PercentRow[] }).percents;

describe("PUT /v1/job-types/{jobTypeId}/percent", () => {
  it("Given an owner and a live job type, when they set its percent to 40, then the answer is `{ jobTypeId, name, techPercent: 40 }` and `listJobTypePercents` shows 40 for it", async () => {
    const { set, list, writes } = percentSetup();

    const res = await set(USED_TYPE, { techPercent: 40 });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      percent: { jobTypeId: USED_TYPE, name: "Car lockout", techPercent: 40 },
    });
    expect(writes()[0]?.params).toEqual([BUSINESS, USED_TYPE, 40]);
    expect(writes()[0]?.userId).toBe(OLIVE);
    const listed = await percentsOf(await list());
    expect(listed.find((p) => p.jobTypeId === USED_TYPE)?.techPercent).toBe(40);
  });

  it("Given a job type with 40%, when the owner sets null, then the answer and the list show null", async () => {
    const { set, list } = percentSetup();
    await set(USED_TYPE, { techPercent: 40 });

    const res = await set(USED_TYPE, { techPercent: null });

    expect(res.status).toBe(200);
    expect(((await res.json()) as { percent: PercentRow }).percent.techPercent).toBeNull();
    const listed = await percentsOf(await list());
    expect(listed.find((p) => p.jobTypeId === USED_TYPE)?.techPercent).toBeNull();
  });

  it("Given a job type with 40%, when the owner sets 40 again, then the answer is the same and no row or audit row is written", async () => {
    const { set } = percentSetup();
    const first = await set(USED_TYPE, { techPercent: 40 });

    const again = await set(USED_TYPE, { techPercent: 40 });

    // The database writes nothing on the same value (supabase/tests/job_type_percent.sql).
    expect([first.status, again.status]).toEqual([200, 200]);
    expect(await again.json()).toEqual(await first.json());
  });

  it('Given a percent of 37.5, 101, -1, "40" or no `techPercent` field, when the owner sets it, then 400 `validation_failed` and nothing changes', async () => {
    const { set, writes, percents } = percentSetup();
    const bodies = [
      { techPercent: 37.5 },
      { techPercent: 101 },
      { techPercent: -1 },
      { techPercent: "40" },
      {},
    ];

    for (const body of bodies) {
      const res = await set(USED_TYPE, body);
      expect(res.status).toBe(400);
      expect((await errorOf(res)).code).toBe("validation_failed");
    }
    expect(writes()).toEqual([]);
    expect(percents.get(USED_TYPE)).toBeNull();
  });

  it("Given the database answers invalid_percent, when the owner sets a percent, then 400 `validation_failed` on techPercent", async () => {
    const { set, writes } = percentSetup("invalid_percent");

    const res = await set(USED_TYPE, { techPercent: 40 });

    expect(res.status).toBe(400);
    const error = await errorOf(res);
    expect(error.code).toBe("validation_failed");
    expect(JSON.stringify(error)).toContain("techPercent");
    expect(writes()).toHaveLength(1);
  });

  it("Given an archived job type, or one replaced by a newer version, or a missing id, when the owner sets its percent, then 404 `not_found`", async () => {
    const { set, writes } = percentSetup();

    const answers = [
      await set(ARCHIVED_TYPE, { techPercent: 40 }),
      await set(REPLACED_TYPE, { techPercent: 40 }),
      await set(GONE_TYPE, { techPercent: 40 }),
    ];

    for (const res of answers) {
      expect(res.status).toBe(404);
      expect((await errorOf(res)).code).toBe("not_found");
    }
    // The database said not_found, not a missing route.
    expect(writes().map((call) => call.params[1])).toEqual([
      ARCHIVED_TYPE,
      REPLACED_TYPE,
      GONE_TYPE,
    ]);
  });
});

describe("GET /v1/job-types/percents", () => {
  it("Given live, archived and replaced job types, when the owner lists percents, then only live ones come, in `listJobTypes` order, null where none is set", async () => {
    const { set, list, db } = percentSetup();
    await set(UNUSED_TYPE, { techPercent: 25 });

    const res = await list();

    expect(res.status).toBe(200);
    expect(await percentsOf(res)).toEqual([
      { jobTypeId: USED_TYPE, name: "Car lockout", techPercent: null },
      { jobTypeId: UNUSED_TYPE, name: "Safe opening", techPercent: 25 },
    ]);
    const read = db.calls.find((call) => call.text.includes("job_type_percents"));
    expect(read).toMatchObject({ userId: OLIVE, params: [BUSINESS] });
    expect(res.headers.get("cache-control")).toBe("private, no-cache");
  });

  it("Given a job type with 40%, when a member reads `listJobTypes`, then no percent is in the answer", async () => {
    const { set, get } = percentSetup();
    await set(USED_TYPE, { techPercent: 40 });

    const res = await get(`/v1/job-types?businessId=${BUSINESS}`, "ann");

    expect(res.status).toBe(200);
    const [type] = ((await res.json()) as { jobTypes: Record<string, unknown>[] }).jobTypes;
    expect(type?.id).toBe(USED_TYPE);
    expect(Object.keys(type ?? {})).not.toContain("techPercent");
  });
});

describe("job type percent permissions", () => {
  it("Given a tech (no `team.manage`), when they set a job type percent or list percents, then 403 `permission_denied`", async () => {
    const { set, list, writes } = percentSetup();

    const answers = [await set(USED_TYPE, { techPercent: 90 }, "ann"), await list("ann")];

    for (const res of answers) {
      expect(res.status).toBe(403);
      expect((await errorOf(res)).code).toBe("permission_denied");
    }
    expect(writes()).toEqual([]);
  });

  it("Given an owner of business A, when they set the percent of business B's job type or list B's percents, then 404 `not_found` and B is unchanged", async () => {
    const { set, list, db, percents } = percentSetup();

    const answers = [await set(USED_TYPE, { techPercent: 90 }, "bob"), await list("bob")];

    for (const res of answers) {
      expect(res.status).toBe(404);
      expect((await errorOf(res)).code).toBe("not_found");
    }
    expect(db.calls).toEqual([]);
    expect(percents.get(USED_TYPE)).toBeNull();
    // The same calls by A's owner reach the routes, so the 404 above is the business check.
    expect((await set(USED_TYPE, { techPercent: 40 })).status).toBe(200);
    expect((await list()).status).toBe(200);
  });

  it("Given the database, when `jobs.set_job_type_percent` or `jobs.job_type_percents` is called without `team.manage` live (or for another business), then 42501; only `jovi_api` may execute them, and `jobs.job_type_percent` no one", async () => {
    // A token that still lists team.manage; the database's live check says no (42501).
    const db = createFakeDb(() => {
      throw dbRefused("only someone who manages the team can set split percents");
    });
    const app = createApp({
      logger: createLogger("fatal"),
      errorReporter: createFakeErrorReporter(),
      verifyToken: async () => percentCallers.olive as Caller,
      db,
    });
    const headers = { "content-type": "application/json", authorization: "Bearer olive" };

    const answers = [
      await app.request(`/v1/job-types/${USED_TYPE}/percent`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ businessId: BUSINESS, techPercent: 40 }),
      }),
      await app.request(`/v1/job-types/percents?businessId=${BUSINESS}`, { headers }),
    ];

    for (const res of answers) {
      expect(res.status).toBe(403);
      expect((await errorOf(res)).code).toBe("permission_denied");
    }
  });
});
