// Invite link tokens (spec 2026-12-13-2005-tech-invites). The database keeps only the hash.
import { createHash, randomBytes } from "node:crypto";

/** 32 random bytes as base64url (43 characters): can't be guessed or counted. */
export const newInviteToken = (): string => randomBytes(32).toString("base64url");

/** SHA-256 in hex. The token is long and random, so a plain hash is enough (no salt). */
export const hashInviteToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");
