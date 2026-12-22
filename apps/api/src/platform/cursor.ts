// Cursor of a list sorted newest first by (time, id) (standards/api/http-contract.md "Lists").
// The time stays the database's own text, so its microseconds survive the round trip.
import { z } from "zod";

/**
 * A time inside a cursor. A forged one must not reach Postgres as a time it can't read (year 0000,
 * an offset past 15:59) or answer a date outside four digits: both would be a 500.
 */
export const cursorTime = z.iso
  .datetime({ offset: true })
  .regex(/^(?!0|9999).*(Z|[+-](0\d|1[0-5]):\d\d)$/);

const cursorShape = z.tuple([cursorTime, z.uuid()]);

/** Any list's cursor: opaque text, checked against its shape when it comes back. */
export const encodeCursorValue = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

/** What the cursor holds, or null when it is not one we made. */
export function decodeCursorValue<T>(cursor: string, shape: z.ZodType<T>): T | null {
  try {
    const text = Buffer.from(cursor, "base64url").toString();
    return shape.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

export const encodeCursor = (at: string, id: string) => encodeCursorValue([at, id]);

/** The row a page starts after, or null when the cursor is not one we made. */
export function decodeCursor(cursor: string): { at: string; id: string } | null {
  const parsed = decodeCursorValue(cursor, cursorShape);
  return parsed && { at: parsed[0], id: parsed[1] };
}

/**
 * A page from rows read one past the limit (newest first): the limit is shown, and the cursor
 * points at the last shown row when more follow.
 */
export function pageOfRows<T>(rows: { at: string; id: string; value: T }[], limit: number) {
  const shown = rows.slice(0, limit);
  const last = shown.at(-1);
  return {
    items: shown.map((row) => row.value),
    nextCursor: rows.length > limit && last ? encodeCursor(last.at, last.id) : null,
  };
}
