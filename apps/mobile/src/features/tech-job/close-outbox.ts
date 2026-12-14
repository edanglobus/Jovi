// Closes kept on the phone while there is no network (F15), sent later with the same body and
// Idempotency-Key, so the API closes the job once however often they are sent.
// Spec: agent-os/specs/2026-12-14-2020-tech-offline
import { type ApiResult, closeJob, type JobClose, type PaymentMethod } from "@jovi/shared";
import { z } from "zod";
import type { CloseBody } from "./close-form";
import { type CloseOutcome, closeOutcome } from "./close-send";

/** Why the API refused a saved close. */
export interface NotSentReason {
  code: string;
  message: string;
}

/** Storage key start; the person follows. */
export const OUTBOX_KEY_PREFIX = "jovi.closeOutbox";

/** The storage shape of the auth feature's device storage; tests pass a map. */
export interface CloseStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface SavedClose {
  /** The Idempotency-Key of the first send. */
  key: string;
  businessId: string;
  jobId: string;
  body: CloseBody;
  savedAt: number;
  /** The API's reason when it refused the close; null while it waits to be sent. */
  notSent: NotSentReason | null;
}

const errorSchema = z.object({ code: z.string(), message: z.string() });
const savedSchema = z.array(
  z
    .object({
      key: z.string().min(1),
      businessId: z.uuid(),
      jobId: z.uuid(),
      body: z.unknown().refine((body) => closeJob.body.safeParse(body).success),
      savedAt: z.number(),
      notSent: errorSchema.nullable(),
    })
    // An entry whose body names another business is not sent.
    .refine((s) => (s.body as { businessId?: unknown }).businessId === s.businessId),
);

// secure-store keys allow only letters, digits, ".", "-" and "_".
const keyPart = (id: string) => id.replace(/[^A-Za-z0-9-]/g, "");

/**
 * One list per person: someone else on the same phone never sees or sends it. Writes run one at
 * a time (the chunked secure-store writes many keys per save). No age limit: it is money.
 */
export function createCloseOutbox(
  storage: CloseStorage,
  userId: string,
  now: () => number = Date.now,
) {
  const storageKey = `${OUTBOX_KEY_PREFIX}.${keyPart(userId)}`;
  let items: SavedClose[] = [];
  let loaded: Promise<void> | null = null;
  let ready = false;
  let chain: Promise<unknown> = Promise.resolve();
  const listeners = new Set<(items: SavedClose[]) => void>();

  const tell = () => {
    for (const listener of listeners) listener(items);
  };

  // A read that fails (locked keychain) throws and is tried again next time: writing over a list
  // that could not be read would lose closes. A read that works but holds no list is empty.
  const load = () => {
    loaded ??= storage.getItem(storageKey).then(
      (saved) => {
        let raw: unknown = null;
        try {
          raw = saved === null ? [] : JSON.parse(saved);
        } catch {
          // Not JSON: a write cut short. An empty list is the handling; nothing to show.
        }
        const parsed = savedSchema.safeParse(raw);
        items = parsed.success ? (parsed.data as SavedClose[]) : [];
        ready = true;
        tell();
      },
      (error: unknown) => {
        loaded = null;
        throw error;
      },
    );
    return loaded;
  };

  /** Changes the list and writes it. When the write fails it throws and the list stays as it was. */
  const change = (next: (items: SavedClose[]) => SavedClose[]): Promise<void> => {
    const run = chain.then(async () => {
      await load();
      const after = next(items).sort((a, b) => a.savedAt - b.savedAt);
      // A failed write throws here, before `items` changes: the list stays as it was.
      if (after.length === 0) await storage.removeItem(storageKey);
      else await storage.setItem(storageKey, JSON.stringify(after));
      items = after;
      tell();
    });
    chain = run.catch(() => undefined);
    return run;
  };

  return {
    async list(): Promise<SavedClose[]> {
      await chain;
      await load();
      return items;
    },
    /** The list as last loaded or changed, for screens. */
    snapshot: (): SavedClose[] => items,
    /** False until the saved list was read once: screens wait before offering a close. */
    isReady: (): boolean => ready,
    /** Saves a close to send later; the same key again replaces it. */
    save: (entry: Omit<SavedClose, "notSent" | "savedAt"> & { savedAt?: number }) =>
      change((list) => [
        ...list.filter((s) => s.key !== entry.key),
        { ...entry, savedAt: entry.savedAt ?? now(), notSent: null },
      ]),
    remove: (key: string) => change((list) => list.filter((s) => s.key !== key)),
    markNotSent: (key: string, error: NotSentReason) =>
      change((list) =>
        list.map((s) =>
          s.key === key ? { ...s, notSent: { code: error.code, message: error.message } } : s,
        ),
      ),
    subscribe(listener: (items: SavedClose[]) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type CloseOutbox = ReturnType<typeof createCloseOutbox>;

export type SendOutcome = CloseOutcome | { kind: "saved" };

/** The close screen's answer: a close with no network is saved, if the phone can save it. */
export async function closeOrSave(
  result: ApiResult<{ close: JobClose }>,
  sent: Omit<SavedClose, "notSent" | "savedAt">,
  outbox: Pick<CloseOutbox, "save">,
): Promise<SendOutcome> {
  const outcome = closeOutcome(result);
  if (outcome.kind !== "offline") return outcome;
  try {
    await outbox.save(sent);
    return { kind: "saved" };
  } catch {
    // Not saved (locked keychain): the screen says offline, and what was typed stays.
    return outcome;
  }
}

/** No network or no session: nothing else can be sent now, so the round stops. */
const stopRound = new Set(["service_unavailable", "unauthorized"]);
/** The server failed on this close: it waits for the next round, and the next close is sent. */
const tryLater = new Set(["rate_limited", "internal_error"]);

export interface Round {
  /** The closes the API accepted in this round: their jobs and balances read again. */
  closed: SavedClose[];
}

/**
 * Sends the waiting closes, oldest first, one round at a time: a round asked for while one runs
 * gets that round's answer. A round stops with no network or session, and before any send once
 * `isOwner` is false (someone else signed in: the API would take their token).
 */
export function createSendRounds(
  outbox: Pick<CloseOutbox, "list" | "remove" | "markNotSent">,
  send: (saved: SavedClose) => Promise<ApiResult<{ close: JobClose }>>,
  isOwner: () => boolean = () => true,
) {
  let running: Promise<Round> | null = null;

  /** Sends one close. Answers false when the round must stop. */
  const sendOne = async (saved: SavedClose, closed: SavedClose[]): Promise<boolean> => {
    if (!isOwner()) return false;
    const result = await send(saved);
    if (result.ok) {
      closed.push(saved);
      await outbox.remove(saved.key);
      return true;
    }
    const { code } = result.error;
    if (stopRound.has(code)) return false;
    if (!tryLater.has(code)) await outbox.markNotSent(saved.key, result.error);
    return true;
  };

  const round = async (): Promise<Round> => {
    const closed: SavedClose[] = [];
    try {
      for (const saved of await outbox.list()) {
        if (saved.notSent) continue;
        if (!(await sendOne(saved, closed))) break;
      }
    } catch {
      // A throw (storage, a bug in send): what is not removed stays for the next round.
      // Reporting it waits on Sentry (ADR 0005), as in use-close-job.
    }
    return { closed };
  };

  return {
    run(): Promise<Round> {
      running ??= round().finally(() => {
        running = null;
      });
      return running;
    },
  };
}

/**
 * The job screen while closes are saved: `hideClose` until the list was read or while a close
 * for this job waits (no second close starts); `showSaved` says why.
 */
export function jobCloseState(
  outbox: { ready: boolean; items: readonly SavedClose[] } | null,
  jobId: string,
): { hideClose: boolean; showSaved: boolean } {
  if (!outbox) return { hideClose: false, showSaved: false };
  if (!outbox.ready) return { hideClose: true, showSaved: false };
  const waiting = waitingFor(outbox.items, jobId) !== undefined;
  return { hideClose: waiting, showSaved: waiting };
}

/** The close waiting to be sent for a job, if any: its screens show it instead of Close. */
export const waitingFor = (items: readonly SavedClose[], jobId: string): SavedClose | undefined =>
  items.find((s) => s.jobId === jobId && s.notSent === null);

/** The money of a saved close, for its card and Today's line; null for customer canceled. */
export function savedMoney(body: CloseBody): { amountCents: number; method: PaymentMethod } | null {
  return body.result === "done"
    ? { amountCents: body.amountCents, method: body.paymentMethod }
    : null;
}

/** What Today shows: how many wait, and the refused ones with their reason. */
export function outboxSummary(items: readonly SavedClose[]) {
  return {
    waiting: items.filter((s) => s.notSent === null).length,
    notSent: items.filter((s) => s.notSent !== null),
  };
}
