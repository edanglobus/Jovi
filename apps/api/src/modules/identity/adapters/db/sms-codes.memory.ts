// In-memory SmsCodeStore for tests and local dev with no database. One piece of work at a time,
// like the Postgres lock, and a throw undoes every change, like a rollback.
import { randomUUID } from "node:crypto";
import type {
  LoginMethod,
  SmsCodeRow,
  SmsCodeStore,
  SmsSendTx,
  SmsVerifyTx,
} from "../../application/ports";

export interface SmsVerifyAttemptRow {
  ipHmac: string;
  at: Date;
}

export interface LoginRow {
  userId: string;
  method: LoginMethod;
  /** B262: only when the app sent a device id. */
  deviceHmac?: string;
}

export function createMemorySmsCodeStore(): SmsCodeStore & {
  codes: SmsCodeRow[];
  verifyAttempts: SmsVerifyAttemptRow[];
  logins: LoginRow[];
} {
  const codes: SmsCodeRow[] = [];
  const verifyAttempts: SmsVerifyAttemptRow[] = [];
  const logins: LoginRow[] = [];
  let tail: Promise<unknown> = Promise.resolve();

  const alone = <T>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(async () => {
      const before = codes.map((row) => ({ ...row }));
      try {
        return await work();
      } catch (error) {
        codes.splice(0, codes.length, ...before);
        throw error;
      }
    });
    tail = run.catch(() => undefined);
    return run;
  };
  const keep = <T>(rows: T[], wanted: (row: T) => boolean) =>
    rows.splice(0, rows.length, ...rows.filter(wanted));
  const byId = (id: string) => codes.find((row) => row.id === id);
  const ms = (date: Date) => date.getTime();

  const sendTx: SmsSendTx = {
    deleteOld: async (before) => {
      keep(codes, (row) => ms(row.createdAt) >= ms(before));
      keep(verifyAttempts, (row) => ms(row.at) >= ms(before));
    },
    counts: async ({ phoneHmac, ipHmac, hourAgo, dayStart }) => {
      const toPhone = codes.filter((row) => row.phoneHmac === phoneHmac);
      const inHour = (row: SmsCodeRow) => ms(row.createdAt) > ms(hourAgo);
      const last = Math.max(...toPhone.map((row) => ms(row.createdAt)));
      return {
        byIp: codes.filter((row) => row.ipHmac === ipHmac && inHour(row)).length,
        byPhone: toPhone.filter(inHour).length,
        today: codes.filter((row) => ms(row.createdAt) >= ms(dayStart)).length,
        lastToPhoneAt: toPhone.length ? new Date(last) : null,
      };
    },
    add: async (code) => {
      for (const row of codes) {
        if (row.phoneHmac === code.phoneHmac && !row.usedAt && !row.replacedAt) {
          row.replacedAt = code.createdAt;
        }
      }
      codes.push({ id: randomUUID(), wrongTries: 0, usedAt: null, replacedAt: null, ...code });
    },
  };

  return {
    codes,
    verifyAttempts,
    logins,
    send: (work) => alone(() => work(sendTx)),
    verify: (phoneHmac, work) => {
      const tx: SmsVerifyTx = {
        newest: async () =>
          codes
            .filter((row) => row.phoneHmac === phoneHmac)
            .reduce<SmsCodeRow | null>(
              (newest, row) =>
                !newest || ms(row.createdAt) >= ms(newest.createdAt) ? row : newest,
              null,
            ),
        addWrongTry: async (id) => {
          const row = byId(id);
          if (row) row.wrongTries += 1;
        },
        markUsed: async (id, at) => {
          const row = byId(id);
          if (row) row.usedAt = at;
        },
      };
      return alone(() => work(tx));
    },
    release: (id, usedAt) =>
      alone(async () => {
        const row = byId(id);
        if (row && row.usedAt?.getTime() === usedAt.getTime()) row.usedAt = null;
      }),
    tryVerifyCall: (ipHmac, now, since, limit) =>
      alone(async () => {
        const seen = verifyAttempts.filter(
          (row) => row.ipHmac === ipHmac && ms(row.at) > ms(since),
        ).length;
        if (seen >= limit) return false;
        verifyAttempts.push({ ipHmac, at: now });
        return true;
      }),
    recordLogin: async (userId, method, deviceHmac) => {
      logins.push(deviceHmac === null ? { userId, method } : { userId, method, deviceHmac });
    },
  };
}
