// The daily email cap (B467) on invites and on codes, through the routes on a real database. An
// invite over the cap is refused at once (its token is never stored, so it can't wait); a code is
// never blocked. The count itself is in platform/email-cap.
// Spec: agent-os/specs/2026-12-23-1045-daily-email-cap
import { randomUUID } from "node:crypto";
import type { ApiError } from "@jovi/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeEmailSender } from "../../../../integrations/email";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createPostgresRateLimits } from "../../../../platform/rate-limit";
import { startTestDb, type TestDb } from "../../../../platform/testing";
import { createPasswordHasher } from "../../index";

const PASSWORD = "blue-van-keys-42";
/** From this noon to the next UTC midnight. */
const HALF_DAY_SECONDS = 12 * 60 * 60;

let db: TestDb;
let pool: ReturnType<TestDb["openDb"]>;

beforeAll(async () => {
  db = await startTestDb();
  pool = db.openDb(4);
}, 120_000);

beforeEach(async () => {
  await db.admin`delete from platform.rate_limit_counters`;
  await db.admin`delete from identity.email_codes`;
  vi.useFakeTimers({ toFake: ["Date"] });
  const noon = new Date();
  noon.setUTCHours(12, 0, 0, 0);
  vi.setSystemTime(noon);
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512564${String(4600 + phoneCount++).padStart(4, "0")}`;
const newAddress = () => `${randomUUID()}@example.com`;

function makeWorld() {
  const email = createFakeEmailSender();
  const errors = createFakeErrorReporter();
  const app = db.app({
    db: pool,
    email,
    errorReporter: errors,
    rateLimits: createPostgresRateLimits({ db: pool, hmacSecret: "invite-cap-secret" }),
  });
  const post = (path: string, body?: unknown, bearer?: string) =>
    app.request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const alerts = () =>
    errors.captured.map(({ error, context }) => ({
      message: (error as Error).message,
      businessId: context.businessId,
    }));
  return { post, alerts, sent: email.sent };
}
type World = ReturnType<typeof makeWorld>;

async function expectStatus(response: Response, status: number) {
  expect(response.status, await response.clone().text()).toBe(status);
  return response;
}

async function shop(world: World) {
  const ownerId = await db.signUp(nextPhone());
  const businessId = randomUUID();
  const first = (await db.tokenFor(ownerId)).bearer;
  const body = { id: businessId, name: "Key Pro", timeZone: "America/New_York" };
  await expectStatus(
    await world.post("/v1/businesses", { ...body, tradePack: "locksmith" }, first),
    201,
  );
  const { bearer: owner } = await db.tokenFor(ownerId);
  const invite = (contact: object, bearer = owner) =>
    world.post("/v1/invites", { businessId, name: "Ann", ...contact }, bearer);
  const inviteByEmail = (email = newAddress(), bearer = owner) =>
    invite({ channel: "email", email }, bearer);
  const resend = (inviteId: string, contact: object = {}) =>
    world.post(`/v1/invites/${inviteId}/resend`, { businessId, ...contact }, owner);
  const invites = async () => {
    const [row] = await db.admin`
      select count(*)::int as n from identity.invites where business_id = ${businessId}`;
    return row?.n as number;
  };
  return { businessId, ownerId, owner, invite, inviteByEmail, resend, invites };
}
type Shop = Awaited<ReturnType<typeof shop>>;

/** Sets live counters to a number of hits. A counter is there once one real email was counted. */
const setHits = (names: string[], count: number) => db.admin`
  update platform.rate_limit_counters set hits = ${count}
   where name = any (${names}) and ends_at > now()`;

const hits = async (name: string) =>
  (
    await db.admin<{ hits: number }[]>`
      select hits from platform.rate_limit_counters where name = ${name} and ends_at > now()`
  ).map((row) => row.hits);

/** The business's day so far, by one real invite. Answers that invite. */
async function firstInvite(s: Shop) {
  const made = await expectStatus(await s.inviteByEmail(), 201);
  return (await made.json()) as { token: string; invite: { id: string } };
}

async function expectRefusedToMidnight(response: Response) {
  await expectStatus(response, 429);
  expect(((await response.clone().json()) as ApiError).error.code).toBe("rate_limited");
  const wait = Number(response.headers.get("retry-after"));
  // Until midnight, or the minute after it when waiting emails go out.
  expect(wait).toBeGreaterThanOrEqual(HALF_DAY_SECONDS);
  expect(wait).toBeLessThanOrEqual(HALF_DAY_SECONDS + 60);
}

describe("an email invite over the daily cap", () => {
  it.each([
    ["total", "email_total", 30],
    ["business", "email_per_owner", 20],
  ])(
    "Given a full %s for invites, when an email invite is made, then it answers 429 with `Retry-After` until UTC midnight, and no invite is saved",
    async (_, counter, cap) => {
      const world = makeWorld();
      const s = await shop(world);
      await firstInvite(s);
      await setHits([counter], cap);

      const refused = await s.inviteByEmail();

      await expectRefusedToMidnight(refused);
      expect(await s.invites()).toBe(1);
      expect(world.sent).toHaveLength(1);
    },
  );

  it("Given a full day, when a waiting invite is resent by email, then it answers 429 and the old link still works", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invite, token } = await firstInvite(s);
    await setHits(["email_total"], 30);

    const refused = await s.resend(invite.id, { channel: "email", email: newAddress() });

    await expectRefusedToMidnight(refused);
    await expectStatus(await world.post("/auth/invites/preview", { token }), 200);
    expect(world.sent).toHaveLength(1);
  });

  it("Given a full day, when an invite is made by text or WhatsApp, or resent with no channel, then it works", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { invite } = await firstInvite(s);
    await setHits(["email_total"], 40);
    await expectStatus(await s.inviteByEmail(), 429);

    const answers = [
      await s.invite({ channel: "text", phone: nextPhone() }),
      await s.invite({ channel: "whatsapp", phone: nextPhone() }),
      await s.resend(invite.id),
    ];

    expect(answers.map((answer) => answer.status)).toEqual([201, 201, 201]);
    expect(world.sent).toHaveLength(1);
  });

  it("Given an email invite that is refused as `already_member`, when the counters are read, then it counted nothing", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const mine = newAddress();
    await db.admin`insert into identity.user_logins (user_id, email) values (${s.ownerId}, ${mine})`;
    await firstInvite(s);

    const refused = await s.inviteByEmail(mine);

    await expectStatus(refused, 409);
    expect(((await refused.json()) as ApiError).error.code).toBe("already_member");
    expect(await hits("email_total")).toEqual([1]);
    expect(await hits("email_per_owner")).toEqual([1]);
  });

  it("Given an invite that filled or met the cap, when it is answered, then the alerts are the same", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await firstInvite(s);

    await setHits(["email_total", "email_near"], 23);
    await expectStatus(await s.inviteByEmail(), 201);
    await expectStatus(await s.inviteByEmail(), 201);
    const near = world.alerts();
    await setHits(["email_total"], 30);
    await expectStatus(await s.inviteByEmail(), 429);
    await expectStatus(await s.inviteByEmail(), 429);
    const full = world.alerts().slice(near.length);
    await setHits(["email_total"], 5);
    await setHits(["email_per_owner"], 20);
    await expectStatus(await s.inviteByEmail(), 429);
    await expectStatus(await s.inviteByEmail(), 429);
    const business = world.alerts().slice(near.length + full.length);

    expect(near.map((alert) => alert.message)).toEqual(["email_daily_cap_near"]);
    expect(full.map((alert) => alert.message)).toEqual(["email_daily_cap_reached"]);
    expect(business).toEqual([{ message: "email_business_cap_reached", businessId: s.businessId }]);
  });

  it("Given a tech, or an owner of another business, when they ask for an email invite on a full day, then they are refused as today and count nothing", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const other = await shop(world);
    const phone = nextPhone();
    const techId = await db.signUp(phone);
    const invited = await expectStatus(await s.invite({ phone }), 201);
    const { token } = (await invited.json()) as { token: string };
    const joining = (await db.tokenFor(techId)).bearer;
    await expectStatus(await world.post("/v1/invites/join", { token }, joining), 200);
    const { bearer: tech } = await db.tokenFor(techId);
    await firstInvite(s);
    await setHits(["email_total"], 30);

    const byTech = await s.inviteByEmail(newAddress(), tech);
    const byOther = await s.inviteByEmail(newAddress(), other.owner);
    const byOwner = await s.inviteByEmail();

    expect([byTech.status, byOther.status, byOwner.status]).toEqual([403, 404, 429]);
    expect(await hits("email_total")).toEqual([30]);
    expect(await hits("email_per_owner")).toEqual([1]);
  });
});

// B526. Spec: agent-os/specs/2026-12-24-0430-email-cap-fair
describe("an email invite for an owner at their cap", () => {
  /** A second business of the same owner, with its own invite calls. */
  async function secondBusiness(world: World, ownerId: string) {
    const businessId = randomUUID();
    const body = { id: businessId, name: "Lock Pros", timeZone: "America/New_York" };
    const { bearer: first } = await db.tokenFor(ownerId);
    await expectStatus(
      await world.post("/v1/businesses", { ...body, tradePack: "locksmith" }, first),
      201,
    );
    const { bearer } = await db.tokenFor(ownerId);
    const inviteByEmail = () =>
      world.post(
        "/v1/invites",
        { businessId, name: "Ann", channel: "email", email: newAddress() },
        bearer,
      );
    const invites = async () => {
      const [row] = await db.admin`
        select count(*)::int as n from identity.invites where business_id = ${businessId}`;
      return row?.n as number;
    };
    return { bearer, inviteByEmail, invites };
  }

  it("Given an owner of two businesses at 20 today, when they make an email invite in either, then it answers 429 with `Retry-After` until UTC midnight, and no invite is saved", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const two = await secondBusiness(world, s.ownerId);
    await expectStatus(await s.inviteByEmail(newAddress(), two.bearer), 201);
    await expectStatus(await two.inviteByEmail(), 201);
    // Both invites are on one count.
    expect(await hits("email_per_owner")).toEqual([2]);
    await setHits(["email_per_owner"], 20);

    const refused = [await s.inviteByEmail(newAddress(), two.bearer), await two.inviteByEmail()];

    for (const response of refused) await expectRefusedToMidnight(response);
    expect([await s.invites(), await two.invites()]).toEqual([1, 1]);
    expect(world.sent).toHaveLength(2);
  });

  it("Given a tech, or an owner of another business, when they ask for an email invite for an owner at their cap, then they are refused as today and count nothing", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const other = await shop(world);
    const phone = nextPhone();
    const techId = await db.signUp(phone);
    const invited = await expectStatus(await s.invite({ phone }), 201);
    const { token } = (await invited.json()) as { token: string };
    const joining = (await db.tokenFor(techId)).bearer;
    await expectStatus(await world.post("/v1/invites/join", { token }, joining), 200);
    const { bearer: tech } = await db.tokenFor(techId);
    await firstInvite(s);
    await setHits(["email_per_owner"], 20);

    const byTech = await s.inviteByEmail(newAddress(), tech);
    const byOther = await s.inviteByEmail(newAddress(), other.owner);
    const byOwner = await s.inviteByEmail();

    expect([byTech.status, byOther.status, byOwner.status]).toEqual([403, 404, 429]);
    expect(await hits("email_total")).toEqual([1]);
    expect(await hits("email_per_owner")).toEqual([20]);
  });
});

describe("codes and the daily cap", () => {
  /** Asks for one code of each purpose; a person of their own for each, so no resend wait. */
  async function askForCodes(world: World) {
    const passwordHash = await createPasswordHasher().hash(PASSWORD);
    const person = async () => {
      const userId = await db.signUp(nextPhone());
      const email = newAddress();
      await db.admin`
        insert into identity.user_logins (user_id, email, password_hash)
        values (${userId}, ${email}, ${passwordHash})`;
      return { email, bearer: (await db.tokenFor(userId)).bearer };
    };
    const [signUp, reset, changer, leaver] = [
      { email: newAddress() },
      await person(),
      await person(),
      await person(),
    ];
    const newEmail = newAddress();
    const change = { newEmail, currentPassword: PASSWORD };
    const answers = [
      await world.post("/auth/sign-up/codes", { email: signUp.email }),
      await world.post("/auth/password-resets", { name: reset.email }),
      await world.post("/v1/me/email", change, changer.bearer),
      await world.post("/v1/me/delete/codes", undefined, leaver.bearer),
    ];
    const addresses = [signUp.email, reset.email, newEmail, leaver.email];
    const codes = world.sent.filter((m) => addresses.includes(m.to) && /\b\d{6}\b/.test(m.text));
    return {
      statuses: answers.map((answer) => answer.status),
      codes: codes.map((m) => m.to),
      addresses,
    };
  }

  it("Given a full total and a full business, when a sign up, reset, email change or delete code is asked for, then it is sent", async () => {
    const world = makeWorld();
    const s = await shop(world);
    await firstInvite(s);
    await setHits(["email_total"], 40);
    await setHits(["email_per_owner"], 30);
    await expectStatus(await s.inviteByEmail(), 429);

    const { statuses, codes, addresses } = await askForCodes(world);

    expect(statuses).toEqual([202, 202, 202, 202]);
    expect(codes).toEqual(addresses);
  });

  it("Given codes sent today, when the counted emails are read, then the codes are not in them", async () => {
    const world = makeWorld();
    const s = await shop(world);
    const { codes } = await askForCodes(world);
    const afterCodes = await hits("email_total");

    await firstInvite(s);

    expect(codes).toHaveLength(4);
    expect(afterCodes).toEqual([]);
    expect(await hits("email_total")).toEqual([1]);
  });
});
