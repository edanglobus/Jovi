// B125 acceptance "Unsubscribe pages", "Database" and "Permissions" on a real Postgres as a
// login copy of jovi_api. Spec: agent-os/specs/2026-12-15-1950-email-unsubscribe
import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakePushSender } from "../../../../integrations/push";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import {
  createTestEmailCap,
  createTestUses,
  startTestDb,
  type TestDb,
} from "../../../../platform/testing";
import { createMessagingModule, makeUnsubscribeToken } from "../../index";

const SECRET = "test-email-link-secret-0123456789abcdef";
const emailLinks = { secret: SECRET, publicApiUrl: "https://api.example.com" };

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512555${String(8125 + phoneCount++).padStart(4, "0")}`;

/** An owner with a new business that has a postal address (B113). */
async function owner(name: string) {
  const userId = await db.signUp(nextPhone());
  const app = db.app({ emailLinks });
  const businessId = randomUUID();
  const { bearer } = await db.tokenFor(userId);
  const created = await app.request("/v1/businesses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
    body: JSON.stringify({
      id: businessId,
      name,
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  });
  expect(created.status).toBe(201);
  await db.admin`
    update identity.businesses
       set address_street = '412 7th St', address_city = 'Austin', address_region = 'TX',
           address_postal_code = '78701', address_country = 'US'
     where id = ${businessId}`;
  return { userId, businessId, app };
}

const unsubscribe = (app: ReturnType<TestDb["app"]>, businessId: string, email: string) =>
  app.request(`/email/unsubscribe/${makeUnsubscribeToken(SECRET, businessId, email)}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "List-Unsubscribe=One-Click",
  });

const rowsOf = (businessId: string) =>
  db.admin<{ email_hash: Buffer }[]>`
    select email_hash from messaging.email_suppressions where business_id = ${businessId}`;

const messagingOn = () =>
  createMessagingModule({
    emailCap: createTestEmailCap(),
    uses: createTestUses(),
    db: db.openDb(),
    push: createFakePushSender(),
    pushReceipts: { read: async () => new Map() },
    email: { send: async () => ({}) },
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    emailLinks,
  });

const reviewRequest = (businessId: string, to: string) => ({
  businessId,
  to,
  kind: "review_request" as const,
  subject: "How did we do?",
  text: "Tell us how the job went.",
  idempotencyKey: "review-request-test",
});

describe("unsubscribe against the real database", () => {
  it("Given an address already on the list, when POST is sent again, then it answers the same page and the list has one row", async () => {
    const olive = await owner("Key Pro");
    const first = await unsubscribe(olive.app, olive.businessId, "dana@example.com");
    const firstHtml = await first.text();

    const again = await unsubscribe(olive.app, olive.businessId, " Dana@Example.COM ");

    expect(first.status).toBe(200);
    expect(again.status).toBe(200);
    expect(await again.text()).toBe(firstHtml);
    expect(await rowsOf(olive.businessId)).toHaveLength(1);
  });

  it("Given an unsubscribe, when the row is saved, then it holds the email hash and no address", async () => {
    const olive = await owner("Key Pro");

    await unsubscribe(olive.app, olive.businessId, "dana@example.com");

    const [row] = await db.admin<Record<string, unknown>[]>`
      select * from messaging.email_suppressions where business_id = ${olive.businessId}`;
    expect(row?.email_hash).toEqual(createHash("sha256").update("dana@example.com").digest());
    expect(JSON.stringify(row)).not.toContain("dana@example.com");
    expect(Object.keys(row ?? {}).sort()).toEqual([
      "business_id",
      "created_at",
      "email_hash",
      "id",
    ]);
  });

  it("Given business A's token, when it is used, then only A's list gets the address and business B's review_request to the same address is still ready", async () => {
    const olive = await owner("Key Pro");
    const bob = await owner("Bob Locks");
    const messaging = messagingOn();

    const response = await unsubscribe(olive.app, olive.businessId, "dana@example.com");

    expect(response.status).toBe(200);
    expect(await rowsOf(olive.businessId)).toHaveLength(1);
    expect(await rowsOf(bob.businessId)).toHaveLength(0);
    expect(
      await messaging.prepareCustomerEmail(
        olive.userId,
        reviewRequest(olive.businessId, "dana@example.com"),
      ),
    ).toEqual({ outcome: "skipped", reason: "suppressed" });
    expect(
      await messaging.prepareCustomerEmail(
        bob.userId,
        reviewRequest(bob.businessId, "dana@example.com"),
      ),
    ).toMatchObject({ outcome: "ready", message: { senderName: "Bob Locks" } });
  });
});
