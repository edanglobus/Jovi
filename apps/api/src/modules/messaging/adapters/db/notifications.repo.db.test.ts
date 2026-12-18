// Spec: agent-os/specs/2026-12-18-2232-offer-push-area (B208). Runs with `pnpm test:db`: an offer
// sent through the real routes, delivered by the outbox, and pushed with the words the database
// answers (messaging.notify_offers). The SQL rules are in supabase/tests/offer_push_words.sql.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakePushSender } from "../../../../integrations/push";
import { startTestDb, type TestDb } from "../../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512559${String(2080 + phoneCount++).padStart(4, "0")}`;

type App = ReturnType<TestDb["app"]>;

const send = (app: App, bearer: string, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${bearer}`,
      ...(method === "POST" && path === "/v1/jobs"
        ? { "idempotency-key": (body as { id: string }).id }
        : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

// The fake maps provider's place (integrations/maps/fake.ts).
const BROOKLYN = { placeId: "fake-412-7th-ave", address: "412 7th Ave, Brooklyn, NY 11215" };

/** An owner and a tech (Ann, joined by invite) in a new business, each with a fresh token. */
async function ownerAndAnn(app: App) {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  const created = await send(app, (await db.tokenFor(ownerId)).bearer, "POST", "/v1/businesses", {
    id: businessId,
    name: "Key Pro",
    timeZone: "America/New_York",
    tradePack: "locksmith",
  });
  expect(created.status).toBe(201);
  const owner = (await db.tokenFor(ownerId)).bearer;

  const annPhone = nextPhone();
  const annId = await db.signUp(annPhone);
  const invite = await send(app, owner, "POST", "/v1/invites", {
    businessId,
    phone: annPhone,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await send(app, (await db.tokenFor(annId)).bearer, "POST", "/v1/invites/join", {
    token,
  });
  expect(joined.status).toBe(200);

  const [type] = await db.admin<{ id: string; name: string }[]>`
    select id, name from jobs.job_types where business_id = ${businessId} and fields = '[]'::jsonb
     order by sort limit 1`;
  return { businessId, owner, annId, jobTypeId: type?.id, jobTypeName: type?.name };
}

describe("offer push words on a real database (B208)", () => {
  it("given an urgent job with a Brooklyn place offered to a tech, when the outbox delivers OffersSent, then the push carries the title and the body with the type, city and urgency, and no street", async () => {
    const push = createFakePushSender();
    const app = db.app({ push });
    const people = await ownerAndAnn(app);
    const jobId = randomUUID();
    const created = await send(app, people.owner, "POST", "/v1/jobs", {
      id: jobId,
      businessId: people.businessId,
      phone: "+15125552080",
      customerName: "Carla",
      address: BROOKLYN.address,
      placeId: BROOKLYN.placeId,
      jobTypeId: people.jobTypeId,
      urgent: true,
      customFields: {},
      allowOpenJob: true,
    });
    expect(created.status, await created.clone().text()).toBe(201);
    const offered = await send(app, people.owner, "POST", `/v1/jobs/${jobId}/offers`, {
      businessId: people.businessId,
      techIds: [people.annId],
    });
    expect(offered.status, await offered.clone().text()).toBe(201);

    await app.outbox.deliverDue();

    const offers = push.sent.filter((m) => m.jobId === jobId && m.category === "job_offer");
    expect(offers.map((m) => m.userId)).toEqual([people.annId]);
    expect(offers[0]?.text).toEqual({
      title: "New job offer",
      body: `${people.jobTypeName} · Brooklyn · Urgent`,
    });
    expect(JSON.stringify(offers)).not.toContain("7th Ave");
  }, 60_000);
});
