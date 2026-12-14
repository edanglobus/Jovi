// The app's door to sign-in (login spec). Screens and hooks talk to this port; the Supabase
// adapter is the only file that knows the vendor, and tests use the fake.
import type { PhoneE164, Result } from "@jovi/shared";

export interface AuthSession {
  accessToken: string;
  userId: string;
}

export interface AuthClient {
  /** Asks for a sign-in SMS code. */
  sendCode(phone: PhoneE164): Promise<Result<null, "send_failed">>;
  /** Checks the code; on success the session is saved and listeners hear it. */
  verifyCode(
    phone: PhoneE164,
    code: string,
  ): Promise<Result<AuthSession, "wrong_code" | "verify_failed">>;
  /** The saved session (refreshed if needed), or null. */
  getSession(): Promise<AuthSession | null>;
  /** Called on every sign-in, refresh and sign-out. Returns a stop function. */
  onSessionChange(listener: (session: AuthSession | null) => void): () => void;
  signOut(): Promise<void>;
}
