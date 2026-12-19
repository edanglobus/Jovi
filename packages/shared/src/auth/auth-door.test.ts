// Spec: agent-os/specs/2026-12-14-2205-web-login (Shared sign-in logic). ADR 0016: logic that
// both apps need lives here once, behind the @jovi/shared door.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as shared from "../index";
import { type AuthClient, canUseOwnerWeb, type PhoneE164, unconfiguredAuthClient } from "../index";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url));
const mobileSrc = join(repoRoot, "apps/mobile/src");
const movedFiles = ["auth-client.ts", "login.ts", "session.ts", "claims.ts"];

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

describe("shared sign-in logic", () => {
  it("Given `@jovi/shared`, then it exports createSessionStore, businessesFromToken, requestCode, typeCode, secondsUntilResend, resendText, formatUsPhone, welcomeWays, unconfiguredAuthClient and the AuthClient type, and the phone app imports them from there (no second copy in apps/mobile)", () => {
    const names = [
      "createSessionStore",
      "businessesFromToken",
      "requestCode",
      "typeCode",
      "secondsUntilResend",
      "resendText",
      "formatUsPhone",
      "welcomeWays",
      "canUseOwnerWeb",
    ];

    const missing = names.filter(
      (name) => typeof (shared as Record<string, unknown>)[name] !== "function",
    );
    const copies = movedFiles
      .map((file) => join(mobileSrc, "features/auth", file))
      .filter((path) => existsSync(path))
      .map((path) => relative(repoRoot, path));
    const deepImports = filesUnder(mobileSrc)
      .filter((file) => /\.tsx?$/.test(file))
      .filter((file) =>
        /from "\.{1,2}\/(?:[\w-]+\/)*(login|session|claims|auth-client)"/.test(
          readFileSync(file, "utf8"),
        ),
      )
      .map((file) => relative(repoRoot, file));

    expect(missing).toEqual([]);
    expect(typeof (shared as Record<string, unknown>).unconfiguredAuthClient).toBe("object");
    expect(copies).toEqual([]);
    expect(deepImports).toEqual([]);
  });

  it("Given no Supabase in config, when unconfiguredAuthClient is asked for a code or a session, then it fails closed and nobody is signed in", async () => {
    const auth: AuthClient = unconfiguredAuthClient;
    const phone = "+15552140198" as PhoneE164;

    const sent = await auth.sendCode(phone);
    const verified = await auth.verifyCode(phone, "482917");
    const session = await auth.getSession();

    expect(sent).toEqual({ ok: false, error: "send_failed" });
    expect(verified).toEqual({ ok: false, error: "verify_failed" });
    expect(session).toBeNull();
  });
});

describe("canUseOwnerWeb", () => {
  it("Given a token whose businesses claim gives job.view_all in any business, when canUseOwnerWeb reads it, then it is true", () => {
    const businesses = { [A]: ["job.create"], [B]: ["job.create", "job.view_all"] } as const;

    const allowed = canUseOwnerWeb(businesses);

    expect(allowed).toBe(true);
  });

  it("Given a token with only tech actions, no business, or a claim that can't be read, when canUseOwnerWeb reads it, then it is false", () => {
    const techOnly = { [A]: ["job.create"] } as const;

    const results = [
      canUseOwnerWeb(techOnly),
      canUseOwnerWeb({}),
      canUseOwnerWeb(shared.businessesFromToken("not-a-token")),
    ];

    expect(results).toEqual([false, false, false]);
  });
});
