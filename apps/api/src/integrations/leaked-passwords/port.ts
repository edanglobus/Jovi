// Leaked-passwords port (B132, login spec): is this password on a public breach list? Business
// code knows only this interface. A failed lookup throws: callers fail closed.
export interface LeakedPasswords {
  isLeaked(password: string): Promise<boolean>;
}

/** The lookup could not answer. Only the status, never the password or any part of its hash. */
export class LeakedPasswordLookupFailed extends Error {
  override readonly name = "LeakedPasswordLookupFailed";
  constructor(readonly status: number | undefined) {
    super(
      status === undefined
        ? "Leaked-password lookup failed"
        : `Leaked-password lookup answered ${status}`,
    );
  }
}
