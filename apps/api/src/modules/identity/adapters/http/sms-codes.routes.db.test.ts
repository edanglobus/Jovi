// B229, B262: the login row through the real database (audit.record_login as jovi_api).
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

  // B262. Spec: agent-os/specs/2026-12-18-2330-new-device-login
  it("given the real database, when a right code with a deviceId is posted, then audit.login_events keeps a 64 hex hmac of it, never the raw id", async () => {
    const phone = "+15125550262";
    const device = "0193b6a0-7c00-7000-8000-000000000262";
    const sms = createFakeSmsProvider();
    const minter = createFakeSessionMinter();
    const app = db.app({ sms, sessionMinter: minter, trustedProxyCount: 1 });
    const post = (path: string, body: unknown) =>
      app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.5" },
        body: JSON.stringify(body),
      });
    await post("/auth/sms-codes", { phone });
    const code = sms.sent.at(-1)?.body.match(/(\d{6})/)?.[1];

    const response = await post("/auth/sms-codes/verify", { phone, code, deviceId: device });

    const rows = await db.admin`
      select device_hmac from audit.login_events where user_id = ${String(minter.minted[0])}`;
    expect(response.status).toBe(200);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.device_hmac).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]?.device_hmac).not.toContain(device);
  });
});
