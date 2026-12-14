import { randomUUID } from "node:crypto";
import type { Logger } from "../../platform/logger";
import type { MintedSession, SessionMinter } from "./port";
import { logMinted } from "./unavailable";

export interface FakeAuthUser {
  id: string;
  phone: string;
  email: string;
}

/** Keeps users and minted sessions in memory. Used in tests and local dev. */
export function createFakeSessionMinter(
  options: { logger?: Logger; users?: FakeAuthUser[] } = {},
): SessionMinter & { users: FakeAuthUser[]; minted: string[] } {
  const users = options.users ?? [];
  const minted: string[] = [];
  return {
    users,
    minted,
    async ensurePhoneUser(phone) {
      const found = users.find((user) => user.phone === phone);
      if (found) return found.id;
      const user = { id: randomUUID(), phone, email: `${randomUUID()}@login.invalid` };
      users.push(user);
      return user.id;
    },
    async mint(userId): Promise<MintedSession> {
      minted.push(userId);
      if (options.logger) logMinted(options.logger, userId);
      return {
        accessToken: `fake-access-${minted.length}`,
        refreshToken: `fake-refresh-${minted.length}`,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      };
    },
  };
}
