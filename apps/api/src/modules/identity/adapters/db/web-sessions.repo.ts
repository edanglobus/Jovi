// Postgres side of WebSessionStore: identity.remember_web_session and identity.web_session_ends_at
// (B118). No caller yet, so asSystem; the functions are granted only to jovi_api.
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { WebSessionStore } from "../../application/ports";

const timeOrNull = z
  .union([z.date(), z.string(), z.null()])
  .optional()
  .transform((value) => (value == null ? null : new Date(value)));

export function createWebSessionsRepo(db: Db): WebSessionStore {
  const one = (text: string, params: unknown[]) =>
    db.asSystem(async (query) => {
      const [row] = await query<{ answer: unknown }>(text, params);
      return timeOrNull.parse(row?.answer);
    });
  return {
    remember: (sessionId, userId) =>
      one("select identity.remember_web_session($1, $2) as answer", [sessionId, userId]),
    endsAt: (sessionId, userId) =>
      one("select identity.web_session_ends_at($1, $2) as answer", [sessionId, userId]),
  };
}
