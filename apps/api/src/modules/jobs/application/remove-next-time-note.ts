// Takes a note for next time away (B866). The database decides whose it is to remove.
import { err, ok, type Result } from "@jovi/shared";
import type { NextTimeNoteRepo } from "./ports";

export const removeNextTimeNote =
  ({ notes }: { notes: NextTimeNoteRepo }) =>
  async (userId: string, businessId: string, noteId: string): Promise<Result<null, "not_found">> =>
    (await notes.remove(userId, businessId, noteId)) ? ok(null) : err("not_found");
