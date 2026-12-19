// Leaked-passwords port (B132, login spec): is this password on a public breach list? Business
// code knows only this interface. A failed lookup throws: callers fail closed.
export interface LeakedPasswords {
  isLeaked(password: string): Promise<boolean>;
}

/**
 * The lookup could not answer. Only the status or the failed call's error name (like
 * `TimeoutError`), never the password, any part of its hash or the fetch error itself.
 */
export class LeakedPasswordLookupFailed extends Error {
  override readonly name = "LeakedPasswordLookupFailed";
  constructor(
    readonly status: number | undefined,
    readonly reason?: string,
  ) {
    super(
      status === undefined
        ? `Leaked-password lookup failed${reason ? ` (${reason})` : ""}`
        : `Leaked-password lookup answered ${status}`,
    );
  }
}
