// In-memory LoginAttemptStore for tests and local dev with no database (B37). Synchronous inside,
// so two takes can't both pass a full name, like the Postgres advisory lock.
import { randomUUID } from "node:crypto";
import type { LoginAttemptStore } from "../../application/ports";

export interface LoginAttemptRow {
  id: string;
  /** One try for several names shares it: the IP cap counts tries, like Postgres. */
  tryId: string;
  nameHmac: string;
  ipHmac: string;
  at: Date;
}

export function createMemoryLoginAttemptStore(): LoginAttemptStore & {
  attempts: LoginAttemptRow[];
} {
  const attempts: LoginAttemptRow[] = [];
  const drop = (gone: (row: LoginAttemptRow) => boolean) =>
    attempts.splice(0, attempts.length, ...attempts.filter((row) => !gone(row)));
  return {
    attempts,
    take: async ({ nameHmacs, ipHmac, at, since, nameLimit, ipLimit }) => {
      const recent = attempts.filter((row) => row.at.getTime() > since.getTime());
      const ipTries = new Set(
        recent.filter((row) => row.ipHmac === ipHmac).map((row) => row.tryId),
      );
      if (ipTries.size >= ipLimit) {
        return { outcome: "ip_limited" };
      }
      const full = nameHmacs.some(
        (name) => recent.filter((row) => row.nameHmac === name).length >= nameLimit,
      );
      if (full) return { outcome: "locked" };
      const tryId = randomUUID();
      const taken = nameHmacs.map((nameHmac) => ({
        id: randomUUID(),
        tryId,
        nameHmac,
        ipHmac,
        at,
      }));
      attempts.push(...taken);
      return { outcome: "taken", ids: taken.map((row) => row.id) };
    },
    forget: async (ids) => {
      drop((row) => ids.includes(row.id));
    },
    clear: async (nameHmacs) => {
      drop((row) => nameHmacs.includes(row.nameHmac));
    },
  };
}
