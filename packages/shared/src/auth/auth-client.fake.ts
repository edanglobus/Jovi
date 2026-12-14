// In-memory AuthClient for tests. Never shipped: only test files import it.
import { err, ok } from "../errors";
import type { PhoneE164 } from "../phone";
import type { AuthClient, AuthSession } from "./auth-client";

interface FakeOptions {
  /** The code that works. */
  code?: string;
  signedIn?: boolean;
  sendFails?: boolean;
  verifyFails?: boolean;
}

const SESSION: AuthSession = { accessToken: "fake-access-token", userId: "fake-user" };

export function createFakeAuthClient(options: FakeOptions = {}) {
  let session: AuthSession | null = options.signedIn ? SESSION : null;
  const listeners = new Set<(session: AuthSession | null) => void>();
  const sentTo: PhoneE164[] = [];
  const set = (next: AuthSession | null) => {
    session = next;
    for (const listener of listeners) listener(next);
  };

  const client: AuthClient & { sentTo: PhoneE164[] } = {
    sentTo,
    async sendCode(phone) {
      if (options.sendFails) return err("send_failed");
      sentTo.push(phone);
      return ok(null);
    },
    async verifyCode(_phone, code) {
      if (options.verifyFails) return err("verify_failed");
      if (code !== (options.code ?? "123456")) return err("wrong_code");
      set(SESSION);
      return ok(SESSION);
    },
    async getSession() {
      return session;
    },
    onSessionChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async signOut() {
      set(null);
    },
  };
  return client;
}
