import postgres from "postgres";
import { describe, expect, it } from "vitest";
import { callerClaims, createFakeDb, mapDbError, unavailableDb } from "./db";
import { AppError } from "./errors";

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

  describe("mapDbError", () => {
    const refused = () => new postgres.PostgresError({ code: "42501", message: "no job.create" });

    it("given a Postgres error with code 42501, when the mapper sees it, then it gives 403 permission_denied with the API's own message and keeps the Postgres error as the cause", () => {
      const cause = refused();
      const mapped = mapDbError(cause);
      expect(mapped).toBeInstanceOf(AppError);
      expect(mapped).toMatchObject({ status: 403, code: "permission_denied" });
      expect((mapped as AppError).message).not.toContain("job.create");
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
