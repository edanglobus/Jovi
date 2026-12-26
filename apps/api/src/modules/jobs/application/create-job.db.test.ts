// Spec: agent-os/specs/2026-12-15-2210-offer-place-hardening ("Real database", B209). Runs with
// `pnpm test:db`: create, replay and edit with a place through the real routes and SQL, the offer's
// area and distance, and the distance cap shared by two API apps on one database. The fake maps
// provider answers the places. The SQL rules are in supabase/tests/offer_place_hardening.sql.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDb, type TestDb } from "../../../platform/testing";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512559${String(2090 + phoneCount++).padStart(4, "0")}`;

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

// The fake maps provider's places (integrations/maps/fake.ts).
const BROOKLYN = { placeId: "fake-412-7th-ave", address: "412 7th Ave, Brooklyn, NY 11215" };
const AUSTIN = { placeId: "fake-9-oak-ave", address: "9 Oak Ave, Austin, TX 78701" };
const NEW_YORK = { placeId: "fake-120-7th-ave", address: "120 7th Ave, New York, NY 10011" };
const BROOKLYN_POINT = { lat: 40.6635, lng: -73.9826 };

/** An owner and a tech (Ann, joined by invite) in a new business, each with a fresh token. */
async function ownerAndAnn() {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  const created = await send(
    db.app(),
    (await db.tokenFor(ownerId)).bearer,
    "POST",
    "/v1/businesses",
    {
      id: businessId,
      name: "Key Pro",
      timeZone: "America/New_York",
      tradePack: "locksmith",
    },
  );
  expect(created.status).toBe(201);
  const owner = (await db.tokenFor(ownerId)).bearer;

  const annPhone = nextPhone();
  const annId = await db.signUp(annPhone);
  const invite = await send(db.app(), owner, "POST", "/v1/invites", {
    businessId,
    phone: annPhone,
    name: "Ann",
  });
  expect(invite.status).toBe(201);
  const { token } = (await invite.json()) as { token: string };
  const joined = await send(
    db.app(),
    (await db.tokenFor(annId)).bearer,
    "POST",
    "/v1/invites/join",
    {
      token,
    },
  );
  expect(joined.status).toBe(200);
  // An offer's distance is measured only while location is on for her (B802).
  const turnedOn = await send(db.app(), owner, "POST", "/v1/members/location", {
    businessId,
    userId: annId,
    locationOn: true,
  });
  expect(turnedOn.status).toBe(200);
  const ann = (await db.tokenFor(annId)).bearer;

  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${businessId} and fields = '[]'::jsonb limit 1`;
  return { businessId, owner, ann, annId, jobTypeId: type?.id };
}

type People = Awaited<ReturnType<typeof ownerAndAnn>>;

const createBody = (people: People, id: string, place: { placeId: string; address: string }) => ({
  id,
  businessId: people.businessId,
  phone: "+15125552090",
  customerName: "Carla",
  address: place.address,
  placeId: place.placeId,
  jobTypeId: people.jobTypeId,
  customFields: {},
  allowOpenJob: true,
});

/** A job created with a place and sent to Ann. */
async function offeredJob(people: People, place = BROOKLYN) {
  const jobId = randomUUID();
  const created = await send(
    db.app(),
    people.owner,
    "POST",
    "/v1/jobs",
    createBody(people, jobId, place),
  );
  expect(created.status, await created.clone().text()).toBe(201);
  const offered = await send(db.app(), people.owner, "POST", `/v1/jobs/${jobId}/offers`, {
    businessId: people.businessId,
    techIds: [people.annId],
  });
  expect(offered.status, await offered.clone().text()).toBe(201);
  return jobId;
}

async function areaOf(people: People, jobId: string, app = db.app()) {
  const response = await send(
    app,
    people.ann,
    "GET",
    `/v1/jobs/${jobId}/offer?businessId=${people.businessId}`,
  );
  expect(response.status, await response.clone().text()).toBe(200);
  return ((await response.json()) as { offer: { area: string | null } }).offer.area;
}

const measure = (app: App, people: People, jobId: string, from = BROOKLYN_POINT) =>
  send(app, people.ann, "POST", `/v1/jobs/${jobId}/offer/distance`, {
    businessId: people.businessId,
    from,
  });

describe("job place and offer area on a real database (B209)", () => {
  it("Given an owner on a real database, when they create a job with a `place` and send it to a tech, then the tech's offer `area` is the place's city", async () => {
    const people = await ownerAndAnn();

    const jobId = await offeredJob(people);

    expect(await areaOf(people, jobId)).toBe("Brooklyn");
  }, 60_000);

  it("Given that offer, when the tech measures from the job's own point, then `miles` is 0", async () => {
    const people = await ownerAndAnn();
    const jobId = await offeredJob(people);

    const response = await measure(db.app(), people, jobId);

    expect(response.status, await response.clone().text()).toBe(200);
    expect(await response.json()).toEqual({ miles: 0 });
  }, 60_000);

  it("Given a create sent again with the same idempotency key and another `place`, when the tech gets the offer, then `area` is still the first city", async () => {
    const people = await ownerAndAnn();
    const jobId = await offeredJob(people);

    const replay = await send(
      db.app(),
      people.owner,
      "POST",
      "/v1/jobs",
      createBody(people, jobId, AUSTIN),
    );

    expect(replay.status, await replay.clone().text()).toBe(201);
    expect(await areaOf(people, jobId)).toBe("Brooklyn");
  }, 60_000);

  it("Given a job with a place, when the owner edits the address with a new `place`, then the tech's offer `area` is the new city", async () => {
    const people = await ownerAndAnn();
    const jobId = await offeredJob(people);

    const edited = await send(db.app(), people.owner, "PATCH", `/v1/jobs/${jobId}`, {
      businessId: people.businessId,
      address: NEW_YORK.address,
      placeId: NEW_YORK.placeId,
    });

    expect(edited.status, await edited.clone().text()).toBe(200);
    expect(await areaOf(people, jobId)).toBe("New York");
  }, 60_000);

  it("Given two API apps on one database, when a tech measures one offer 10 times across both and then once more on either, then the answer is 429 `rate_limited`", async () => {
    const people = await ownerAndAnn();
    const jobId = await offeredJob(people);
    // Two instances: own pools and own in-memory hourly limiters, so only the database counts both.
    const first = db.app({ db: db.openDb(2) });
    const second = db.app({ db: db.openDb(2) });
    for (let i = 0; i < 5; i += 1) expect((await measure(first, people, jobId)).status).toBe(200);
    for (let i = 0; i < 5; i += 1) expect((await measure(second, people, jobId)).status).toBe(200);

    const response = await measure(first, people, jobId);

    expect(response.status, await response.clone().text()).toBe(429);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "rate_limited",
    );
  }, 60_000);
});
