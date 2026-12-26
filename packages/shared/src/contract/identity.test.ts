import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  apiRoutes,
  confirmPasswordReset,
  createBusiness,
  createInvite,
  endWebSession,
  getBusinessDetails,
  getMyLogin,
  inviteSchema,
  isTimeZone,
  joinInvite,
  listMyBusinesses,
  logInWithPassword,
  myLoginSchema,
  previewInvite,
  refreshWebSession,
  sendSmsCode,
  startWebSession,
  verifySmsCode,
  WEB_SESSION_HEADER,
} from "../index";

const body = {
  id: "0193b6a0-7c00-7000-8000-00000000000a",
  name: " Key Pro ",
  timeZone: "America/New_York",
  tradePack: "locksmith",
};

describe("createBusiness contract", () => {
  it("given no default tech percent in the body, when it is parsed, then it is 35 and the name is trimmed", () => {
    expect(createBusiness.body.parse(body)).toMatchObject({
      name: "Key Pro",
      defaultTechPercent: 35,
    });
  });

  it("given a time zone that does not exist, when the body is parsed, then it fails", () => {
    expect(isTimeZone("America/New_York")).toBe(true);
    expect(isTimeZone("Mars/Base")).toBe(false);
    expect(isTimeZone("")).toBe(false);
    expect(isTimeZone("+05:00")).toBe(false);
    expect(createBusiness.body.safeParse({ ...body, timeZone: "Mars/Base" }).success).toBe(false);
  });

  it("given an empty name or a percent above 100, when the body is parsed, then it fails", () => {
    expect(createBusiness.body.safeParse({ ...body, name: "  " }).success).toBe(false);
    expect(createBusiness.body.safeParse({ ...body, defaultTechPercent: 101 }).success).toBe(false);
    expect(createBusiness.body.safeParse({ ...body, defaultTechPercent: 35.5 }).success).toBe(
      false,
    );
  });

  it("given the contract, when its errors are read, then a person over the business cap gets 409 business_limit_reached", () => {
    expect(createBusiness.errors).toContainEqual(
      expect.objectContaining({ status: 409, code: "business_limit_reached" }),
    );
  });
});

// Spec: agent-os/specs/2026-12-23-2030-business-keeps-trade (B537)
describe("business details contract", () => {
  it("Given a trade this app does not know, when it reads the details, then `trade` is left out and the rest is there", () => {
    const business = {
      id: body.id,
      name: "Key Pro",
      phone: null,
      address: null,
      timeZone: "America/New_York",
      googlePlace: null,
      settleUp: { weekday: 5, nextOn: "2026-12-25" },
      worksAlone: true,
    };
    const { reads } = getBusinessDetails.response;

    const later = reads?.parse({ business: { ...business, trade: "roofing" } });
    const known = reads?.parse({ business: { ...business, trade: "plumbing" } });

    expect(JSON.parse(JSON.stringify(later))).toEqual({ business });
    expect(known).toEqual({ business: { ...business, trade: "plumbing" } });
  });
});

describe("invite contracts", () => {
  const invite = { businessId: body.id, phone: "(555) 123-4567", name: " Ann " };

  it("given a phone typed as (555) 123-4567, when the invite body is parsed, then the phone is E.164 and the name is trimmed", () => {
    expect(createInvite.body.parse(invite)).toEqual({
      businessId: body.id,
      phone: "+15551234567",
      name: "Ann",
    });
  });

  it("given a phone that is not a phone, or a percent above 100, when the invite body is parsed, then it fails", () => {
    expect(createInvite.body.safeParse({ ...invite, phone: "12" }).success).toBe(false);
    expect(createInvite.body.safeParse({ ...invite, techPercent: 101 }).success).toBe(false);
    expect(createInvite.body.safeParse({ ...invite, techPercent: 35.5 }).success).toBe(false);
  });

  it("given a token too short to be one of ours, when the join body is parsed, then it fails", () => {
    expect(joinInvite.body.safeParse({ token: "abc" }).success).toBe(false);
    expect(joinInvite.body.safeParse({ token: "a".repeat(43) }).success).toBe(true);
  });

  it("given the join route, when its errors are read, then 429 rate_limited is listed (B52)", () => {
    expect(joinInvite.errors.map((e) => `${e.status} ${e.code}`)).toContain("429 rate_limited");
  });
});

describe("createInvite answer (B45)", () => {
  it("given the invite answer, when its fields are listed, then it has only the invite's own fields and nothing about an account", () => {
    expect(Object.keys(createInvite.response.schema.shape).sort()).toEqual([
      "emailSent",
      "invite",
      "link",
      "token",
    ]);
    expect(Object.keys(inviteSchema.shape).sort()).toEqual([
      "businessId",
      "channel",
      "email",
      "expiresAt",
      "id",
      "name",
      "phone",
      "techPercent",
    ]);
  });

  it("given the contract, when its errors are read, then a phone another person holds gets 409 phone_taken", () => {
    expect(createBusiness.errors).toContainEqual(
      expect.objectContaining({ status: 409, code: "phone_taken" }),
    );
  });
});

describe("sms code contracts (B42)", () => {
  const errorsOf = (route: { errors: readonly { status: number; code: string }[] }) =>
    route.errors.map((e) => `${e.status} ${e.code}`);

  it("given the contract, when sendSmsCode is read, then it is POST /auth/sms-codes, public, answers 202 { resendAfterSeconds, expiresInSeconds } and lists 429 resend_too_soon and 429 rate_limited", () => {
    const served = apiRoutes.map((route) => route.id as string);

    const shape = Object.keys(sendSmsCode.response.schema.shape).sort();

    expect(served).toContain("sendSmsCode");
    expect([sendSmsCode.method, sendSmsCode.path, sendSmsCode.access]).toEqual([
      "post",
      "/auth/sms-codes",
      "public",
    ]);
    expect(sendSmsCode.response.status).toBe(202);
    expect(shape).toEqual(["expiresInSeconds", "resendAfterSeconds"]);
    expect(errorsOf(sendSmsCode)).toEqual(
      expect.arrayContaining(["429 resend_too_soon", "429 rate_limited"]),
    );
  });

  it("given the contract, when sendSmsCode is read, then it lists 503 sms_unavailable", () => {
    const route = sendSmsCode;

    const errors = errorsOf(route);

    expect(errors).toContain("503 sms_unavailable");
  });

  it("given the contract, when verifySmsCode is read, then it is POST /auth/sms-codes/verify, public, answers 200 { session: { accessToken, refreshToken, expiresAt } } and lists 422 code_invalid, 429 rate_limited and 503 auth_unavailable", () => {
    const served = apiRoutes.map((route) => route.id as string);

    const session = verifySmsCode.response.schema.shape.session;

    expect(served).toContain("verifySmsCode");
    expect([verifySmsCode.method, verifySmsCode.path, verifySmsCode.access]).toEqual([
      "post",
      "/auth/sms-codes/verify",
      "public",
    ]);
    expect(verifySmsCode.response.status).toBe(200);
    expect(Object.keys(verifySmsCode.response.schema.shape)).toEqual(["session"]);
    expect(Object.keys(session.shape).sort()).toEqual(["accessToken", "expiresAt", "refreshToken"]);
    expect(errorsOf(verifySmsCode)).toEqual(
      expect.arrayContaining(["422 code_invalid", "429 rate_limited", "503 auth_unavailable"]),
    );
  });
});

describe("new device login (B262)", () => {
  it("given the contract, when verifySmsCode's body is read, then it takes an optional deviceId that is a UUID", () => {
    const body = verifySmsCode.body;
    const base = { phone: "+15550001111", code: "123456" };

    const withId = body.safeParse({ ...base, deviceId: "0193b6a0-7c00-7000-8000-000000000262" });
    const without = body.safeParse(base);
    const notUuid = body.safeParse({ ...base, deviceId: "iphone-of-dana" });

    expect(withId.success).toBe(true);
    expect(without.success).toBe(true);
    expect(notUuid.success).toBe(false);
  });
});

describe("reset log in device id (B281)", () => {
  it("given the contract, when confirmPasswordReset's body is read, then it takes an optional deviceId that is a UUID", () => {
    const body = confirmPasswordReset.body;
    const base = { name: "dana@keypro.com", code: "123456", password: "a long new password 281" };

    const withId = body.safeParse({ ...base, deviceId: "0193b6a0-7c00-7000-8000-000000000281" });
    const without = body.safeParse(base);
    const notUuid = body.safeParse({ ...base, deviceId: "iphone-of-dana" });

    expect(withId.success).toBe(true);
    expect(without.success).toBe(true);
    expect(notUuid.success).toBe(false);
  });

  it("given the contract, when the deviceId of confirmPasswordReset, logInWithPassword and verifySmsCode is read, then all three are the same schema", () => {
    const reset = confirmPasswordReset.body.shape.deviceId;
    const password = logInWithPassword.body.shape.deviceId;
    const sms = verifySmsCode.body.shape.deviceId;

    expect(reset).toBe(password);
    expect(reset).toBe(sms);
  });
});

describe("web session contracts (B118)", () => {
  const errorsOf = (route: { errors: readonly { status: number; code: string }[] }) =>
    route.errors.map((e) => `${e.status} ${e.code}`);

  it("given the contract, when the three web session routes are read, then they are served, public, under /auth/web-session, and none answers a refresh token", () => {
    const served = apiRoutes.map((route) => route.id as string);
    const routes = [startWebSession, refreshWebSession, endWebSession];

    const shapes = [startWebSession, refreshWebSession].map((route) =>
      Object.keys(route.response.schema.shape).sort(),
    );

    expect(served).toEqual(
      expect.arrayContaining(["startWebSession", "refreshWebSession", "endWebSession"]),
    );
    expect(routes.map((route) => `${route.method} ${route.path} ${route.access}`)).toEqual([
      "post /auth/web-session public",
      "post /auth/web-session/refresh public",
      "post /auth/web-session/log-out public",
    ]);
    expect(shapes).toEqual([
      ["accessToken", "expiresAt"],
      ["accessToken", "expiresAt"],
    ]);
    expect(endWebSession.response.status).toBe(204);
    expect(WEB_SESSION_HEADER).toBe("x-jovi-web");
  });

  it("given a start body that is empty, too long or the wrong type, when it is parsed, then it fails", () => {
    expect(startWebSession.body.safeParse({}).success).toBe(false);
    expect(startWebSession.body.safeParse({ refreshToken: "" }).success).toBe(false);
    expect(startWebSession.body.safeParse({ refreshToken: "r".repeat(513) }).success).toBe(false);
    expect(startWebSession.body.safeParse({ refreshToken: 42 }).success).toBe(false);
    expect(startWebSession.body.safeParse({ refreshToken: "r".repeat(40) }).success).toBe(true);
  });

  // B394: spec agent-os/specs/2026-12-22-2004-web-session-order (log out names its person).
  it("given a log out body with no userId, an empty one or one over 64 characters, when it is parsed, then it fails", () => {
    const parses = (body: unknown) => endWebSession.body.safeParse(body).success;

    expect(parses(undefined)).toBe(false);
    expect(parses({})).toBe(false);
    expect(parses({ userId: "" })).toBe(false);
    expect(parses({ userId: "u".repeat(65) })).toBe(false);
    expect(parses({ userId: "u".repeat(64) })).toBe(true);
  });

  it("given the contract, when the web session errors are read, then start and refresh list 422 session_invalid, 403 web_header_missing, 429, 503 auth_unavailable and 503 database_busy, and log out lists no 422", () => {
    const expected = [
      "422 session_invalid",
      "403 web_header_missing",
      "429 rate_limited",
      "503 auth_unavailable",
      "503 database_busy",
    ];

    expect(errorsOf(startWebSession)).toEqual(expect.arrayContaining(expected));
    expect(errorsOf(refreshWebSession)).toEqual(expect.arrayContaining(expected));
    expect(errorsOf(endWebSession).sort()).toEqual(
      ["403 web_header_missing", "429 rate_limited", "503 auth_unavailable"].sort(),
    );
  });
});

// Spec: agent-os/specs/2026-12-23-0042-login-person-name (API)
describe("login name contract (B483)", () => {
  const answer = { email: "avi@example.com", username: "avi" };

  it("Given an answer without `name` (an older API), when the new contract reads it, then it is still a good answer", () => {
    expect(getMyLogin.response.schema.parse(answer)).toEqual(answer);
  });

  it("Given an answer with `name`, when `myLoginSchema` (an installed phone app) reads it, then it gets the email and username", () => {
    expect(myLoginSchema.parse({ ...answer, name: "Avi Cohen" })).toEqual(answer);
  });
});

describe("invite preview contract (B695)", () => {
  const invite = {
    businessName: "Key Pro",
    invitedName: "Tia",
    expiresAt: "2026-12-29T18:00:00.000Z",
  };

  it("Given an invite answer with no time zone (an older API) or a zone the device does not know, when the app reads it, then the zone is null and the names and the end stay", () => {
    const { reads } = previewInvite.response;

    const older = reads?.parse({ invite });
    const unknown = reads?.parse({ invite: { ...invite, timeZone: "Mars/Base" } });
    const known = reads?.parse({ invite: { ...invite, timeZone: "America/Chicago" } });

    expect(older?.invite).toEqual({ ...invite, timeZone: null });
    expect(unknown?.invite).toEqual({ ...invite, timeZone: null });
    expect(known?.invite).toEqual({ ...invite, timeZone: "America/Chicago" });
  });

  it("Given the API's answer, when it has no time zone, then the contract refuses it", () => {
    const { schema } = previewInvite.response;

    const without = schema.safeParse({ invite });
    const withZone = schema.safeParse({ invite: { ...invite, timeZone: "America/Chicago" } });

    expect(without.success).toBe(false);
    expect(withZone.success).toBe(true);
  });
});

describe("listMyBusinesses features (B677)", () => {
  const line = { id: "0193b6a0-7c00-7000-8000-00000000000a", name: "Key Pro", owner: true };
  const read = (business: object) =>
    listMyBusinesses.response.reads.parse({ businesses: [business] }).businesses[0];

  it("given an answer with no list, or with a key this app does not know, when the app reads it, then the rest of the answer works", () => {
    expect(read(line)).toEqual({ ...line, features: [] });
    expect(read({ ...line, features: "broken" })).toEqual({ ...line, features: [] });
    expect(read({ ...line, features: ["emails", "later_one"] })).toEqual({
      ...line,
      features: ["emails"],
    });
  });

  it("given the app of today, when it reads the new answer, then it works as before", () => {
    const today = z.object({
      businesses: z.array(z.object({ id: z.uuid(), name: z.string(), owner: z.boolean() })),
    });

    const answer = today.parse({ businesses: [{ ...line, features: ["emails"] }] });

    expect(answer).toEqual({ businesses: [line] });
  });
});
