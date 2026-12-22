// In-memory EmailCodeStore for tests and local dev with no database (B132). One piece of work at
// a time, like the Postgres lock, and a throw undoes every change, like a rollback.
import { randomUUID } from "node:crypto";
import type {
  EmailCodeRow,
  EmailCodeStore,
  EmailSendTx,
  EmailVerifyTx,
} from "../../application/ports";

export interface EmailVerifyAttemptRow {
  ipHmac: string;
  at: Date;
}

export function createMemoryEmailCodeStore(): EmailCodeStore & {
  codes: EmailCodeRow[];
  verifyAttempts: EmailVerifyAttemptRow[];
} {
  const codes: EmailCodeRow[] = [];
  const verifyAttempts: EmailVerifyAttemptRow[] = [];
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

  const sendTx: EmailSendTx = {
    deleteOld: async (before) => {
      keep(codes, (row) => ms(row.createdAt) >= ms(before));
      keep(verifyAttempts, (row) => ms(row.at) >= ms(before));
    },
    counts: async ({ purpose, addressHmac, ipHmac, hourAgo, dayStart }) => {
      const toAddress = codes.filter(
        (row) => row.addressHmac === addressHmac && row.purpose === purpose,
      );
      const inHour = (row: EmailCodeRow) => ms(row.createdAt) > ms(hourAgo);
      const last = Math.max(...toAddress.map((row) => ms(row.createdAt)));
      return {
        byIp: codes.filter((row) => row.ipHmac === ipHmac && inHour(row)).length,
        byAddress: toAddress.filter(inHour).length,
        today: codes.filter((row) => ms(row.createdAt) >= ms(dayStart)).length,
        lastToAddressAt: toAddress.length ? new Date(last) : null,
      };
    },
    add: async (code) => {
      for (const row of codes) {
        if (
          row.addressHmac === code.addressHmac &&
          row.purpose === code.purpose &&
          (row.userId ?? null) === (code.userId ?? null) &&
          !row.usedAt &&
          !row.replacedAt
        ) {
          row.replacedAt = code.createdAt;
        }
      }
      codes.push({ id: randomUUID(), wrongTries: 0, usedAt: null, replacedAt: null, ...code });
    },
  };

  return {
    codes,
    verifyAttempts,
    send: (work) => alone(() => work(sendTx)),
    verify: (purpose, addressHmac, work, userId) => {
      const tx: EmailVerifyTx = {
        newest: async () =>
          codes
            .filter(
              (row) =>
                row.addressHmac === addressHmac &&
                row.purpose === purpose &&
                (row.userId ?? null) === (userId ?? null),
            )
            .reduce<EmailCodeRow | null>(
              (newest, row) =>
                !newest || ms(row.createdAt) >= ms(newest.createdAt) ? row : newest,
              null,
            ),
        addWrongTry: async (id) => {
          const row = byId(id);
          if (row && row.wrongTries < 5) row.wrongTries += 1;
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
  };
}
