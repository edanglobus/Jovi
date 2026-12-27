// Spec: agent-os/specs/2026-12-27-1800-qa-round (B892): saved filters on a real database.
import { randomUUID } from "node:crypto";
import type { SavedFilter } from "@jovi/shared";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);
afterAll(async () => {
  await db?.stop();
});

it("Given an owner, when they save filters, then the list has them as they were picked", async () => {
  const app = db.app({ db: db.openDb(2) });
  const ownerId = await db.signUp("+15125568921");
  const send = async (method: string, path: string, body?: object) =>
    app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${(await db.tokenFor(ownerId)).bearer}`,
      },
      ...(body && { body: JSON.stringify(body) }),
    });
  const businessId = randomUUID();
  await send("POST", "/v1/businesses", {
    id: businessId,
    name: "Lone Star Locks",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  const filters = { date: "this_week", paymentMethods: ["card"] };

  const saved = await send("POST", "/v1/saved-filters", { businessId, name: "Card", filters });
  const listed = await send("GET", `/v1/saved-filters?businessId=${businessId}`);

  expect(saved.status).toBe(200);
  const { savedFilters } = (await listed.json()) as { savedFilters: SavedFilter[] };
  expect(savedFilters.map(({ name, filters }) => ({ name, filters }))).toEqual([
    { name: "Card", filters },
  ]);
});
