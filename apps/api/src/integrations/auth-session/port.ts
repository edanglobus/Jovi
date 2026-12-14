// Session port (ADR 0015): the API checks the SMS code itself, then this turns the person into a
// normal Supabase session. Business code knows only this interface.

/** A Supabase session the app hands to `supabase.auth.setSession`. */
export interface MintedSession {
  accessToken: string;
  refreshToken: string;
  /** When the access token expires, ISO UTC. */
  expiresAt: string;
}

export interface SessionMinter {
  /**
   * The Supabase user with this E.164 phone, made on a first login; the same id on every call.
   * null: the phone belongs to a removed person, who gets no session (spec B42, Out of scope).
   */
  ensurePhoneUser(phone: string): Promise<string | null>;
  /** A session for this user. Fails closed: never a session for an unknown or odd user. */
  mint(userId: string): Promise<MintedSession>;
}
