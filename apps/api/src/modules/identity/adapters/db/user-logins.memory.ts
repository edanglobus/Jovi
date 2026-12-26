// In-memory UserLoginStore for tests and local dev with no database (B132, B37). Sessions and
// audit rows live in Postgres only: here a change keeps every session.
import type { LoginMethod, NewAccount, UserLoginStore } from "../../application/ports";

export interface UserLoginRow {
  userId: string;
  email: string;
  passwordHash: string | null;
  /** Lower case, or null (B37). */
  username?: string | null;
  /** A removed person (identity.users.deleted_at): no login, but the email stays theirs. */
  removed?: boolean;
}

/** A login row; the device HMAC only when the log in sent a device id (B281). */
export interface MethodRow {
  userId: string;
  method: Exclude<LoginMethod, "sms_code">;
  deviceHmac?: string;
}

export interface MemoryAccount extends Omit<NewAccount, "passwordHash" | "email"> {
  email: string;
}

/**
 * Starts with these logins (no password yet); `accounts` keeps the people sign up made,
 * `reserved` the HMAC of every username ever saved, with the person who saved it.
 */
export function createMemoryUserLoginStore(
  start: { userId: string; email: string; removed?: boolean }[],
): UserLoginStore & {
  logins: UserLoginRow[];
  accounts: MemoryAccount[];
  reserved: { nameHmac: string; userId: string }[];
  methods: MethodRow[];
} {
  const logins: UserLoginRow[] = start.map((row) => ({ ...row, passwordHash: null }));
  const accounts: MemoryAccount[] = [];
  const reserved: { nameHmac: string; userId: string }[] = [];
  const methods: MethodRow[] = [];
  const live = (userId: string) => logins.find((row) => row.userId === userId && !row.removed);
  return {
    logins,
    accounts,
    reserved,
    methods,
    userIdByEmail: async (email) =>
      logins.find((row) => row.email === email && !row.removed)?.userId ?? null,
    emailTaken: async (email) => logins.some((row) => row.email === email),
    createAccount: async ({ passwordHash, ...account }) => {
      if (logins.some((row) => row.email === account.email || row.userId === account.userId)) {
        return "taken";
      }
      logins.push({ userId: account.userId, email: account.email, passwordHash });
      accounts.push(account);
      methods.push({ userId: account.userId, method: "sign_up" });
      return "created";
    },
    savePassword: async (userId, passwordHash, _nameHmacs, deviceHmac) => {
      const row = logins.find((login) => login.userId === userId);
      if (!row) return false;
      row.passwordHash = passwordHash;
      methods.push(
        deviceHmac === null
          ? { userId, method: "password_reset" }
          : { userId, method: "password_reset", deviceHmac },
      );
      return true;
    },
    userIdByUsername: async (username) =>
      logins.find((row) => row.username === username && !row.removed)?.userId ?? null,
    loginOf: async (userId) => {
      const row = live(userId);
      return row
        ? { email: row.email, username: row.username ?? null, passwordHash: row.passwordHash }
        : null;
    },
    nameOf: async (userId) => {
      if (logins.some((login) => login.userId === userId && login.removed)) return null;
      return accounts.find((account) => account.userId === userId)?.name.trim() || null;
    },
    phoneOf: async (userId) => accounts.find((account) => account.userId === userId)?.phone ?? null,
    saveUsername: async (userId, username, reservedHmac) => {
      const row = live(userId);
      if (!row) return "gone";
      if (row.username === username) return "saved";
      // Someone else has or had it; the person's own old name can be taken back.
      const held = reserved.find((name) => name.nameHmac === reservedHmac);
      if (held && held.userId !== userId) return "taken";
      if (logins.some((login) => login.username === username)) return "taken";
      if (!held) reserved.push({ nameHmac: reservedHmac, userId });
      row.username = username;
      return "saved";
    },
    changePassword: async (userId, passwordHash) => {
      const row = live(userId);
      if (!row) return false;
      row.passwordHash = passwordHash;
      return true;
    },
    changeEmail: async (userId, email) => {
      const row = live(userId);
      if (!row) return { outcome: "gone" };
      if (logins.some((login) => login.email === email && login.userId !== userId)) {
        return { outcome: "taken" };
      }
      const oldEmail = row.email;
      row.email = email;
      return { outcome: "saved", oldEmail };
    },
    recordLogin: async (userId) => {
      methods.push({ userId, method: "password" });
    },
  };
}
