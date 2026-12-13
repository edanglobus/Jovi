import { describe, expect, it } from "vitest";
import { callerClaims, createFakeDb, unavailableDb } from "./db";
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
});
