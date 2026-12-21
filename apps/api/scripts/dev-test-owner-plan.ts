// Guard and helpers for `pnpm dev:test-owner` (dev-test-owner.ts): one test owner with a password
// on the hosted DEV project only, made through the API's own sign up (Edan, 2026-12-21).
import { randomBytes } from "node:crypto";

/** The only project this may touch: dev (infra/terraform/envs/dev.tfvars, GCP jovi-dev-q4k5). */
export const DEV = {
  gcpProject: "jovi-dev-q4k5",
  supabaseUrl: "https://qbbfltwnejburxhmteck.supabase.co",
  supabaseRef: "qbbfltwnejburxhmteck",
} as const;

/** Secret Manager secret -> API env name, read with the person's own gcloud login. */
export const SECRETS = {
  "database-url": "DATABASE_URL",
  "supabase-secret-key": "SUPABASE_SECRET_KEY",
  "limits-hmac-secret": "LIMITS_HMAC_SECRET",
  "reserved-names-hmac-secret": "RESERVED_NAMES_HMAC_SECRET",
} as const;

/** Why this must not run against these settings, or null. Only the dev project passes. */
export function checkDevTarget(target: { gcpProject: string; databaseUrl: string }): string | null {
  if (target.gcpProject !== DEV.gcpProject) return `Only the dev project ${DEV.gcpProject}`;
  // The pooler user is postgres.<ref> or jovi_api.<ref>: the database must be dev's too.
  let user = "";
  try {
    user = decodeURIComponent(new URL(target.databaseUrl).username);
  } catch {
    return "database-url is not a url";
  }
  if (!user.endsWith(`.${DEV.supabaseRef}`)) return "database-url is not the dev project's";
  return null;
}

/** The 6-digit code in the sign up email the fake sender kept, or null. */
export function codeIn(text: string): string | null {
  return text.match(/\b(\d{6})\b/)?.[1] ?? null;
}

/** A random 20-character password (letters and digits), never shown in chat or logs. */
export function newPassword(): string {
  const letters = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...randomBytes(20)].map((byte) => letters[byte % letters.length]).join("");
}
