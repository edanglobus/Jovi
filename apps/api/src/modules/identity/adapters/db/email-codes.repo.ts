// Postgres side of EmailCodeStore (B132): identity.email_codes and identity.email_verify_attempts.
// No caller yet, so every call runs as the system (db.asSystem). Limits are exact across all API
// instances: the send functions take one transaction-scoped advisory lock before they count.
import { z } from "zod";
import type { Db, Query } from "../../../../platform/db";
import type {
  EmailCodeRow,
  EmailCodeStore,
  EmailSendTx,
  EmailVerifyTx,
} from "../../application/ports";

const time = z.union([z.date(), z.string()]).transform((value) => new Date(value));
const count = z.union([z.number(), z.string()]).transform(Number);

const codeRow = z
  .object({
    id: z.string(),
    purpose: z.enum(["sign_up", "password_reset", "email_change", "account_delete"]),
    user_id: z.string().nullable(),
    address_hmac: z.string(),
    ip_hmac: z.string(),
    code_hmac: z.string().nullable(),
    wrong_tries: count,
    created_at: time,
    expires_at: time,
    used_at: time.nullable(),
    replaced_at: time.nullable(),
  })
  .transform(
    (r): EmailCodeRow => ({
      id: r.id,
      purpose: r.purpose,
      addressHmac: r.address_hmac,
      ipHmac: r.ip_hmac,
      codeHmac: r.code_hmac,
      wrongTries: r.wrong_tries,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
      usedAt: r.used_at,
      replacedAt: r.replaced_at,
      userId: r.user_id,
    }),
  );

const countsRow = z.object({
  by_ip: count,
  by_address: count,
  today: count,
  last_to_address_at: time.nullable(),
});

const iso = (date: Date) => date.toISOString();

// Only definer functions: jovi_api has no table access (ADR 0014).
function sendTx(query: Query): EmailSendTx {
  return {
    deleteOld: async (before) => {
      await query("select identity.email_delete_old($1::timestamptz)", [iso(before)]);
    },
    counts: async ({ purpose, addressHmac, ipHmac, hourAgo, dayStart }) => {
      const [row] = await query(
        `select by_ip, by_address, today, last_to_address_at
           from identity.email_send_counts($1, $2, $3, $4::timestamptz, $5::timestamptz)`,
        [purpose, addressHmac, ipHmac, iso(hourAgo), iso(dayStart)],
      );
      const counts = countsRow.parse(
        row ?? { by_ip: 0, by_address: 0, today: 0, last_to_address_at: null },
      );
      return {
        byIp: counts.by_ip,
        byAddress: counts.by_address,
        today: counts.today,
        lastToAddressAt: counts.last_to_address_at,
      };
    },
    add: async (code) => {
      await query(
        `select identity.email_add_code($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7::uuid)`,
        [
          code.purpose,
          code.addressHmac,
          code.ipHmac,
          code.codeHmac,
          iso(code.createdAt),
          iso(code.expiresAt),
          code.userId ?? null,
        ],
      );
    },
  };
}

/** Also run by account.repo.ts, inside the delete's own transaction (B391). */
export function verifyTx(
  query: Query,
  purpose: string,
  addressHmac: string,
  userId: string | null,
): EmailVerifyTx {
  return {
    newest: async () => {
      // Locked until the transaction ends, so two right tries can't both claim the code.
      const [row] = await query(
        `select id, purpose, address_hmac, ip_hmac, code_hmac, wrong_tries, created_at,
                expires_at, used_at, replaced_at, user_id
           from identity.email_newest_code($1, $2, $3::uuid)`,
        [purpose, addressHmac, userId],
      );
      return row ? codeRow.parse(row) : null;
    },
    addWrongTry: async (id) => {
      await query("select identity.email_add_wrong_try($1)", [id]);
    },
    markUsed: async (id, at) => {
      await query("select identity.email_mark_used($1, $2::timestamptz)", [id, iso(at)]);
    },
  };
}

export function createEmailCodesRepo(db: Db): EmailCodeStore {
  return {
    send: (work) => db.asSystem((query) => work(sendTx(query))),
    verify: (purpose, addressHmac, work, userId) =>
      db.asSystem((query) => work(verifyTx(query, purpose, addressHmac, userId ?? null))),
    release: async (id, usedAt) => {
      await db.asSystem((query) =>
        query("select identity.email_release_code($1, $2::timestamptz)", [id, iso(usedAt)]),
      );
    },
    tryVerifyCall: (ipHmac, now, since, limit) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ allowed: boolean }>(
          `select identity.email_try_verify_call($1, $2::timestamptz, $3::timestamptz, $4)
                    as allowed`,
          [ipHmac, iso(now), iso(since), limit],
        );
        return row?.allowed === true;
      }),
  };
}
