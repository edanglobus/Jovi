// B742: the logo link when the database answers something we can't read. The link itself, on a real
// database, is in files.routes.db.test.ts.
// Spec: agent-os/specs/2026-12-26-1810-unreadable-answers
import type { ApiError } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { createApp } from "../../../../app";
import { createFakeLogoReader } from "../../../../integrations/storage";
import { createFakeDb } from "../../../../platform/db";
import { rejectAllTokens } from "../../../../platform/http";
import { createLogger } from "../../../../platform/logger";
import { createFakeErrorReporter } from "../../../../platform/monitoring";
import { makeLogoToken } from "../../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const LOGO = "0193b6a0-7c00-7000-8000-0000000000d1";
const SECRET = "test-email-link-secret-0123456789abcdef";

/** `path` is what files.logo_target answers. */
function setup(path: unknown) {
  const db = createFakeDb((text) => (text.includes("logo_target") ? [{ path }] : []));
  const errorReporter = createFakeErrorReporter();
  const app = createApp({
    logger: createLogger("fatal"),
    errorReporter,
    verifyToken: rejectAllTokens,
    db,
    emailLinks: { secret: SECRET, publicApiUrl: "https://api.example.com" },
    logoReader: createFakeLogoReader(),
  });
  return { app, db, captured: errorReporter.captured };
}

describe("logo link", () => {
  it("Given the logo link page, when the database answers something its repo can't read, then it answers 500 and it is reported once", async () => {
    const { app, captured } = setup(42);

    const response = await app.request(`/logo/${makeLogoToken(SECRET, BUSINESS, LOGO)}`);

    expect(response.status).toBe(500);
    expect(((await response.json()) as ApiError).error.code).toBe("internal_error");
    expect(captured).toHaveLength(1);
  });

  it("Given a bad token, when the logo is asked for, then it answers its own 404, as before", async () => {
    const { app, db, captured } = setup(`${BUSINESS}/${LOGO}`);

    const response = await app.request("/logo/v1.not-a-real-token");

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not found");
    expect(db.calls).toEqual([]);
    expect(captured).toEqual([]);
  });
});
