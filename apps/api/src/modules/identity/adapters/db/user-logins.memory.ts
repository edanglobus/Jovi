// In-memory UserLoginStore for tests and local dev with no database (B132).
import type { NewAccount, UserLoginStore } from "../../application/ports";

export interface UserLoginRow {
  userId: string;
  email: string;
  passwordHash: string | null;
  /** A removed person (identity.users.deleted_at): no login, but the email stays theirs. */
  removed?: boolean;
}

export interface MemoryAccount extends Omit<NewAccount, "passwordHash" | "email"> {
  email: string;
}

/** Starts with these logins (no password yet); `accounts` keeps the people sign up made. */
export function createMemoryUserLoginStore(
  start: { userId: string; email: string; removed?: boolean }[],
): UserLoginStore & {
  logins: UserLoginRow[];
  accounts: MemoryAccount[];
  methods: { userId: string; method: "sign_up" | "password_reset" }[];
} {
  const logins: UserLoginRow[] = start.map((row) => ({ ...row, passwordHash: null }));
  const accounts: MemoryAccount[] = [];
  const methods: { userId: string; method: "sign_up" | "password_reset" }[] = [];
  return {
    logins,
    accounts,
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
    savePassword: async (userId, passwordHash) => {
      const row = logins.find((login) => login.userId === userId);
      if (!row) return false;
      row.passwordHash = passwordHash;
      methods.push({ userId, method: "password_reset" });
      return true;
    },
  };
}
