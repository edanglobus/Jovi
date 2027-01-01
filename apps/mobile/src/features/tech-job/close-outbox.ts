// Status moves and closes kept on the phone while there is no network (F15), in one list, sent
// later in order with the same body and key: a job's moves and photos go before its close.
// Specs: agent-os/specs/2026-12-14-2020-tech-offline, agent-os/specs/2026-12-15-0715-offline-moves,
// agent-os/specs/2026-12-15-1510-photo-shrink, agent-os/specs/2026-12-24-0040-phone-close-own-id,
// agent-os/specs/2026-12-24-0640-saved-moves-own-id
import {
  type ApiResult,
  cleanLines,
  closeJob,
  type Job,
  type JobClose,
  type JobStatus,
  type MovableStatus,
  moveJobStatus,
  oneLine,
  type PaymentMethod,
} from "@jovi/shared";
import { z } from "zod";
import { t } from "../../i18n";
import {
  keptPhotoName,
  nameFromOldUri,
  type PhotoDevice,
  type PhotoSenders,
  sendPhoto,
} from "../photos";
import type { AllUnsent, UnsentChanges } from "../shell";
import { type CloseBody, withTax } from "./close-form";
import { type CloseOutcome, closeOutcome } from "./close-send";
import { type MoveOutcome, moveOutcome } from "./work";

/** Why the API refused a saved action. */
export interface NotSentReason {
  code: string;
  message: string;
}

/** Storage key start of the one list; the person follows. */
export const QUEUE_KEY_PREFIX = "jovi.actionQueue";
/** B28's close list, read into the one list once. */
export const OUTBOX_KEY_PREFIX = "jovi.closeOutbox";

/** The storage shape of the auth feature's device storage; tests pass a map. */
export interface CloseStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export type MoveBody = z.infer<typeof moveJobStatus.body>;

interface SavedBase {
  /** Made on the phone at the first send; the Idempotency-Key of every send. */
  key: string;
  businessId: string;
  jobId: string;
  savedAt: number;
  /** The API's reason when it refused it; null while it waits to be sent. */
  notSent: NotSentReason | null;
}
export type SavedMove = SavedBase & { kind: "move"; body: MoveBody };
export type SavedClose = SavedBase & { kind: "close"; body: CloseBody };

// A kept photo waiting for B170's routes. Never a signed link: each send asks a fresh one. Only
// the file name is saved: iOS may move the documents folder on an app update or restore.
const photoBodySchema = z
  .object({
    businessId: z.uuid(),
    jobId: z.uuid(),
    attachmentId: z.uuid(),
    kind: z.literal("photo"),
    fileName: z.string().min(1),
    mimeType: z.literal("image/jpeg"),
    sizeBytes: z.int().min(1),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    techId: z.uuid().optional(),
  })
  .refine((body) => body.fileName === keptPhotoName(body.attachmentId));
export type PhotoBody = z.infer<typeof photoBodySchema>;

// An older build saved the whole `fileUri`: only its own `<id>.jpg` name is read from it.
const fromOldUri = (body: unknown) => {
  const old = body as { fileUri?: unknown; attachmentId?: unknown; fileName?: unknown };
  if (old?.fileName !== undefined || typeof old?.fileUri !== "string") return body;
  if (typeof old.attachmentId !== "string") return body;
  const { fileUri, ...rest } = old;
  const fileName = nameFromOldUri(old.fileUri, old.attachmentId);
  return fileName === null ? rest : { ...rest, fileName };
};

/**
 * Rounds in a row a photo may answer "wait" (Storage or the server failing, not no network)
 * before it is set aside as not sent: while it waits it holds its job's close, which is money.
 */
export const MAX_PHOTO_WAITS = 10;

/** `key` is the attachment id, made on the phone when the photo is saved. */
export type SavedPhoto = SavedBase & {
  kind: "photo";
  body: PhotoBody;
  /** Rounds it answered "wait" so far; saved, so a restart does not reset it. */
  waits?: number;
};
export type SavedAction = SavedMove | SavedClose | SavedPhoto;

type New<T> = Omit<T, "notSent" | "savedAt"> & { savedAt?: number };
/** What a screen hands over to save: no time yet, not refused. */
export type NewAction = New<SavedMove> | New<SavedClose> | New<SavedPhoto>;

const errorSchema = z.object({ code: z.string(), message: z.string() });
const entryShape = {
  key: z.string().min(1),
  businessId: z.uuid(),
  jobId: z.uuid(),
  savedAt: z.number(),
  notSent: errorSchema.nullable(),
};
const bodyOf = (schema: z.ZodType) => z.unknown().refine((body) => schema.safeParse(body).success);
// A build before B552 could save a text the contract now refuses, and a close not sent is money. So
// the texts are cleaned, and one with nothing left gets a plain word.
const cleanTexts = (body: unknown) => {
  const old = body as { parts?: unknown; cancelReason?: unknown } | null;
  if (typeof old?.cancelReason === "string") {
    return { ...old, cancelReason: cleanLines(old.cancelReason) || t("close.canceledTitle") };
  }
  if (!Array.isArray(old?.parts)) return body;
  const parts = old.parts.map((part) =>
    typeof part?.name === "string"
      ? { ...part, name: oneLine(part.name) || t("close.partNoName") }
      : part,
  );
  return { ...old, parts };
};
type RawEntry = { kind?: unknown; jobId?: unknown; body?: unknown; notSent?: unknown } | null;
/**
 * Cleans a saved close. One the API refused for such a text is sent once more, with its key: a
 * refusal writes the clean body, so the next read changes nothing. Not when the job has another
 * close saved: the older amount could land first.
 */
const cleanClose = (raw: RawEntry, list: readonly RawEntry[]) => {
  if (raw?.kind !== "close") return raw;
  const body = cleanTexts(raw.body);
  const wasRefused = (raw.notSent as NotSentReason | null)?.code === "validation_failed";
  const isChanged = JSON.stringify(body) !== JSON.stringify(raw.body);
  const isOnly = list.filter((s) => s?.kind === "close" && s.jobId === raw.jobId).length === 1;
  return { ...raw, body, ...(wasRefused && isChanged && isOnly && { notSent: null }) };
};
const entrySchema = z
  .discriminatedUnion("kind", [
    z.object({ ...entryShape, kind: z.literal("move"), body: bodyOf(moveJobStatus.body) }),
    z.object({ ...entryShape, kind: z.literal("close"), body: bodyOf(closeJob.body) }),
    z.object({
      ...entryShape,
      kind: z.literal("photo"),
      body: z.preprocess(fromOldUri, photoBodySchema),
      waits: z.int().min(0).optional(),
    }),
  ])
  // An entry whose body names another business is not sent. Also asked when the body is no object.
  .refine((s) => (s.body as { businessId?: unknown } | null)?.businessId === s.businessId);

/** Entries kept aside at most: the app makes none itself, so this is only a stop. */
export const MAX_BROKEN = 50;

// secure-store keys allow only letters, digits, ".", "-" and "_".
const keyPart = (id: string) => id.replace(/[^A-Za-z0-9-]/g, "");

/** The entries of a saved text, not checked yet. A text cut short or that is no list is one entry. */
function entriesOf(saved: string | null): unknown[] {
  if (saved === null) return [];
  try {
    const parsed: unknown = JSON.parse(saved);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Cut short: kept as its text.
  }
  return [saved];
}

/**
 * The list is one person's, so what it holds was made for their own jobs: an entry with no `techId`
 * (an older build) gets their id, and the API refuses it once the job is someone else's (B577).
 */
const ownedBy = (userId: string, saved: SavedAction) =>
  ({ ...saved, body: { ...saved.body, techId: saved.body.techId ?? userId } }) as SavedAction;

/** The good entries, and the ones this build can't read exactly as they were saved (B573). */
function readEntries(entries: unknown[], userId: string) {
  const items: SavedAction[] = [];
  const broken: unknown[] = [];
  for (const raw of entries) {
    const parsed = entrySchema.safeParse(cleanClose(raw as RawEntry, entries as RawEntry[]));
    // The id only now: it is no cleaned text that sends a refused close again.
    if (parsed.success) items.push(ownedBy(userId, parsed.data as SavedAction));
    else broken.push(raw);
  }
  return { items, broken };
}

// B28 saved closes with no kind.
const asClose = (raw: unknown) =>
  typeof raw === "object" && raw !== null ? { ...raw, kind: "close" } : raw;

/** Both saved lists of one person, today's and B28's. */
async function removeLists(storage: CloseStorage, userId: string): Promise<void> {
  await storage.removeItem(`${QUEUE_KEY_PREFIX}.${keyPart(userId)}`);
  await storage.removeItem(`${OUTBOX_KEY_PREFIX}.${keyPart(userId)}`);
}

/**
 * Oldest first, but the closes of one job newest first, at the newest one's place: an older one was
 * broken until this build could read it, and its amount must not land first (B578).
 */
const inOrder = (list: readonly SavedAction[]): SavedAction[] => {
  const placeOf = (saved: SavedAction) =>
    saved.kind === "close"
      ? Math.max(
          ...list
            .filter((s) => s.kind === "close" && s.jobId === saved.jobId)
            .map((s) => s.savedAt),
        )
      : saved.savedAt;
  return [...list].sort((a, b) => placeOf(a) - placeOf(b) || b.savedAt - a.savedAt);
};

/**
 * One list per person: someone else on the same phone never sees or sends it. Writes run one at
 * a time (the chunked secure-store writes many keys per save). No age limit: it is money.
 */
export function createActionQueue(
  storage: CloseStorage,
  userId: string,
  now: () => number = Date.now,
) {
  const storageKey = `${QUEUE_KEY_PREFIX}.${keyPart(userId)}`;
  const oldKey = `${OUTBOX_KEY_PREFIX}.${keyPart(userId)}`;
  let items: SavedAction[] = [];
  let loaded: Promise<void> | null = null;
  let ready = false;
  let broken: unknown[] = [];
  let isWiped = false;
  let chain: Promise<unknown> = Promise.resolve();
  const listeners = new Set<(items: SavedAction[]) => void>();

  const tell = () => {
    for (const listener of listeners) listener(items);
  };

  // Broken entries go in the same write, after the good ones: one write can't lose one half.
  const write = async (list: SavedAction[], aside: unknown[]) => {
    if (list.length + aside.length === 0) await storage.removeItem(storageKey);
    else await storage.setItem(storageKey, JSON.stringify([...list, ...aside]));
  };

  // B28 closes move into the one list once: written there first, then the old list goes.
  const readBoth = async () => {
    const current = readEntries(entriesOf(await storage.getItem(storageKey)), userId);
    const oldText = await storage.getItem(oldKey);
    const old = readEntries(entriesOf(oldText).map(asClose), userId);
    // The app may have been killed between the two: what moved already is not added again.
    const known = new Set<unknown>(current.items.map((s) => s.key));
    const knownBroken = new Set(current.broken.map((raw) => JSON.stringify(raw)));
    const closes = old.items.filter((s) => !known.has(s.key));
    const aside = old.broken.filter((raw) => !knownBroken.has(JSON.stringify(raw)));
    const both = {
      items: inOrder([...current.items, ...closes]),
      // The oldest leave first.
      broken: [...aside, ...current.broken].slice(-MAX_BROKEN),
    };
    if (closes.length + aside.length > 0) await write(both.items, both.broken);
    if (oldText !== null) await storage.removeItem(oldKey);
    return both;
  };

  // A read that fails (locked keychain) throws and is tried again next time: writing over a list
  // that could not be read would lose closes.
  const load = () => {
    loaded ??= (async () => {
      ({ items, broken } = await readBoth());
      ready = true;
      tell();
    })().catch((error: unknown) => {
      loaded = null;
      throw error;
    });
    return loaded;
  };

  /**
   * Changes the list and writes it. When the write fails it throws and the list stays as it was.
   * `items` is always a new list: screens look at the broken count again only then.
   */
  const change = (
    next: (items: SavedAction[]) => SavedAction[],
    { dropBroken = false } = {},
  ): Promise<void> => {
    const run = chain.then(async () => {
      await load();
      const after = inOrder(next(items));
      const aside = dropBroken ? [] : broken;
      // A failed write throws here, before `items` changes: the list stays as it was.
      await write(after, aside);
      items = after;
      broken = aside;
      tell();
    });
    chain = run.catch(() => undefined);
    return run;
  };

  return {
    async list(): Promise<SavedAction[]> {
      await chain;
      await load();
      return items;
    },
    /** All of it as text, also the entries that can't be read. Throws when the list can't be read. */
    async savedText(): Promise<string> {
      await chain;
      await load();
      return JSON.stringify([items, broken]);
    },
    /** The list as last loaded or changed, for screens. */
    snapshot: (): SavedAction[] => items,
    /** False until the saved list was read once: screens wait before offering a close. */
    isReady: (): boolean => ready,
    /** How many saved entries this build can't read: kept as they are, never sent (B573). */
    brokenCount: (): number => broken.length,
    isBroken: (): boolean => broken.length > 0,
    /** Dismiss: the entries that can't be read leave the phone, the others stay. */
    dropBroken: () => change((list) => list, { dropBroken: true }),
    /** Saves an action to send later; the same key again replaces it. Throws after a wipe. */
    async save(entry: NewAction): Promise<void> {
      // A call may end after its account was deleted: nothing of theirs comes back (B697).
      if (isWiped) throw new Error("The list was wiped");
      await change((list) => [
        ...list.filter((s) => s.key !== entry.key),
        ownedBy(userId, {
          ...entry,
          savedAt: entry.savedAt ?? now(),
          notSent: null,
        } as SavedAction),
      ]);
    },
    remove: (key: string) => change((list) => list.filter((s) => s.key !== key)),
    /** A photo answered "wait" once more; answers nothing, the list holds the count. */
    countWait: (key: string) =>
      change((list) =>
        list.map((s) =>
          s.key === key && s.kind === "photo" ? { ...s, waits: (s.waits ?? 0) + 1 } : s,
        ),
      ),
    /**
     * Sign out and drop them (B243): the waiting and broken entries leave; refused rows
     * stay. Answers the waiting ones.
     */
    async dropWaiting(): Promise<SavedAction[]> {
      let dropped: SavedAction[] = [];
      await change(
        (list) => {
          dropped = list.filter((s) => s.notSent === null);
          return list.filter((s) => s.notSent !== null);
        },
        { dropBroken: true },
      );
      return dropped;
    },
    /**
     * Everything of this person leaves the phone, also a list that can't be read (B324). In the
     * same chain, and memory is emptied too: a round still running has nothing to write back.
     */
    wipe(): Promise<void> {
      isWiped = true;
      const run = chain.then(async () => {
        // A first read on its way would put the old list back in memory.
        await loaded?.catch(() => undefined);
        await removeLists(storage, userId);
        items = [];
        broken = [];
        ready = true;
        loaded = Promise.resolve();
        tell();
      });
      chain = run.catch(() => undefined);
      return run;
    },
    /** Try again (B958): refused ones wait as if they were just saved, with their own key. */
    tryAgain: (keys: readonly string[]) =>
      change((list) =>
        list.map((s) => {
          if (!keys.includes(s.key)) return s;
          return s.kind === "photo" ? { ...s, notSent: null, waits: 0 } : { ...s, notSent: null };
        }),
      ),
    markNotSent: (key: string, error: NotSentReason) =>
      change((list) =>
        list.map((s) =>
          s.key === key ? { ...s, notSent: { code: error.code, message: error.message } } : s,
        ),
      ),
    subscribe(listener: (items: SavedAction[]) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type ActionQueue = ReturnType<typeof createActionQueue>;

export type SendOutcome = CloseOutcome | { kind: "saved" };

/** Saves an action, answering false when the phone could not (locked keychain). */
export async function trySave(
  queue: Pick<ActionQueue, "save">,
  entry: NewAction,
): Promise<boolean> {
  try {
    await queue.save(entry);
    return true;
  } catch {
    return false;
  }
}

/** The person left before the answer came (B697): it may have landed, so it goes again with its key. */
const isDropped = (result: ApiResult<unknown>) =>
  !result.ok && result.error.code === "session_ended";

/** The close screen's answer: a close with no network is saved, if the phone can save it. */
export async function closeOrSave(
  result: ApiResult<{ close: JobClose }>,
  sent: Omit<SavedClose, "notSent" | "savedAt" | "kind">,
  queue: Pick<ActionQueue, "save">,
): Promise<SendOutcome> {
  const outcome = closeOutcome(result);
  if (outcome.kind !== "offline" && !isDropped(result)) return outcome;
  // Not saved: the screen says offline, and what was typed stays.
  return (await trySave(queue, { ...sent, kind: "close" })) ? { kind: "saved" } : outcome;
}

export type MoveOrSave = MoveOutcome | { kind: "saved" };

/** The job screen's answer: a status move with no network is saved, if the phone can save it. */
export async function moveOrSave(
  result: ApiResult<{ job: Job }>,
  sent: Omit<SavedMove, "notSent" | "savedAt" | "kind">,
  queue: Pick<ActionQueue, "save">,
): Promise<MoveOrSave> {
  const outcome = moveOutcome(result);
  if (outcome.kind !== "offline" && !isDropped(result)) return outcome;
  return (await trySave(queue, { ...sent, kind: "move" })) ? { kind: "saved" } : outcome;
}

/** No network or no session: nothing else can be sent now, so the round stops. */
const stopRound = new Set([
  "service_unavailable",
  // The API's two 401s (apps/api/src/platform/http): a photo's answer has no status, so by code.
  "not_signed_in",
  "token_invalid",
  "unauthorized",
  "session_ended",
]);
/** The server failed on this one: it waits for the next round, and the next one is sent. */
const tryLater = new Set(["rate_limited", "internal_error", "storage_unavailable"]);

export interface Round {
  /** The moves the API took in this round: their jobs read again. */
  moved: SavedMove[];
  /** The closes the API took in this round: their jobs and balances read again. */
  closed: SavedClose[];
}

/** A taken close or hand back takes the job out of the phone's saved copy (B433). */
export type JobLeft = (businessId: string, jobId: string) => Promise<void>;

export interface Senders {
  move: (saved: SavedMove) => Promise<ApiResult<{ job: Job }>>;
  close: (saved: SavedClose) => Promise<ApiResult<{ close: JobClose }>>;
  /** Reads a moved job again, after a 409: the move may have landed before. */
  readJob: (saved: SavedMove) => Promise<ApiResult<{ job: Pick<Job, "status"> }>>;
  jobLeft?: JobLeft;
}

// The legal order (supabase/migrations/20261214030000_job_status.sql); canceled is not on it.
const statusOrder: readonly JobStatus[] = ["accepted", "on_the_way", "arrived", "done"];
const atOrPast = (status: JobStatus, saved: MovableStatus) =>
  statusOrder.includes(status) && statusOrder.indexOf(status) >= statusOrder.indexOf(saved);

/** B170's two routes and the phone's files; without them (an old build) photos just wait. */
export type PhotoRoundParts = PhotoSenders & { device: PhotoDevice };

type FileRemover = Pick<PhotoDevice, "remove" | "keptUri">;

// Only the person's own kept photo is deleted: the name was read back from storage.
const removeKept = async (device: FileRemover | null, name: string) => {
  const uri = device?.keptUri(name);
  // A file left behind only takes space; reporting waits on Sentry (ADR 0005).
  if (uri) await device?.remove(uri).catch(() => undefined);
};
const removeFile = async (device: FileRemover | null, saved: SavedAction) => {
  if (saved.kind === "photo") await removeKept(device, saved.body.fileName);
};

/** What an action still in the list holds back: a close only its job's older closes, else the whole job. */
const holdOf = ({ kind, jobId }: SavedAction) => (kind === "close" ? `close:${jobId}` : jobId);

/**
 * Sends the waiting actions, oldest first, one round at a time: a round asked for while one runs
 * gets that round's answer. A round stops with no network or session, and before any send once
 * `isOwner` is false (someone else signed in: the API would take their token). Behind a move
 * that still waits or was not sent, or a photo that still waits, nothing more of that job is
 * sent: the order is kept (B170 takes files only while the job is active). Behind a close still in
 * the list only the job's older closes wait.
 */
export function createActionRounds(
  queue: Pick<ActionQueue, "list" | "remove" | "markNotSent" | "countWait">,
  senders: Senders,
  isOwner: () => boolean = () => true,
  photos?: PhotoRoundParts,
) {
  let running: Promise<Round> | null = null;

  const sendTo = (saved: SavedMove | SavedClose): Promise<ApiResult<unknown>> =>
    saved.kind === "move" ? senders.move(saved) : senders.close(saved);

  const sent = async (saved: SavedAction, round: Round): Promise<"sent"> => {
    if (saved.kind === "move") round.moved.push(saved);
    else if (saved.kind === "close") {
      round.closed.push(saved);
      // Before it leaves the list: an app killed here sends the same close again, and drops it then.
      await senders.jobLeft?.(saved.businessId, saved.jobId);
    }
    await queue.remove(saved.key);
    // Deleted only once it left the list: a file still listed is never gone.
    await removeFile(photos?.device ?? null, saved);
    return "sent";
  };

  /** What a refusal leaves: the round stops, it waits for the next round, or it is not sent. */
  const refused = async (saved: SavedAction, error: NotSentReason): Promise<"kept" | "stop"> => {
    if (stopRound.has(error.code)) return "stop";
    if (!tryLater.has(error.code)) await queue.markNotSent(saved.key, error);
    return "kept";
  };

  /**
   * A move whose answer was lost may have landed: sent again, the API refuses it (409), since the
   * job is now at that status or past it. The job read again says which.
   */
  const afterIllegal = async (saved: SavedMove, error: NotSentReason, round: Round) => {
    const read = await senders.readJob(saved);
    if (read.ok && atOrPast(read.value.job.status, saved.body.status)) return sent(saved, round);
    if (read.ok || !(stopRound.has(read.error.code) || tryLater.has(read.error.code))) {
      return refused(saved, error);
    }
    return stopRound.has(read.error.code) ? "stop" : "kept";
  };

  /** One more "wait"; at the cap it is not sent, so its job's close can go. */
  const waited = async (saved: SavedPhoto): Promise<"wait" | "notSent"> => {
    if ((saved.waits ?? 0) + 1 < MAX_PHOTO_WAITS) {
      await queue.countWait(saved.key);
      return "wait";
    }
    await queue.markNotSent(saved.key, {
      code: "photo_stuck",
      message: "The photo could not be uploaded after many tries",
    });
    return "notSent";
  };

  /** Sends a photo. "wait" holds its job's later actions; a photo not sent holds nothing. */
  const sendOnePhoto = async (
    saved: SavedPhoto,
    round: Round,
  ): Promise<"sent" | "wait" | "notSent" | "stop"> => {
    if (!photos) return "wait";
    if (!isOwner()) return "stop";
    const finish: PhotoSenders["finish"] = async (ask) =>
      // The upload can take long: its person may have left, and the call is made as who is there.
      isOwner()
        ? photos.finish(ask)
        : { ok: false, error: { code: "session_ended", message: "The session ended" } };
    const answer = await sendPhoto(saved.body, { start: photos.start, finish }, photos.device);
    if (answer.kind === "sent") return sent(saved, round);
    if (answer.kind === "wait") return waited(saved);
    if (stopRound.has(answer.error.code)) return "stop";
    if (tryLater.has(answer.error.code)) return waited(saved);
    await queue.markNotSent(saved.key, answer.error);
    return "notSent";
  };

  /** Sends one. Answers "stop" when the round must stop, "kept" when it stays in the list. */
  const sendOne = async (
    saved: SavedMove | SavedClose,
    round: Round,
  ): Promise<"sent" | "kept" | "stop"> => {
    if (!isOwner()) return "stop";
    const result = await sendTo(saved);
    if (result.ok) return sent(saved, round);
    if (saved.kind === "move" && result.error.code === "illegal_status_change") {
      return afterIllegal(saved, result.error, round);
    }
    // A close's key is made for it alone and a refusal keeps no key: it landed before, its answer
    // was lost, and the read has since changed its body (B572).
    if (saved.kind === "close" && result.error.code === "idempotency_key_reused") {
      return sent(saved, round);
    }
    return refused(saved, result.error);
  };

  /** Sends one unless it is held (`holdOf`). */
  const next = async (saved: SavedAction, round: Round, held: Set<string>): Promise<boolean> => {
    if (held.has(saved.jobId) || held.has(holdOf(saved))) return true;
    if (saved.kind === "photo") {
      if (saved.notSent) return true;
      const left = await sendOnePhoto(saved, round);
      if (left === "wait") held.add(saved.jobId);
      return left !== "stop";
    }
    const left = saved.notSent ? "kept" : await sendOne(saved, round);
    if (left === "kept") held.add(holdOf(saved));
    return left !== "stop";
  };

  const run = async (): Promise<Round> => {
    const round: Round = { moved: [], closed: [] };
    const held = new Set<string>();
    try {
      for (const saved of await queue.list()) {
        if (!(await next(saved, round, held))) break;
      }
    } catch {
      // A throw (storage, a bug in send): what is not removed stays for the next round.
      // Reporting it waits on Sentry (ADR 0005), as in use-close-job.
    }
    return round;
  };

  return {
    run(): Promise<Round> {
      running ??= run().finally(() => {
        running = null;
      });
      return running;
    },
  };
}

/** The tech dismisses a refused action: it leaves the list, and a photo's kept file goes too. */
export async function dismissAction(
  queue: Pick<ActionQueue, "remove">,
  device: FileRemover | null,
  saved: SavedAction,
): Promise<void> {
  await queue.remove(saved.key);
  await removeFile(device, saved);
}

/**
 * The job screen while actions are saved: `hideClose` until the list was read or while a close
 * for this job waits (no second close starts); `showSaved` says why.
 */
export function jobCloseState(
  queue: { ready: boolean; items: readonly SavedAction[] } | null,
  jobId: string,
): { hideClose: boolean; showSaved: boolean } {
  if (!queue) return { hideClose: false, showSaved: false };
  if (!queue.ready) return { hideClose: true, showSaved: false };
  const waiting = waitingFor(queue.items, jobId) !== undefined;
  return { hideClose: waiting, showSaved: waiting };
}

/** The close waiting to be sent for a job, if any: its screens show it instead of Close. */
export const waitingFor = (items: readonly SavedAction[], jobId: string): SavedClose | undefined =>
  items.find((s): s is SavedClose => s.kind === "close" && s.jobId === jobId && !s.notSent);

/**
 * The job's last waiting move, for the Job status Offline card (design technician-state-coverage):
 * its status sets the next step, so a tech can go on offline. Null when none waits.
 */
export function pendingMove(
  items: readonly SavedAction[],
  jobId: string,
): { status: MovableStatus; title: string; body: string } | null {
  const moves = items.filter(
    (s): s is SavedMove => s.kind === "move" && s.jobId === jobId && !s.notSent,
  );
  const last = moves.at(-1);
  if (!last) return null;
  const { status } = last.body;
  return {
    status,
    title: t("techJob.pending.title"),
    body: t("techJob.pending.body", { status: t(`status.${status}`) }),
  };
}

/** What the customer paid in a saved close, for its card and Today's line; null: they paid nothing. */
export function savedMoney(body: CloseBody): { amountCents: number; method: PaymentMethod } | null {
  return body.result === "done"
    ? { amountCents: withTax(body.amountCents, body.taxBasisPoints), method: body.paymentMethod }
    : null;
}

/** What they owe in a close saved as not paid (B933), tax too; null: no price yet. */
export const savedOwed = (body: Extract<CloseBody, { result: "not_paid" }>): number | null =>
  body.amountCents === undefined ? null : withTax(body.amountCents, body.taxBasisPoints);

/** How many wait (the offline bar), and the refused ones with their reason (Today). */
export function queueSummary(items: readonly SavedAction[]) {
  return {
    waiting: items.filter((s) => s.notSent === null).length,
    notSent: items.filter((s) => s.notSent !== null),
  };
}

const byKind = (items: readonly SavedAction[]): UnsentChanges => {
  const count = (kind: SavedAction["kind"]) => items.filter((s) => s.kind === kind).length;
  return { moves: count("move"), closes: count("close"), photos: count("photo") };
};

/** What waits to be sent, by kind, for the sign-out warning (B243). */
export const unsentChanges = (items: readonly SavedAction[]): UnsentChanges =>
  byKind(items.filter((s) => s.notSent === null));

/** Reads the saved list first; a read that fails (locked keychain) counts the list as last loaded. */
export async function readUnsent(
  queue: Pick<ActionQueue, "list" | "snapshot" | "brokenCount">,
): Promise<UnsentChanges> {
  const items = await queue.list().catch(() => queue.snapshot());
  const broken = queue.brokenCount();
  return { ...unsentChanges(items), ...(broken > 0 && { broken }) };
}

/** All that is only on this phone, for the delete screen (B324). Throws when it can't be read. */
export async function readAllUnsent(
  queue: Pick<ActionQueue, "list" | "isBroken">,
): Promise<AllUnsent> {
  const items = await queue.list();
  return {
    waiting: unsentChanges(items),
    refused: byKind(queueSummary(items).notSent),
    broken: queue.isBroken(),
  };
}

/**
 * The account is gone (B324): its saved actions and kept photos leave the phone. Through the live
 * queue when there is one. Throws when a part stays, so it is tried again at the next app start.
 */
export async function wipeActions(
  userId: string,
  deps: {
    storage: CloseStorage;
    queue: Pick<ActionQueue, "wipe"> | null;
    removePhotos: (userId: string) => Promise<void>;
  },
): Promise<void> {
  const results = await Promise.allSettled([
    deps.queue ? deps.queue.wipe() : removeLists(deps.storage, userId),
    deps.removePhotos(userId),
  ]);
  const failed = results.find((result) => result.status === "rejected");
  if (failed) throw failed.reason;
}

/** "Sign out and drop them": the waiting and broken entries leave the phone, a photo's kept file too. */
export async function dropUnsent(
  queue: Pick<ActionQueue, "dropWaiting">,
  device: FileRemover | null,
): Promise<void> {
  const dropped = await queue.dropWaiting();
  await Promise.all(dropped.map((saved) => removeFile(device, saved)));
}

/**
 * Deletes the kept photos no saved entry names (B578): the app was killed with the close form open, or
 * a broken entry was dismissed. Files are listed before the entries are read, so a photo picked
 * meanwhile stays. Throws, with nothing deleted, when the list can't be read.
 */
export async function tidyPhotos(
  queue: Pick<ActionQueue, "savedText">,
  device: Pick<PhotoDevice, "keptNames" | "keptUri" | "remove"> | null,
): Promise<void> {
  if (!device) return;
  const names = await device.keptNames();
  const saved = await queue.savedText();
  const lost = names.filter((name) => !saved.includes(name));
  await Promise.all(lost.map((name) => removeKept(device, name)));
}

/**
 * A photo of this job still waiting in the list (B67): a close sent now would land before it,
 * and B170 takes files only while the job is active. A photo set aside as not sent holds nothing.
 */
export const pendingPhoto = (
  items: readonly SavedAction[],
  jobId: string,
): SavedPhoto | undefined =>
  items.find((s): s is SavedPhoto => s.kind === "photo" && s.jobId === jobId && !s.notSent);
