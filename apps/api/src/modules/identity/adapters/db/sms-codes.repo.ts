// Postgres side of SmsCodeStore: identity.sms_codes and identity.sms_verify_attempts (B42), and
// the login log audit.login_events (B229).
// No caller yet, so every call runs as the system (db.asSystem). Limits are exact across all API
// instances: the send functions take one transaction-scoped advisory lock before they count.
import { z } from "zod";
import type { Db, Query } from "../../../../platform/db";
import type { SmsCodeRow, SmsCodeStore, SmsSendTx, SmsVerifyTx } from "../../application/ports";

const time = z.union([z.date(), z.string()]).transform((value) => new Date(value));
const count = z.union([z.number(), z.string()]).transform(Number);

const codeRow = z
  .object({
    id: z.string(),
    phone_hmac: z.string(),
    ip_hmac: z.string(),
    code_hmac: z.string(),
    wrong_tries: count,
    created_at: time,
    expires_at: time,
    used_at: time.nullable(),
    replaced_at: time.nullable(),
  })
  .transform(
    (r): SmsCodeRow => ({
      id: r.id,
      phoneHmac: r.phone_hmac,
      ipHmac: r.ip_hmac,
      codeHmac: r.code_hmac,
      wrongTries: r.wrong_tries,
      createdAt: r.created_at,
      expiresAt: r.expires_at,
      usedAt: r.used_at,
      replacedAt: r.replaced_at,
    }),
  );

const countsRow = z.object({
  by_ip: count,
  by_phone: count,
  today: count,
  last_to_phone_at: time.nullable(),
});

const iso = (date: Date) => date.toISOString();

// Only definer functions: jovi_api has no table access (ADR 0014). Every send function takes
// the one send advisory lock first, held until the transaction ends.
function sendTx(query: Query): SmsSendTx {
  return {
    deleteOld: async (before) => {
      await query("select identity.sms_delete_old($1::timestamptz)", [iso(before)]);
    },
    counts: async ({ phoneHmac, ipHmac, hourAgo, dayStart }) => {
      const [row] = await query(
        `select by_ip, by_phone, today, last_to_phone_at
           from identity.sms_send_counts($1, $2, $3::timestamptz, $4::timestamptz)`,
        [phoneHmac, ipHmac, iso(hourAgo), iso(dayStart)],
      );
      const counts = countsRow.parse(
        row ?? { by_ip: 0, by_phone: 0, today: 0, last_to_phone_at: null },
      );
      return {
        byIp: counts.by_ip,
        byPhone: counts.by_phone,
        today: counts.today,
        lastToPhoneAt: counts.last_to_phone_at,
      };
    },
    add: async (code) => {
      // Also marks the phone's earlier open codes replaced: only the newest code works.
      await query("select identity.sms_add_code($1, $2, $3, $4::timestamptz, $5::timestamptz)", [
        code.phoneHmac,
        code.ipHmac,
        code.codeHmac,
        iso(code.createdAt),
        iso(code.expiresAt),
      ]);
    },
  };
}

function verifyTx(query: Query, phoneHmac: string): SmsVerifyTx {
  return {
    newest: async () => {
      // Locked until the transaction ends, so two right tries can't both claim the code.
      const [row] = await query(
        `select id, phone_hmac, ip_hmac, code_hmac, wrong_tries, created_at, expires_at, used_at,
                replaced_at
           from identity.sms_newest_code($1)`,
        [phoneHmac],
      );
      return row ? codeRow.parse(row) : null;
    },
    addWrongTry: async (id) => {
      await query("select identity.sms_add_wrong_try($1)", [id]);
    },
    markUsed: async (id, at) => {
      await query("select identity.sms_mark_used($1, $2::timestamptz)", [id, iso(at)]);
    },
  };
}

export function createSmsCodesRepo(db: Db): SmsCodeStore {
  return {
    send: (work) => db.asSystem((query) => work(sendTx(query))),
    verify: (phoneHmac, work) => db.asSystem((query) => work(verifyTx(query, phoneHmac))),
    release: async (id, usedAt) => {
      await db.asSystem((query) =>
        query("select identity.sms_release_code($1, $2::timestamptz)", [id, iso(usedAt)]),
      );
    },
    tryVerifyCall: (ipHmac, now, since, limit) =>
      db.asSystem(async (query) => {
        // The function locks per address, so its count is exact too.
        const [row] = await query<{ allowed: boolean }>(
          `select identity.sms_try_verify_call($1, $2::timestamptz, $3::timestamptz, $4)
                    as allowed`,
          [ipHmac, iso(now), iso(since), limit],
        );
        return row?.allowed === true;
      }),
    // B262: the database decides whether the device is new and writes the person's notice.
    recordLogin: async (userId, method, deviceHmac) => {
      await db.asSystem((query) =>
        query("select audit.record_login($1, $2, $3::text)", [userId, method, deviceHmac]),
      );
    },
  };
}
