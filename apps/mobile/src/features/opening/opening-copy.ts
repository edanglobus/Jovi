// The last answers of Today, kept on the phone so the next opening shows the day at once and not gray
// boxes, while the fresh answers come. They hold names and addresses: secure store only, this person's
// only, the same day only, gone on log out. Own jobs and their customers are not here: my-schedule keeps
// those, as they have to leave when a job is closed (B433).
// Spec: agent-os/specs/2027-01-02-0900-opening-the-app
import {
  getAvailability,
  getBoard,
  getGetStarted,
  isRefused,
  listMyThanks,
  todayIn,
} from "@jovi/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { z } from "zod";

export const OPENING_COPY_KEY = "jovi.opening";

/** The storage shape of the auth feature's device storage; tests pass a map. */
export interface OpeningStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** The reads that are kept, by the first word of their key, with the check a copy of an older app must pass. */
const KEPT: Record<string, z.ZodType> = {
  board: getBoard.response.schema,
  getStarted: getGetStarted.response.schema,
  myName: z.string().nullable(),
  myThanks: listMyThanks.response.schema.shape.thanks,
  availability: getAvailability.response.schema.shape.availability,
};

/** The secure store takes 500 characters a piece, one after the other: a bigger day would open slower than it loads. */
export const MAX_COPY = 60_000;

const REMOVE = "remove";

/** How long a copy waits in memory for its page. After that only the page itself keeps it. */
const WAIT_MS = 10_000;

const copySchema = z.object({
  userId: z.string(),
  reads: z.array(z.object({ key: z.array(z.string()).min(1), at: z.number(), data: z.unknown() })),
});
type Copy = z.infer<typeof copySchema>;

const schemaOf = (key: QueryKey) => KEPT[String(key[0])];

/** Yesterday's day would say today's with the wrong jobs in it. A time ahead of now: the clock was turned back. */
export const isToday = (at: number, now: number, timeZone: string): boolean =>
  at <= now && todayIn(new Date(at), timeZone) === todayIn(new Date(now), timeZone);

/** The board says its own day, in its business's zone, which may not be the phone's. */
const isOfToday = (data: unknown, at: number, now: number, timeZone: string): boolean => {
  const own = z.object({ day: z.string(), timeZone: z.string() }).safeParse(data);
  if (!own.success) return isToday(at, now, timeZone);
  return at <= now && own.data.day === todayIn(new Date(now), own.data.timeZone);
};

/**
 * What the phone holds now of the reads that are kept, as text. Null: nothing was read yet, so the last copy
 * may stay. "remove": refused, or too much, so an older day must not come back in its place.
 */
export function copyOf(client: QueryClient, userId: string): string | null {
  const read = client
    .getQueryCache()
    .getAll()
    .filter(({ queryKey, state }) => schemaOf(queryKey) && state.data !== undefined);
  if (read.length === 0) return null;
  const reads = read
    .filter(({ state }) => !isRefused(state.data))
    .map(({ queryKey, state }) => ({ key: queryKey, at: state.dataUpdatedAt, data: state.data }));
  const text = JSON.stringify({ userId, reads });
  return reads.length === 0 || text.length > MAX_COPY ? REMOVE : text;
}

function parse(raw: string | null): Copy | null {
  try {
    const read = copySchema.safeParse(JSON.parse(raw ?? "null"));
    return read.success ? read.data : null;
  } catch {
    return null;
  }
}

/** Puts this person's copy in the client. Never throws; another person's copy is removed. */
export async function openWithCopy(
  client: QueryClient,
  storage: OpeningStorage,
  {
    userId,
    now,
    timeZone,
    isSignedIn,
  }: { userId: string; now: number; timeZone: string; isSignedIn: (userId: string) => boolean },
): Promise<void> {
  const raw = await storage.getItem(OPENING_COPY_KEY).catch(() => null);
  // Gone while it was read: nothing of theirs goes back in memory.
  if (raw === null || !isSignedIn(userId)) return;
  const copy = parse(raw);
  if (copy?.userId !== userId) return clearCopy(storage);
  let isOfUse = false;
  for (const { key, at, data } of copy.reads) {
    const checked = schemaOf(key)?.safeParse(data);
    if (!checked?.success || !isOfToday(checked.data, at, now, timeZone)) continue;
    isOfUse = true;
    // A fresh answer that came first stays.
    if (client.getQueryData(key) !== undefined) continue;
    client
      .getQueryCache()
      .build(client, { queryKey: key, gcTime: WAIT_MS })
      .setData(checked.data, { updatedAt: at, manual: true });
  }
  if (!isOfUse) await clearCopy(storage);
}

export const clearCopy = (storage: OpeningStorage): Promise<void> =>
  storage.removeItem(OPENING_COPY_KEY).catch(() => undefined);

/** Saves one at a time. Who left while it was written leaves nothing behind. */
export function createCopySaver(storage: OpeningStorage, isSignedIn: (userId: string) => boolean) {
  let last: string | null = null;
  let chain: Promise<void> = Promise.resolve();
  const inLine = (run: () => Promise<void>) => {
    chain = chain.then(run, run).catch(() => undefined);
    return chain;
  };
  const clear = () =>
    inLine(async () => {
      last = null;
      await storage.removeItem(OPENING_COPY_KEY);
    });
  return {
    clear,
    save: (client: QueryClient, userId: string) =>
      inLine(async () => {
        if (!isSignedIn(userId)) return;
        const text = copyOf(client, userId);
        if (text === null || text === last) return;
        if (text === REMOVE) {
          last = null;
          return storage.removeItem(OPENING_COPY_KEY);
        }
        await storage.setItem(OPENING_COPY_KEY, text);
        last = text;
        if (isSignedIn(userId)) return;
        last = null;
        await storage.removeItem(OPENING_COPY_KEY);
      }),
  };
}
