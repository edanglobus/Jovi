// `pnpm local:seed`: demo business, owner and tech on the LOCAL Supabase only, so a person can
// log in on their own computer and create a job. People log in through GoTrue with the test codes
// in supabase/config.jsonc; the business, job types and tech join through the same database
// functions as the API (as jovi_api, with the caller's claims). Safe to run again.
import { createHash } from "node:crypto";
import { tradePacks } from "@jovi/shared";
import postgres from "postgres";
import { checkLocalTarget, demo } from "./seed-local-plan";

type Sql = postgres.Sql;

async function logIn(supabaseUrl: string, key: string, phone: string): Promise<string> {
  const call = async (path: string, body: object) => {
    const response = await fetch(`${supabaseUrl}/auth/v1/${path}`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`Log in ${path} for ${phone}: ${response.status}`);
    return (await response.json()) as { user?: { id: string } };
  };
  await call("otp", { phone });
  const answer = await call("verify", { phone, token: demo.code, type: "sms" });
  if (!answer.user?.id) throw new Error(`Log in for ${phone} gave no user`);
  return answer.user.id;
}

/** Runs one call as the API does: role jovi_api, the caller's claims, one transaction. */
const asCaller = <T>(sql: Sql, userId: string, work: (tx: postgres.TransactionSql) => Promise<T>) =>
  sql.begin(async (tx) => {
    await tx.unsafe("set local role jovi_api");
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: "authenticated" })}, true)`;
    return work(tx);
  }) as Promise<T>;

const outcome = (row: { answer: { outcome: string } } | undefined) => row?.answer.outcome;

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL ?? "";
  const databaseUrl = process.env.DATABASE_URL ?? "";
  const key =
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  const problem = checkLocalTarget({ supabaseUrl, databaseUrl, key });
  if (problem) throw new Error(problem);

  const ownerId = await logIn(supabaseUrl, key as string, demo.owner.phone);
  const techId = await logIn(supabaseUrl, key as string, demo.tech.phone);
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
  try {
    const business = await asCaller(sql, ownerId, async (tx) => {
      const [row] =
        await tx`select identity.create_business(${demo.business.id}, ${demo.business.name},
        ${demo.business.timeZone}, ${demo.business.techPercent}::smallint) as answer`;
      return outcome(row as never);
    });
    if (business !== "created" && business !== "existing") {
      throw new Error(`Create business answered ${business}`);
    }
    const pack = tradePacks.locksmith;
    const types = pack.jobTypes.map((type) => ({
      key: type.key,
      name: type.name,
      icon: type.icon,
      duration_minutes: type.durationMinutes,
      price_min_cents: type.priceMinCents,
      price_max_cents: type.priceMaxCents,
      fields: type.fields,
    }));
    await asCaller(
      sql,
      ownerId,
      (tx) =>
        tx`select jobs.load_trade_pack(${demo.business.id}, ${pack.key}, ${JSON.stringify(types)}::text::jsonb)`,
    );
    // A fresh token per run: only its hash is saved, like a real invite link.
    const token = `local-seed-${Date.now()}`;
    const hash = createHash("sha256").update(token).digest("hex");
    const invite = await asCaller(sql, ownerId, async (tx) => {
      const [row] = await tx`select identity.create_invite(${demo.business.id}, ${demo.tech.phone},
        ${demo.tech.name}, null, decode(${hash}, 'hex')) as answer`;
      return outcome(row as never);
    });
    if (invite === "created") {
      const joined = await asCaller(sql, techId, async (tx) => {
        const [row] = await tx`select identity.join_invite(decode(${hash}, 'hex')) as answer`;
        return outcome(row as never);
      });
      if (joined !== "joined") throw new Error(`Join answered ${joined}`);
    } else if (invite !== "already_member") {
      throw new Error(`Invite answered ${invite}`);
    }
    // The owner's display name: onboarding has no name step yet. Local database owner only.
    await sql`update identity.users set name = ${demo.owner.name} where id = ${ownerId} and name is null`;
  } finally {
    await sql.end({ timeout: 5 });
  }
  console.warn(
    [
      `Demo business "${demo.business.name}" is ready.`,
      `Owner: ${demo.owner.phone}, tech: ${demo.tech.phone}, code ${demo.code} for both.`,
    ].join("\n"),
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
