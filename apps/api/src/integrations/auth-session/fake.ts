import { randomUUID } from "node:crypto";
import type { Logger } from "../../platform/logger";
import type { MintedSession, RefreshedSession, SessionMinter } from "./port";
import { logMinted } from "./unavailable";

export interface FakeAuthUser {
  id: string;
  phone: string;
  email: string;
}

interface FakeSession {
  userId: string;
  sessionId: string;
  ended: boolean;
}

/**
 * Keeps users and minted sessions in memory. Used in tests and local dev. Models GoTrue's
 * rotation (a refresh token works once) and `logout?scope=local` (ends one session).
 */
export function createFakeSessionMinter(
  options: { logger?: Logger; users?: FakeAuthUser[] } = {},
): SessionMinter & {
  users: FakeAuthUser[];
  minted: string[];
  /** Whose session an access token belongs to; undefined for one the fake never made. */
  sessionOf(accessToken: string): { userId: string; sessionId: string } | undefined;
} {
  const users = options.users ?? [];
  const minted: string[] = [];
  const byAccess = new Map<string, FakeSession>();
  const byRefresh = new Map<string, FakeSession>();
  const used = new Map<string, FakeSession>();

  const issue = (session: FakeSession): MintedSession => {
    const pair = {
      accessToken: `fake-access-${randomUUID()}`,
      refreshToken: `fake-refresh-${randomUUID()}`,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    };
    byAccess.set(pair.accessToken, session);
    byRefresh.set(pair.refreshToken, session);
    return pair;
  };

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
      return issue({ userId, sessionId: randomUUID(), ended: false });
    },
    async refresh(refreshToken): Promise<RefreshedSession | "ended"> {
      const reused = used.get(refreshToken);
      // A token used twice ends the whole session, like GoTrue past its reuse window.
      if (reused) reused.ended = true;
      const session = byRefresh.get(refreshToken);
      byRefresh.delete(refreshToken);
      if (!session || session.ended) return "ended";
      used.set(refreshToken, session);
      const { userId, sessionId } = session;
      return { session: issue(session), userId, sessionId };
    },
    async logOut(accessToken) {
      const session = byAccess.get(accessToken);
      if (session) session.ended = true;
    },
    sessionOf(accessToken) {
      const session = byAccess.get(accessToken);
      return session ? { userId: session.userId, sessionId: session.sessionId } : undefined;
    },
  };
}
