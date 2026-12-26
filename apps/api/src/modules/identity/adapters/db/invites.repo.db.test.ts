// A tech's whole way in, through the routes on a real database: the owner invites, the tech opens
// the link, signs up or logs in, joins, and gets a job. The parts have tests of their own; this one
// uses each step's answer in the next one, as the apps do.
// Spec: agent-os/specs/2026-12-25-1950-invite-link-opens
import { randomUUID } from "node:crypto";
import { inviteTokenFrom } from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeSessionMinter, type SessionMinter } from "../../../../integrations/auth-session";
import { createFakeEmailSender } from "../../../../integrations/email";
import { emailLinks } from "../../../../platform/config";
import type { Caller } from "../../../../platform/http";
import { startTestDb, type TestDb } from "../../../../platform/testing";

const PASSWORD = "blue-van-keys-42";
const WEB = "https://app.example.com";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let count = 0;

function setup() {
  const email = createFakeEmailSender();
  const tokens = new Map<string, Caller>();
  const fake = createFakeSessionMinter({ users: [] });
  const sessionMinter: SessionMinter = {
    ...fake,
    ensureEmailUser: async () => {
      const id = randomUUID();
      await db.admin`insert into auth.users (id) values (${id})`;
      fake.users.push({ id, phone: "", email: `${randomUUID()}@login.invalid` });
      return id;
    },
    mint: async (userId) => {
      const pair = await fake.mint(userId);
      tokens.set(pair.accessToken, (await db.tokenFor(userId)).caller);
      return pair;
    },
  };
  const app = db.app({
    email,
    sessionMinter,
    leakedPasswords: { isLeaked: async () => false },
    trustedProxyCount: 1,
    emailLinks: emailLinks({ PUBLIC_API_URL: WEB }),
    verifyToken: async (token) => {
      const caller = tokens.get(token);
      if (!caller) throw new Error("unknown test bearer");
      return caller;
    },
  });
  count += 1;
  const ip = `10.41.${count}.1`;
  /** Answers the body; any other status fails the test with what the API said. */
  const call = async <T>(method: string, path: string, status: number, body?: unknown, as = "") => {
    const answer = await app.request(path, {
      method,
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": ip,
        ...(as ? { authorization: `Bearer ${as}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await answer.text();
    expect(answer.status, `${method} ${path}: ${text}`).toBe(status);
    return (text ? JSON.parse(text) : undefined) as T;
  };
  const lastTo = (to: string) => email.sent.filter((one) => one.to === to).at(-1)?.text ?? "";

  const signUp = async (address: string, name: string) => {
    await call("POST", "/auth/sign-up/codes", 202, { email: address });
    const code = lastTo(address).match(/\b(\d{6})\b/)?.[1];
    const body = { email: address, code, password: PASSWORD, name };
    return session(await call("POST", "/auth/sign-up", 201, body));
  };
  const logIn = async (address: string) =>
    session(
      await call("POST", "/auth/password-logins", 200, { name: address, password: PASSWORD }),
    );
  const session = (answer: unknown) =>
    (answer as { session: { accessToken: string } }).session.accessToken;
  /** What the app does after a join: a new token, with the businesses of now. */
  const refresh = async (token: string) => {
    const { userId } = tokens.get(token) as Caller;
    return (await sessionMinter.mint(userId)).accessToken;
  };
  const business = async (owner: string, name: string) => {
    const id = randomUUID();
    const body = { id, name, timeZone: "America/New_York", tradePack: "locksmith" };
    await call("POST", "/v1/businesses", 201, body, owner);
    return { id, owner: await refresh(owner) };
  };
  const invite = (shop: Shop, contact: object) =>
    call<{ link: string; emailSent?: boolean }>(
      "POST",
      "/v1/invites",
      201,
      { businessId: shop.id, name: "Ann Lee", ...contact },
      shop.owner,
    );
  const preview = (token: string | null, status = 200) =>
    call<{ invite: { businessName: string } }>("POST", "/auth/invites/preview", status, { token });
  const join = (token: string | null, as: string, phone?: string) =>
    call<{ business: { id: string } }>("POST", "/v1/invites/join", 200, { token, phone }, as);
  const team = (shop: Shop) =>
    call<{ members: { userId: string; name: string; role: string; phone: string | null }[] }>(
      "GET",
      `/v1/members?businessId=${shop.id}`,
      200,
      undefined,
      shop.owner,
    );
  const waiting = (shop: Shop) =>
    call<{ invites: unknown[] }>(
      "GET",
      `/v1/invites?businessId=${shop.id}`,
      200,
      undefined,
      shop.owner,
    );
  const myBusinesses = async (as: string) =>
    (
      await call<{ businesses: { id: string }[] }>("GET", "/v1/me/businesses", 200, undefined, as)
    ).businesses.map(({ id }) => id);
  const userOf = (token: string) => (tokens.get(token) as Caller).userId;
  return {
    call,
    signUp,
    logIn,
    refresh,
    business,
    invite,
    preview,
    join,
    team,
    waiting,
    myBusinesses,
    userOf,
    lastTo,
  };
}
type World = ReturnType<typeof setup>;
type Shop = { id: string; owner: string };

const address = (who: string) => `${who}-${randomUUID()}@example.com`;

async function brightHome(world: World) {
  return world.business(await world.signUp(address("owner"), "Olive"), "Bright Home");
}

/** The owner gives them a job and it is in their app. */
async function getsAJob(world: World, shop: Shop, tech: string) {
  const [type] = await db.admin<{ id: string }[]>`
    select id from jobs.job_types where business_id = ${shop.id} and deleted_at is null limit 1`;
  const jobId = randomUUID();
  await world.call(
    "POST",
    "/v1/jobs",
    201,
    {
      id: jobId,
      businessId: shop.id,
      phone: "+15125550199",
      customerName: "Cora",
      address: "1 Test Street, New York",
      jobTypeId: type?.id,
      customFields: {},
    },
    shop.owner,
  );
  await world.call(
    "POST",
    `/v1/jobs/${jobId}/assign`,
    200,
    { businessId: shop.id, techId: world.userOf(tech) },
    shop.owner,
  );
  const mine = await world.call<unknown>("GET", "/v1/my-schedule", 200, undefined, tech);
  expect(JSON.stringify(mine)).toContain(jobId);
}

describe("a tech with no account", () => {
  it("Given an email invite, when they open its link, sign up and join, then they are on the team, no invite waits, and a job reaches them", async () => {
    const world = setup();
    const shop = await brightHome(world);
    const mail = address("ann");
    const made = await world.invite(shop, { channel: "email", email: mail });
    expect(made.emailSent).toBe(true);
    const link = world.lastTo(mail).match(/https:\S+\/join#t=\S+/)?.[0] ?? "";
    expect(link).toBe(made.link);
    const token = inviteTokenFrom(link);

    expect((await world.preview(token)).invite.businessName).toBe("Bright Home");
    const signedUp = await world.signUp(mail, "Ann Lee");
    expect(await world.myBusinesses(signedUp)).toEqual([]);
    expect((await world.join(token, signedUp)).business.id).toBe(shop.id);
    const tech = await world.refresh(signedUp);

    expect(await world.myBusinesses(tech)).toEqual([shop.id]);
    expect((await world.team(shop)).members.map(({ userId }) => userId)).toContain(
      world.userOf(tech),
    );
    expect((await world.waiting(shop)).invites).toEqual([]);
    await world.preview(token, 404);
    await getsAJob(world, shop, tech);
  });
});

describe("a tech with an account", () => {
  it.each(["text", "whatsapp"])(
    "Given an invite by %s, when the owner of another business logs in and joins, then they keep their business and get jobs from both",
    async (channel) => {
      const world = setup();
      const shop = await brightHome(world);
      const mail = address("ann");
      const own = await world.business(await world.signUp(mail, "Ann Lee"), "Ann's Locks");
      const { link } = await world.invite(shop, { channel, phone: "+15125550142" });

      const token = inviteTokenFrom(link);
      const loggedIn = await world.logIn(mail);
      await world.join(token, loggedIn);
      const tech = await world.refresh(loggedIn);

      expect((await world.myBusinesses(tech)).sort()).toEqual([shop.id, own.id].sort());
      await getsAJob(world, shop, tech);
    },
  );
});

describe("the owner tries their own link", () => {
  it("Given an invite for a tech, when someone already on the team joins with it, then nothing changes for them and the link still works for the tech", async () => {
    const world = setup();
    const shop = await brightHome(world);
    const { link } = await world.invite(shop, { channel: "text", phone: "+15125550143" });
    const token = inviteTokenFrom(link);

    expect((await world.join(token, shop.owner)).business.id).toBe(shop.id);

    expect((await world.waiting(shop)).invites).toHaveLength(1);
    const tech = await world.signUp(address("ann"), "Ann Lee");
    await world.join(token, tech);
    expect(await world.myBusinesses(await world.refresh(tech))).toEqual([shop.id]);
  });
});

// Spec: agent-os/specs/2026-12-26-1615-phone-any-country
describe("the invite went to another phone than the tech's own", () => {
  const SENT_TO = "+972501234567";
  const phoneIn = async (world: World, shop: Shop, tech: string) =>
    (await world.team(shop)).members.find(({ userId }) => userId === world.userOf(tech))?.phone;

  it("Given a tech with no phone, when they join, then the team shows no phone, never the invite's", async () => {
    const world = setup();
    const shop = await brightHome(world);
    const { link } = await world.invite(shop, { channel: "whatsapp", phone: SENT_TO });
    const tech = await world.signUp(address("ann"), "Ann Lee");

    await world.join(inviteTokenFrom(link), tech);

    expect(await phoneIn(world, shop, tech)).toBeNull();
  });

  it("Given a tech who gives their own phone, when they join, then the team and they see that one", async () => {
    const world = setup();
    const shop = await brightHome(world);
    const { link } = await world.invite(shop, { channel: "whatsapp", phone: SENT_TO });
    const tech = await world.signUp(address("ann"), "Ann Lee");

    await world.join(inviteTokenFrom(link), tech, "+1 (512) 555-0177");

    expect(await phoneIn(world, shop, tech)).toBe("+15125550177");
    expect(await world.call("GET", "/v1/me/login", 200, undefined, tech)).toMatchObject({
      phone: "+15125550177",
    });
  });

  it("Given a second open link to that phone, when the tech is turned off, then it stops working", async () => {
    const world = setup();
    const shop = await brightHome(world);
    const { link } = await world.invite(shop, { channel: "whatsapp", phone: SENT_TO });
    const tech = await world.signUp(address("ann"), "Ann Lee");
    await world.join(inviteTokenFrom(link), tech);
    const second = inviteTokenFrom(
      (await world.invite(shop, { channel: "whatsapp", phone: SENT_TO })).link,
    );
    await world.preview(second);

    const off = { businessId: shop.id, userId: world.userOf(tech) };
    await world.call("POST", "/v1/members/disable", 200, off, shop.owner);

    await world.preview(second, 404);
  });

  it("Given the same join twice at once with a phone, then both answer the business", async () => {
    const world = setup();
    const shop = await brightHome(world);
    const { link } = await world.invite(shop, { channel: "whatsapp", phone: SENT_TO });
    const tech = await world.signUp(address("ann"), "Ann Lee");
    const join = () => world.join(inviteTokenFrom(link), tech, "+15125550178");

    const answers = await Promise.all([join(), join(), join()]);

    expect(answers.map(({ business }) => business.id)).toEqual([shop.id, shop.id, shop.id]);
  });

  it("Given a tech who changes their phone as they join, then an open link to the old one closes there, and stays open in a business that is not theirs", async () => {
    const world = setup();
    const shop = await brightHome(world);
    const other = await brightHome(world);
    const oldPhone = "+15125550181";
    const tech = await world.signUp(address("ann"), "Ann Lee");
    const firstJob = await brightHome(world);
    const first = await world.invite(firstJob, { channel: "text", phone: SENT_TO });
    await world.join(inviteTokenFrom(first.link), tech, oldPhone);
    const here = await world.invite(shop, { channel: "text", phone: oldPhone });
    const there = await world.invite(other, { channel: "text", phone: oldPhone });
    const byEmail = await world.invite(shop, { channel: "email", email: address("ann") });

    await world.join(inviteTokenFrom(byEmail.link), tech, "+15125550183");

    await expect(world.preview(inviteTokenFrom(here.link))).rejects.toThrow();
    await expect(world.preview(inviteTokenFrom(there.link))).resolves.toBeDefined();
  });
});
