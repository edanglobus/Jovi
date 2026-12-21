// `pnpm dev:test-owner [email]`: one owner login with a password on the hosted DEV project, so a
// person can try the hosted web before real email (B129) exists. It runs the API's own sign up
// in this process, with the dev secrets read through the person's gcloud login and a fake email
// sender whose code it reads. The password goes only to a file in the home folder, never to the
// screen or a log. Dev only (dev-test-owner-plan.ts). Edan asked for it on 2026-12-21.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { createSessionMinter } from "../src/integrations/auth-session";
import { createFakeEmailSender } from "../src/integrations/email";
import { createLeakedPasswords } from "../src/integrations/leaked-passwords";
import { loadConfig } from "../src/platform/config";
import { createPostgresDb } from "../src/platform/db";
import { rejectAllTokens } from "../src/platform/http";
import { createLogger } from "../src/platform/logger";
import { createNoopErrorReporter } from "../src/platform/monitoring";
import { checkDevTarget, codeIn, DEV, newPassword, SECRETS } from "./dev-test-owner-plan";

const readSecret = (name: string) =>
  execFileSync(
    "gcloud",
    ["secrets", "versions", "access", "latest", `--secret=${name}`, `--project=${DEV.gcpProject}`],
    // gcloud is gcloud.cmd on Windows. Fixed arguments only, so the shell sees no input.
    { encoding: "utf8", shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();

async function main() {
  const email = (process.argv[2] ?? "dev-owner@example.com").trim().toLowerCase();
  const secrets = Object.fromEntries(
    Object.entries(SECRETS).map(([secret, envName]) => [envName, readSecret(secret)]),
  );
  const problem = checkDevTarget({
    gcpProject: DEV.gcpProject,
    databaseUrl: secrets.DATABASE_URL ?? "",
  });
  if (problem) throw new Error(problem);

  const config = loadConfig({
    APP_ENV: "dev",
    TRUSTED_PROXY_COUNT: "0",
    SUPABASE_URL: DEV.supabaseUrl,
    LEAKED_PASSWORDS_PROVIDER: "pwnedpasswords",
    LOG_LEVEL: "fatal",
    ...secrets,
  });
  const logger = createLogger(config.LOG_LEVEL, { service: "dev-test-owner", env: "dev" });
  const errorReporter = createNoopErrorReporter();
  const db = createPostgresDb(config.DATABASE_URL as string, 2);
  const email$ = createFakeEmailSender();
  const app = createApp({
    logger,
    errorReporter,
    verifyToken: rejectAllTokens,
    db,
    email: email$,
    sessionMinter: createSessionMinter(config, { db, logger, errorReporter }),
    leakedPasswords: createLeakedPasswords(config),
    trustedProxyCount: 0,
    limitsHmacSecret: config.LIMITS_HMAC_SECRET,
    reservedNamesHmacSecret: config.RESERVED_NAMES_HMAC_SECRET,
  });
  const post = (path: string, body: unknown) =>
    app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  try {
    const asked = await post("/auth/sign-up/codes", { email });
    if (asked.status !== 202) throw new Error(`Asking a code answered ${asked.status}`);
    const sent = email$.sent.filter((message) => message.to === email).at(-1);
    const code = sent ? codeIn(sent.text) : null;
    // No code: the address already has an account (it got "you already have an account").
    if (!code) throw new Error(`${email} already has an account, or no code was sent`);
    const password = newPassword();
    const made = await post("/auth/sign-up", { email, code, password, name: "Dev Test Owner" });
    if (made.status !== 201) {
      const { error } = (await made.json()) as { error?: { code?: string } };
      throw new Error(`Sign up answered ${made.status} ${error?.code ?? ""}`);
    }
    const file = join(homedir(), "jovi-dev-test-owner.txt");
    writeFileSync(
      file,
      [
        "Jovi DEV test owner (dev only, no real data). Delete this file once saved.",
        "Web: https://jovi-api-ef5wxkjlcq-ue.a.run.app",
        `Email: ${email}`,
        `Password: ${password}`,
        "",
      ].join("\n"),
      { mode: 0o600 },
    );
    console.warn(`Made ${email} on dev. The password is in ${file}`);
  } finally {
    await db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
