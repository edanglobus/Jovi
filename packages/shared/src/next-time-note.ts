// A note for next time (B866): what both apps need around it. The API decides.
// Spec: agent-os/specs/2026-12-27-1425-note-for-next-time
import type { NextTimeNote } from "./contract/jobs";
import { formatDate } from "./format/date";

/** Who wrote it, or who sees every job and the customers, as `jobs.remove_next_time_note` says. */
export const canRemoveNote = (note: NextTimeNote, actions: readonly string[]): boolean =>
  actions.includes("job.close") &&
  (note.isMine || (actions.includes("job.view_all") && actions.includes("customer.view")));

/** Who wrote it and when; `by` null: their details were erased. */
export type NoteBy = { by: "me" | "someone" | null; name: string; date: string };

export const noteBy = (note: NextTimeNote, zone: { locale: string; timeZone: string }): NoteBy => ({
  by: note.isMine ? "me" : note.byName ? "someone" : null,
  name: note.byName ?? "",
  date: formatDate(note.at, { ...zone, show: "longDate" }),
});
