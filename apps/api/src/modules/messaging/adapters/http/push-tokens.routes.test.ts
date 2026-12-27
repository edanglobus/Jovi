// B73 API acceptance: push tokens. Spec: agent-os/specs/2026-12-22-1500-real-push
// The rules (move, cap of 10, account delete, grants) are pgTAP supabase/tests/push_tokens.sql.
// Assumed database calls (the value is read as `answer`):
//   select messaging.register_push_token($1, $2) (B512: token, session or null)  as the caller
//   select messaging.remove_push_token($1)                                       as the caller
//   select messaging.push_tokens_of($1) as answer                                asSystem, text[]
//   select messaging.forget_push_tokens($1)                                      asSystem
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeEmailSender } from "../../../../integrations/email";
import { createPushSender } from "../../../../integrations/push";
import { emailLinks, loadConfig } from "../../../../platform/config";
import { createFakeDb } from "../../../../platform/db";
import type { Caller } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { createTestEmailCap, createTestUses } from "../../../../platform/testing";
import { createMessagingModule, createPushDevices } from "../../index";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIA = "0193b6a0-7c00-7000-8000-0000000000a2";
const BEN = "0193b6a0-7c00-7000-8000-0000000000b0";
const NORA = "0193b6a0-7c00-7000-8000-0000000000ab";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OTHER_BUSINESS = "0193b6a0-7c00-7000-8000-00000000000b";
const NOTIFICATION = "0193b6a0-7c00-7000-8000-0000000000d1";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const SESSION = "0193b6a0-7c00-7000-8000-0000000000e1";
const NEW_SESSION = "0193b6a0-7c00-7000-8000-0000000000e2";
const TABLET_SESSION = "0193b6a0-7c00-7000-8000-0000000000e3";
const PHONE = "ExponentPushToken[phone-aaaaaaaa]";
const TABLET = "ExpoPushToken[tablet-bbbbbbbb]";

const callers: Record<string, Caller> = {
  olive: { userId: OLIVE, businesses: { [BUSINESS]: ["business.manage", "job.assign"] } },
  ann: { userId: ANN, businesses: { [BUSINESS]: ["job.accept"] } },
  mia: { userId: MIA, businesses: { [BUSINESS]: ["job.assign", "team.manage"] } },
  ben: { userId: BEN, businesses: { [OTHER_BUSINESS]: ["business.manage"] } },
  nora: { userId: NORA, businesses: {} },
};

const expoConfig = () =>
  loadConfig({
    TRUSTED_PROXY_COUNT: "1",
    LIMITS_HMAC_SECRET: "l".repeat(32),
    RESERVED_NAMES_HMAC_SECRET: "r".repeat(32),
    PUSH_PROVIDER: "expo",
    EXPO_ACCESS_TOKEN: "expo-access-token-0123456789",
  });

/** A database that keeps tokens like the messaging functions do, keyed by the caller. */
function tokenDb(answer: (text: string) => unknown[] | undefined = () => undefined) {
  const owners = new Map<string, string>();
  const functions: Record<string, (params: readonly unknown[], caller: string) => unknown> = {
    register_push_token: ([token], caller) => {
      owners.set(String(token), caller);
      return null;
    },
    remove_push_token: ([token], caller) => {
      if (owners.get(String(token)) === caller) owners.delete(String(token));
      return null;
    },
    push_tokens_of: ([person]) =>
      [...owners].filter(([, owner]) => owner === person).map(([token]) => token),
    forget_push_tokens: ([tokens]) => {
      for (const token of tokens as string[]) owners.delete(token);
      return null;
    },
    // B360: the ok tickets of a push are kept for the receipts read.
    keep_push_tickets: () => null,
  };
  const db = createFakeDb((text, params) => {
    const own = answer(text);
    if (own) return own;
    const name = Object.keys(functions).find((key) => text.includes(`messaging.${key}`));
    if (!name) throw new Error(`unexpected query: ${text}`);
    return [{ answer: functions[name]?.(params, String(db.calls.at(-1)?.userId)) }];
  });
  return { db, owners };
}

function setup(signedIn: Record<string, Caller> = callers) {
  const { db, owners } = tokenDb();
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: async (token) => {
      const caller = signedIn[token];
      if (!caller) throw new Error("unknown test token");
      return caller;
    },
    db,
  });
  const post = (path: string, who: string | null, body: unknown) =>
    app.request(path, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(who ? { authorization: `Bearer ${who}` } : {}),
      },
      body: JSON.stringify(body),
    });
  const save = (who: string | null, token: unknown = PHONE) =>
    post("/v1/push-tokens", who, { token });
  const remove = (who: string | null, token: unknown = PHONE) =>
    post("/v1/push-tokens/remove", who, { token });

  /** Sends one push to a person through the Expo sender; answers the tokens it went to. */
  const pushedTo = async (userId: string) => {
    const to: string[] = [];
    const fetch = (async (_: string | URL | Request, init?: RequestInit) => {
      const sent = JSON.parse(String(init?.body)) as { to: string }[];
      to.push(...sent.map((m) => m.to));
      return new Response(JSON.stringify({ data: sent.map(() => ({ status: "ok", id: "t" })) }));
    }) as typeof globalThis.fetch;
    const sender = createPushSender(expoConfig(), {
      devices: createPushDevices(db),
      logger: createLogger("fatal"),
      fetch,
    });
    await sender.send({
      userId,
      businessId: BUSINESS,
      notificationId: NOTIFICATION,
      category: "job_offer",
      jobId: JOB,
      text: null,
    });
    return to;
  };
  return { post, save, remove, pushedTo, db, owners };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("save and remove a push token", () => {
  it("Given a signed-in person, when they save an Expo push token, then the answer is 204 and their next push goes to that token", async () => {
    const { save, pushedTo, db } = setup();

    const response = await save("ann");

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [PHONE, null] });
    expect(await pushedTo(ANN)).toEqual([PHONE]);
    expect(db.calls.find((call) => call.text.includes("push_tokens_of"))).toMatchObject({
      userId: "system",
      params: [ANN],
    });
  });

  it("Given a person saved a token, when they remove it, then the answer is 204 and their pushes no longer go to it", async () => {
    const { save, remove, pushedTo } = setup();
    await save("ann", PHONE);
    await save("ann", TABLET);

    const response = await remove("ann", PHONE);

    expect(response.status).toBe(204);
    expect(await pushedTo(ANN)).toEqual([TABLET]);
  });

  it("Given person A saved a token, when person B removes that token, then the answer is 204 and A still gets pushes on it", async () => {
    const { save, remove, pushedTo, db } = setup();
    await save("ann");

    const response = await remove("ben");

    expect(response.status).toBe(204);
    expect(db.calls.at(-1)).toMatchObject({ userId: BEN, params: [PHONE] });
    expect(await pushedTo(ANN)).toEqual([PHONE]);
  });

  it("Given a token no one saved, when a person removes it, then the answer is 204 and nothing changes", async () => {
    const { remove, owners } = setup();

    const response = await remove("ann", TABLET);

    expect(response.status).toBe(204);
    expect(owners.size).toBe(0);
  });

  it("Given a token that is not ExponentPushToken[...] or ExpoPushToken[...] (or a missing or too long one), when it is saved or removed, then the answer is 400 validation_failed and nothing is saved", async () => {
    const { save, remove, db } = setup();
    const bad = [
      "abc",
      "ExponentPushToken[]",
      "OtherPushToken[aaaaaaaaaaaa]",
      `ExponentPushToken[${"a".repeat(201)}]`,
      null,
    ];

    const responses = [];
    for (const token of bad) {
      responses.push(await save("ann", token), await remove("ann", token));
    }

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("validation_failed");
    }
    expect(db.calls).toEqual([]);
  });

  it("Given a person with no business (no membership), when they save a token, then the answer is 204 (a token is not business data)", async () => {
    const { save, db } = setup();

    const response = await save("nora");

    expect(response.status).toBe(204);
    expect(db.calls).toMatchObject([{ userId: NORA, params: [PHONE, null] }]);
  });
});

describe("push token permissions", () => {
  it("Given no sign in, when a push token is saved or removed, then the answer is 401 not_signed_in", async () => {
    const { save, remove, db } = setup();

    const refused = [await save(null), await remove(null)];

    for (const response of refused) {
      expect(response.status).toBe(401);
      expect((await errorOf(response)).code).toBe("not_signed_in");
    }
    expect(db.calls).toEqual([]);
    // The routes are there: signing in is all that was missing.
    expect((await save("ann")).status).toBe(204);
    expect((await remove("ann")).status).toBe(204);
  });

  it.each([
    ["owner of A", "olive", OLIVE],
    ["tech of A", "ann", ANN],
    ["manager of A", "mia", MIA],
    ["owner of B", "ben", BEN],
  ])(
    "Given any role (owner, tech, manager) in business A or B, when they save or remove their own token, then it works the same: the token is theirs, not the business's (%s)",
    async (_, who, userId) => {
      const { save, remove, db } = setup();

      const saved = await save(who);
      const removed = await remove(who);

      expect([saved.status, removed.status]).toEqual([204, 204]);
      expect(db.calls).toMatchObject([
        { userId, params: [PHONE, null] },
        { userId, params: [PHONE] },
      ]);
    },
  );
});

// Spec: agent-os/specs/2026-12-23-2110-push-stops-dead-session (B512). Which tokens a push goes to
// once a session ended is pgTAP supabase/tests/push_tokens.sql.
describe("a push token remembers its session", () => {
  /** The same person with an access token of this session (`session_id` claim). */
  const inSession = (caller: Caller | undefined, sessionId: string) =>
    ({ ...caller, sessionId }) as Caller;
  const { olive, ann, mia, ben } = callers;

  it("Given a save, when the API stores it, then the session is the verified access token's `session_id`, never one from the body", async () => {
    const { db, post } = setup({ ann: inSession(ann, SESSION) });

    await post("/v1/push-tokens", "ann", { token: PHONE });
    await post("/v1/push-tokens", "ann", {
      token: PHONE,
      session_id: NEW_SESSION,
      sessionId: NEW_SESSION,
    });

    expect(db.calls[0]).toMatchObject({ userId: ANN, params: [PHONE, SESSION] });
    expect(JSON.stringify(db.calls)).not.toContain(NEW_SESSION);
  });

  it("Given a save, when the access token's `session_id` claim is missing or not a UUID, then the session is stored as none", async () => {
    const { save, db } = setup({
      missing: { userId: ANN, businesses: {} },
      notUuid: inSession(ann, "not-a-uuid"),
      almost: inSession(ann, `${SESSION}0`),
    });

    const answers = [await save("missing"), await save("notUuid"), await save("almost")];

    expect(answers.map((answer) => answer.status)).toEqual([204, 204, 204]);
    expect(db.calls.map((call) => call.params)).toEqual([
      [PHONE, null],
      [PHONE, null],
      [PHONE, null],
    ]);
  });

  it("Given a person with two phones who logs in again on one, when each phone saves its token, then each is stored with the session it came with", async () => {
    const { save, db } = setup({
      phone: inSession(ann, SESSION),
      tablet: inSession(ann, TABLET_SESSION),
      phoneAgain: inSession(ann, NEW_SESSION),
    });

    await save("phone", PHONE);
    await save("tablet", TABLET);
    await save("phoneAgain", PHONE);

    expect(db.calls.map((call) => call.params)).toEqual([
      [PHONE, SESSION],
      [TABLET, TABLET_SESSION],
      [PHONE, NEW_SESSION],
    ]);
  });

  it.each([
    ["owner of A", olive],
    ["tech of A", ann],
    ["manager of A", mia],
    ["owner of B", ben],
  ])(
    "Given an owner or a tech, in business A or B, when they save a token, then it is stored with their session the same way: no role and no business is read (%s)",
    async (_, caller) => {
      const { save, db } = setup({ person: inSession(caller, SESSION) });

      await save("person");

      expect(db.calls).toMatchObject([{ userId: caller?.userId, params: [PHONE, SESSION] }]);
    },
  );
});

describe("a failed push during an offer", () => {
  it("Given a failed push during an offer, when the offer pushes run, then the failure is reported and the other techs still get theirs (as today)", async () => {
    const row = (n: number, userId: string) => ({
      id: `0193b6a0-7c00-7000-8000-0000000000d${n}`,
      business_id: BUSINESS,
      user_id: userId,
      category: "job_offer",
      job_id: JOB,
      created_at: "2026-12-22T09:00:00.000000+00:00",
      read_at: null,
      push: true,
    });
    const words = { job_type: "Lockout", area: "Austin", urgent: false };
    const { db, owners } = tokenDb((text) =>
      text.includes("messaging.notify_offers")
        ? [{ answer: { outcome: "ok", notifications: [row(1, ANN), row(2, DAN)], words } }]
        : undefined,
    );
    owners.set(PHONE, ANN).set(TABLET, DAN);
    const reached: string[] = [];
    const fetch = (async (_: string | URL | Request, init?: RequestInit) => {
      const [sent] = JSON.parse(String(init?.body)) as { to: string }[];
      if (sent?.to === PHONE) return new Response("down", { status: 500 });
      reached.push(String(sent?.to));
      return new Response(JSON.stringify({ data: [{ status: "ok", id: "t" }] }));
    }) as typeof globalThis.fetch;
    const reporter = createFakeErrorReporter();
    const messaging = createMessagingModule({
      emailCap: createTestEmailCap(),
      uses: createTestUses(),
      db,
      push: createPushSender(expoConfig(), {
        devices: createPushDevices(db),
        logger: createLogger("fatal"),
        fetch,
      }),
      pushReceipts: { read: async () => new Map() },
      email: createFakeEmailSender(),
      logger: createLogger("fatal"),
      errorReporter: reporter,
      emailLinks: emailLinks({}),
    });

    await messaging.notifyOffers({
      name: "OffersSent",
      businessId: BUSINESS,
      payload: { jobId: JOB, sentBy: OLIVE },
    });

    expect(reporter.captured).toHaveLength(1);
    expect(reached).toEqual([TABLET]);
  });
});
