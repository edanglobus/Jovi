// Session port (ADR 0015): the API checks the SMS code itself, then this turns the person into a
// normal Supabase session. Business code knows only this interface.

/** A Supabase session the app hands to `supabase.auth.setSession`. */
export interface MintedSession {
  accessToken: string;
  refreshToken: string;
  /** When the access token expires, ISO UTC. */
  expiresAt: string;
}

/** A rotated session: the new token pair, and whose session it is (read from the new access token). */
export interface RefreshedSession {
  session: MintedSession;
  userId: string;
  sessionId: string;
}

export interface SessionMinter {
  /**
   * The Supabase user with this E.164 phone, made on a first login; the same id on every call.
   * null: the phone belongs to a removed person, who gets no session (spec B42, Out of scope).
   */
  ensurePhoneUser(phone: string): Promise<string | null>;
  /**
   * A new Supabase user for an email sign up (B132): only a placeholder email, confirmed, no
   * phone and no password. The login email and hash stay in identity.user_logins.
   */
  ensureEmailUser(): Promise<string>;
  /**
   * A session for this user. Fails closed: never a session for an unknown or odd user. Its error
   * has `sessionMayExist: true` once the request that issues the session was sent (B150).
   */
  mint(userId: string): Promise<MintedSession>;
  /**
   * Deletes a Supabase user and with it every session (B132): a sign up that made the user but
   * saved no account. Already gone is done too.
   */
  removeUser(userId: string): Promise<void>;
  /**
   * Rotates a refresh token (B118): the sent one is used up. "ended" when Supabase refuses it
   * (unknown, used, revoked, past `not_after`); throws unavailable when Auth can't be reached.
   */
  refresh(refreshToken: string): Promise<RefreshedSession | "ended">;
  /** Ends this access token's session only (`logout?scope=local`); already gone is done too. */
  logOut(accessToken: string): Promise<void>;
}
