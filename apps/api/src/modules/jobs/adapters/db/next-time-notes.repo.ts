// Postgres side of the notes for next time (B866, migration 20270101090000).
import type { NextTimeNote } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { NextTimeNoteRepo } from "../../application/ports";

/** What jobs.next_time_note answers; the tech's and the owner's job page read it with the job. */
export const nextTimeNoteRow = z
  .object({
    id: z.uuid(),
    text: z.string(),
    at: utcTime,
    by_name: z.string().nullable(),
    is_mine: z.boolean(),
  })
  .transform(
    (n): NextTimeNote => ({
      id: n.id,
      text: n.text,
      at: n.at,
      byName: n.by_name,
      isMine: n.is_mine,
    }),
  )
  .nullable();

export function createNextTimeNoteRepo(db: Db): NextTimeNoteRepo {
  return {
    remove: (userId, businessId, noteId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ removed: boolean }>(
          "select jobs.remove_next_time_note($1, $2) as removed",
          [businessId, noteId],
        );
        return row?.removed === true;
      }),
  };
}
