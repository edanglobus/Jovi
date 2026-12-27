// Spec: agent-os/specs/2026-12-27-1800-qa-round (B892): the tickets of a push on a real database.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../../platform/testing";
import { createPushDevices } from "./push-tokens.repo";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);
afterAll(async () => {
  await db?.stop();
});

it("Given a push that Expo took, when its tickets are kept, then their receipts can be read later", async () => {
  const userId = await db.signUp("+15125568931");
  const { bearer } = await db.tokenFor(userId);
  const businessId = randomUUID();
  await db.app({ db: db.openDb(1) }).request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({
      id: businessId,
      name: "Lone Star Locks",
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  const token = "ExponentPushToken[one]";
  const notificationId = randomUUID();
  await db.admin`insert into messaging.push_tokens (user_id, token) values (${userId}, ${token})`;
  await db.admin`
    insert into messaging.notifications (id, business_id, user_id, category)
    values (${notificationId}, ${businessId}, ${userId}, 'evening_summary')`;

  await createPushDevices(db.openDb(1)).keepTickets(notificationId, [{ ticketId: "t-1", token }]);

  const kept = await db.admin<{ id: string }[]>`
    select id from messaging.push_tickets where business_id = ${businessId}`;
  expect(kept.map(({ id }) => id)).toEqual(["t-1"]);
});
