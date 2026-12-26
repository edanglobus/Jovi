// What we keep to act for a connected account, and when it must be renewed.

export interface ConnectionSecret {
  /** The access token, or the pasted key or app password. */
  access: string;
  /** The renewal key. Some apps give a new one with each renewal. */
  renewal?: string | undefined;
  /** Only for `user_and_password`. */
  user?: string | undefined;
}

/** Whose secret it is. The seal is tied to all of it, so a secret copied to another row does not open. */
export interface SecretOwner {
  businessId: string;
  /** Null: the whole business's account. */
  userId: string | null;
  provider: string;
  vendorAccountId: string;
}

/** Renewed this long before the end, so a token never ends in the middle of a call. */
export const RENEW_BEFORE_MS = 5 * 60_000;

/** No end time: it never needs renewal. */
export const needsRenewal = (expiresAt: string | null, now: number) =>
  expiresAt !== null && Date.parse(expiresAt) - now < RENEW_BEFORE_MS;
