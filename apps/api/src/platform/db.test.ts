import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import postgres from "postgres";
import { describe, expect, it } from "vitest";
import {
  callerClaims,
  callerSetup,
  createFakeDb,
  dbRefused,
  defaultLimits,
  insideTransaction,
  isConnectionLost,
  mapDbError,
  postgresOptions,
  type Query,
  systemSetup,
  unavailableDb,
} from "./db";
import { AppError, permissionDenied } from "./errors";

describe("db", () => {
  it("given a caller, when their claims are built, then they name the person as a signed-in user", () => {
    expect(JSON.parse(callerClaims("0193b6a0-7c00-7000-8000-0000000000a0"))).toEqual({
      sub: "0193b6a0-7c00-7000-8000-0000000000a0",
      role: "authenticated",
    });
  });

  it("given no database url, when a query runs, then it fails as unavailable (503)", async () => {
    const run = unavailableDb.asCaller("u1", async () => "never");
    await expect(run).rejects.toBeInstanceOf(AppError);
    await expect(run).rejects.toMatchObject({ status: 503, code: "database_unavailable" });
  });

  it("given a fake db, when a caller runs queries, then it keeps each one with the caller and answers the canned rows", async () => {
    const db = createFakeDb((text) => (text.includes("one") ? [{ n: 1 }] : []));
    const rows = await db.asCaller("u1", (query) => query("select one where $1", ["x"]));
    expect(rows).toEqual([{ n: 1 }]);
    expect(db.calls).toEqual([{ userId: "u1", text: "select one where $1", params: ["x"] }]);
  });

  it("given a caller's call, when it starts, then the first statement sets the statement and lock timeouts for that transaction only", () => {
    const { text, params } = callerSetup("u1", { statementMs: 1234, lockMs: 56 });
    expect(text).toMatch(/set_config\('statement_timeout', \$2, true\)/);
    expect(text).toMatch(/set_config\('lock_timeout', \$3, true\)/);
    expect(params).toEqual([callerClaims("u1"), "1234", "56"]);
  });

  it("given a timer's call, when it starts, then it sets empty claims and the same time limits as a caller", () => {
    const { text, params } = systemSetup({ statementMs: 1234, lockMs: 56 });
    expect(text).toBe(callerSetup("u1", defaultLimits).text);
    expect(params).toEqual(["", "1234", "56"]);
  });

  it("given the default limits, when they are read, then both are positive and a lock waits less than a statement runs", () => {
    expect(defaultLimits.lockMs).toBeGreaterThan(0);
    expect(defaultLimits.statementMs).toBeGreaterThan(defaultLimits.lockMs);
  });

  it.each([
    ["it was stopped", "57P01", true],
    ["it crashed", "57P02", true],
    ["it is starting up", "57P03", true],
    ["a value is taken", "23505", false],
    ["a statement ran too long", "57014", false],
  ])(
    "given the server says %s (%s), when it is asked if the connection was lost, then it says %s",
    (_what, code, lost) => {
      expect(isConnectionLost(new postgres.PostgresError({ code, message: "x" }))).toBe(lost);
    },
  );

  describe("mapDbError", () => {
    const slow = (code: string) => new postgres.PostgresError({ code, message: "x" });

    it("given Postgres cancels a statement for time (57014), when the mapper sees it, then it gives 503 database_busy and keeps the Postgres error as the cause", () => {
      const cause = slow("57014");
      const mapped = mapDbError(cause);
      expect(mapped).toBeInstanceOf(AppError);
      expect(mapped).toMatchObject({ status: 503, code: "database_busy" });
      expect((mapped as AppError).cause).toBe(cause);
    });

    it("given Postgres gives up waiting for a lock (55P03), when the mapper sees it, then it gives 503 database_busy", () => {
      expect(mapDbError(slow("55P03"))).toMatchObject({ status: 503, code: "database_busy" });
    });

    it("given the fake database, when a query fails with 57014, then the caller gets the mapped 503, like the real database", async () => {
      const db = createFakeDb(() => {
        throw slow("57014");
      });
      const run = db.asCaller("u1", (query) => query("select 1"));
      await expect(run).rejects.toMatchObject({ status: 503, code: "database_busy" });
    });

    const refused = () => dbRefused("no job.create");

    it("given a Postgres error with code 42501, when the mapper sees it, then it gives 403 permission_denied with the API's own message and keeps the Postgres error as the cause", () => {
      const cause = refused();
      const mapped = mapDbError(cause);
      expect(mapped).toBeInstanceOf(AppError);
      expect(mapped).toMatchObject({ status: 403, code: "permission_denied" });
      expect((mapped as AppError).message).toBe(permissionDenied().message);
      expect((mapped as AppError).cause).toBe(cause);
    });

    it("given a Postgres error with another code, when the mapper sees it, then it gives the same error back", () => {
      const clash = new postgres.PostgresError({ code: "23505", message: "duplicate key" });
      expect(mapDbError(clash)).toBe(clash);
    });

    it("given a plain error that has code 42501 but is not a Postgres error, when the mapper sees it, then it gives the same error back", () => {
      const plain = Object.assign(new Error("not from postgres"), { code: "42501" });
      expect(mapDbError(plain)).toBe(plain);
    });

    it("given an AppError, when the mapper sees it, then it gives the same error back", () => {
      const own = new AppError({ kind: "conflict", code: "open_job_exists", message: "Open job" });
      expect(mapDbError(own)).toBe(own);
    });

    it("given the fake database, when a query fails with 42501, then the caller gets the mapped 403, like the real database", async () => {
      const db = createFakeDb(() => {
        throw refused();
      });
      const run = db.asCaller("u1", (query) => query("select customers.find_by_phone($1)", ["x"]));
      await expect(run).rejects.toMatchObject({ status: 403, code: "permission_denied" });
    });
  });
});

// B175. Spec: agent-os/specs/2026-12-15-1630-db-connections
describe("db connections (B175)", () => {
  it("Given a pool size of 8, when the database options are built, then max is 8 and prepared statements are off", () => {
    const options = postgresOptions(8);

    expect(options).toMatchObject({ max: 8, prepare: false });
  });

  it("Given work running inside db.asCaller, when it asks insideTransaction(), then the answer is true; outside, false (fake db)", async () => {
    const db = createFakeDb(() => []);

    const inside = await db.asCaller("u1", async () => insideTransaction());
    const outside = insideTransaction();

    expect(inside).toBe(true);
    expect(outside).toBe(false);
  });

  it("Given work running inside db.asSystem, when it asks insideTransaction(), then the answer is true (fake db)", async () => {
    const db = createFakeDb(() => []);

    const inside = await db.asSystem(async () => insideTransaction());

    expect(inside).toBe(true);
    expect(insideTransaction()).toBe(false);
  });
});

// B269: the platform audit port and its in-memory fake had no production caller; every action that
// changes no row writes through its own database door. Kept here because check-structure needs a
// source file of the same name next to a test. Spec:
// agent-os/specs/2026-12-19-0828-drop-old-export-audit-door

const apiSource = join(import.meta.dirname, "..");
const self = relative(apiSource, import.meta.filename);

/** Every .ts file under apps/api/src, as paths relative to it. */
function sourceFiles(): string[] {
  return readdirSync(apiSource, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".ts") && path !== self)
    .sort();
}

// Defines the port or the fake, or imports the old platform module.
const oldPort = [
  /\b(interface|type)\s+AuditLog\b/,
  /\bcreateInMemoryAuditLog\b/,
  /from\s+["'][^"']*platform\/audit["']/,
  /from\s+["']\.\/audit["']/,
];

describe("platform audit port (B269)", () => {
  it("Given the API source, when it is searched, then no file defines or imports a platform AuditLog port or createInMemoryAuditLog", () => {
    const files = sourceFiles();

    const found = files.filter((path) => {
      const text = readFileSync(join(apiSource, path), "utf8");
      return oldPort.some((pattern) => pattern.test(text));
    });

    expect(files.length).toBeGreaterThan(0);
    expect(found).toEqual([]);
  });
});

// B892: the driver writes a string bound to `$n::jsonb` as JSON once more, so Postgres gets one JSON
// string and refuses it. Fakes can't see that.
describe("JSON params", () => {
  it("Given the SQL of the API, when it binds JSON text, then it is cast as $n::text::jsonb", () => {
    const wrong = sourceFiles().filter((path) =>
      /\$\d+::jsonb?\b/.test(readFileSync(join(apiSource, path), "utf8")),
    );

    expect(wrong).toEqual([]);
  });
});

// B661: the wall around a copy raises JV409 with the code of the answer as its detail.
describe("mapDbError and the wall around a copy", () => {
  const walled = (detail: string) =>
    new postgres.PostgresError({ code: "JV409", message: "x", detail } as never);

  it("Given a copy, when a door writes it and Postgres raises JV409 with `passed_job`, then the mapper gives 409 passed_job", () => {
    const cause = walled("passed_job");

    const mapped = mapDbError(cause);

    expect(mapped).toMatchObject({ status: 409, code: "passed_job", cause });
  });

  it("Given JV409 with a detail the mapper does not know, when the mapper sees it, then it gives the same error back", () => {
    const unknown = walled("secret_table_name");

    expect(mapDbError(unknown)).toBe(unknown);
  });
});

// B844. Spec: agent-os/specs/2026-12-27-0230-lost-database
describe("a lost connection (B844)", () => {
  const driverError = (code: string) =>
    Object.assign(new Error(`write ${code} db.internal:5432`), { code });
  const serverError = (code: string) => new postgres.PostgresError({ code, message: "x" });

  it.each([
    ...[
      "ECONNREFUSED",
      "ECONNRESET",
      "ETIMEDOUT",
      "EPIPE",
      "EHOSTUNREACH",
      "ENETUNREACH",
      "EAI_AGAIN",
      "CONNECTION_CLOSED",
      "CONNECTION_ENDED",
      "CONNECTION_DESTROYED",
      "CONNECT_TIMEOUT",
    ].map((code) => [code, driverError(code)] as const),
    ...["57P01", "57P02", "57P03", "53300"].map((code) => [code, serverError(code)] as const),
  ])(
    "Given the lost code %s, when the mapper sees it, then it gives 503 `internal_error` with the raw error as the cause",
    (_code, raw) => {
      const mapped = mapDbError(raw);

      expect(mapped).toBeInstanceOf(AppError);
      expect(mapped).toMatchObject({ status: 503, code: "internal_error" });
      expect((mapped as AppError).cause).toBe(raw);
    },
  );

  // Guard. 23505, 57014 and 55P03 are in "mapDbError" above.
  it.each([
    ["ENOTFOUND", driverError("ENOTFOUND")],
    ["no code", new Error("a bug of ours")],
  ])(
    "Given an error with %s, when the mapper sees it, then the same error comes back",
    (_code, raw) => {
      expect(mapDbError(raw)).toBe(raw);
    },
  );

  it.each(["asCaller", "asSystem"] as const)(
    "Given the fake database loses the connection, in `%s`, then the caller gets the mapped 503, like the real one",
    async (door) => {
      const raw = driverError("CONNECTION_CLOSED");
      const db = createFakeDb(() => {
        throw raw;
      });
      const work = (query: Query) => query("select 1");

      const run = door === "asCaller" ? db.asCaller("u1", work) : db.asSystem(work);

      await expect(run).rejects.toMatchObject({ status: 503, code: "internal_error", cause: raw });
    },
  );

  it("Given the pool's options, then a connection waits at most 10 seconds", () => {
    const options = postgresOptions(8);

    expect(options).toMatchObject({ connect_timeout: 10 });
  });
});
