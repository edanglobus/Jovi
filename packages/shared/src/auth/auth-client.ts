// The apps' door to sign-in (login spec). Screens and hooks talk to this port; each app's
// Supabase adapter is the only file that knows the vendor, and tests use the fake.
import { err, type Result } from "../errors";
import type { PhoneE164 } from "../phone";

export interface AuthSession {
  accessToken: string;
  userId: string;
}

/** How a log in is kept. `remember`: the web's "Stay logged in for 30 days" box (B118). */
export interface VerifyOptions {
  remember?: boolean;
}

export interface AuthClient {
  /** Asks for a sign-in SMS code. */
  sendCode(phone: PhoneE164): Promise<Result<null, "send_failed">>;
  /** Checks the code; on success the session is saved and listeners hear it. */
  verifyCode(
    phone: PhoneE164,
    code: string,
    options?: VerifyOptions,
  ): Promise<Result<AuthSession, "wrong_code" | "verify_failed">>;
  /** The saved session (refreshed if needed), or null. */
  getSession(): Promise<AuthSession | null>;
  /**
   * What this device holds, with no call to anyone: its token may be too old to use. The app opens with it, so
   * a slow line or no network never shows log in to someone who is logged in. Not there: the app waits for `getSession`.
   * Null only when nothing is held; it rejects when the device can't be read.
   */
  heldSession?(): Promise<AuthSession | null>;
  /** Called on every sign-in, refresh and sign-out. Returns a stop function. */
  onSessionChange(listener: (session: AuthSession | null) => void): () => void;
  signOut(): Promise<void>;
}

/** No Supabase in config: every sign-in fails closed and nobody is signed in. */
export const unconfiguredAuthClient: AuthClient = {
  sendCode: async () => err("send_failed"),
  verifyCode: async () => err("verify_failed"),
  getSession: async () => null,
  onSessionChange: () => () => undefined,
  signOut: async () => undefined,
};
