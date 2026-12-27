// HTTP side of the notes for next time (spec 2026-12-27-1425-note-for-next-time).
import { removeNextTimeNote as removeNextTimeNoteRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { notFound } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { removeNextTimeNote } from "../../application/remove-next-time-note";

export interface NextTimeNoteRouteDeps {
  removeNextTimeNote: ReturnType<typeof removeNextTimeNote>;
}

export function mountNextTimeNoteRoutes(app: Hono<AppEnv>, deps: NextTimeNoteRouteDeps) {
  mountRoute(app, removeNextTimeNoteRoute, async ({ caller, params, query }) => {
    assertCan(caller, query.businessId, "job.close");
    const result = await deps.removeNextTimeNote(caller.userId, query.businessId, params.noteId);
    if (!result.ok) throw notFound("not_found", "Not found");
  });
}
