// The join link an owner sends a tech (ADR 0020: no SMS in V0, the owner sends it). One function,
// so the web invite dialog and the phone join sheet (B38) read the same format.
// Default scheme until B38 settles the final link (issue #351 point 2).

/** `jovi://join?token=<token>`, the token URL-encoded. */
export const inviteLink = (token: string): string =>
  `jovi://join?token=${encodeURIComponent(token)}`;
