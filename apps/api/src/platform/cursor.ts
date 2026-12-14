// Cursor of a list sorted newest first by (time, id) (standards/api/http-contract.md "Lists").
// The time stays the database's own text, so its microseconds survive the round trip.
import { z } from "zod";

const cursorShape = z.tuple([z.iso.datetime({ offset: true }), z.uuid()]);

export const encodeCursor = (at: string, id: string) =>
  Buffer.from(JSON.stringify([at, id])).toString("base64url");

/** The row a page starts after, or null when the cursor is not one we made. */
export function decodeCursor(cursor: string): { at: string; id: string } | null {
  try {
    const parsed = cursorShape.safeParse(JSON.parse(Buffer.from(cursor, "base64url").toString()));
    return parsed.success ? { at: parsed.data[0], id: parsed.data[1] } : null;
  } catch {
    return null;
  }
}
