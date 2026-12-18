// B229: the login row through the real database (audit.record_login as jovi_api).
// Spec: agent-os/specs/2026-12-18-1645-login-events-log
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFakeSessionMinter } from "../../../../integrations/auth-session";
import { createFakeSmsProvider } from "../../../../integrations/sms";
import { startTestDb, type TestDb } from "../../../../platform/testing";

const PHONE = "+15125550229";

let db: TestDb;

beforeAll(async () => {
  db = await startTestDb();
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

describe("POST /auth/sms-codes/verify against the real database (B229)", () => {
  it("given the real database, when a right code is posted through the API, then audit.login_events holds one row for that user with method sms_code", async () => {
    const sms = createFakeSmsProvider();
    const minter = createFakeSessionMinter();
    const app = db.app({ sms, sessionMinter: minter, trustedProxyCount: 1 });
    const post = (path: string, body: unknown) =>
      app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" },
        body: JSON.stringify(body),
      });
    await post("/auth/sms-codes", { phone: PHONE });
    const code = sms.sent.at(-1)?.body.match(/(\d{6})/)?.[1];

    const response = await post("/auth/sms-codes/verify", { phone: PHONE, code });

    const rows = await db.admin`
      select user_id, method from audit.login_events where user_id = ${String(minter.minted[0])}`;
    expect(response.status).toBe(200);
    expect(rows).toEqual([{ user_id: minter.minted[0], method: "sms_code" }]);
  });
});
