// Tokens of links a person opens: an invite (B08), a job by link (B653). The database keeps only the hash.
import { createHash, randomBytes } from "node:crypto";

/** 32 random bytes as base64url (43 characters): can't be guessed or counted. */
export const newLinkToken = (): string => randomBytes(32).toString("base64url");

/** SHA-256 in hex. The token is long and random, so a plain hash is enough (no salt). */
export const hashLinkToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");
