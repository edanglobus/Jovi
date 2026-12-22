// What the phone keeps about a delete of the account, and the wipe it may owe (B324). A lost answer,
// a crash or a failed wipe must not leave the person's work on the phone, and a delete that never
// landed must not cost them a saved close: that is money.
// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (The mark)
import { type ApiResult, mayHaveWorked, type SessionState, tokenMadeAt } from "@jovi/shared";
import { z } from "zod";

/** Storage key of the list of marks. It holds user ids and times, never an email or a code. */
export const ACCOUNT_DELETE_KEY = "jovi.accountDelete";
/** The log out waits this long for the wipe; the mark stays and the next app start wipes again. */
const WIPE_LIMIT_MS = 5000;
/** After a lost answer the saved work stays this long once the session ended. */
const KEEP_AFTER_LEFT_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * The delete ends every session, so a token made after it proves that the account is alive. Newer by
 * this much: one made on the way out, while the delete was still landing, proves nothing.
 */
const TOKEN_PROOF_MS = 5 * 60 * 1000;

const markSchema = z.object({
  userId: z.string().min(1),
  /** sent: we don't know if the delete ran. deleted: it did, and the wipe is owed. */
  state: z.enum(["sent", "deleted"]),
  sentAt: z.number(),
  /** When that person was first seen not signed in. */
  leftAt: z.number().nullable(),
});
export type AccountDeleteMark = z.infer<typeof markSchema>;

interface Storage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
interface Session {
  state(): SessionState;
  subscribe(listener: () => void): () => void;
}
type WipeStep = (userId: string) => Promise<void>;

/** Broken text reads as no marks: it can't say whose wipe is owed. */
function parseMarks(saved: string | null): AccountDeleteMark[] {
  try {
    return z.array(markSchema).parse(JSON.parse(saved ?? "[]"));
  } catch {
    return [];
  }
}

export function createAccountWipe({
  storage,
  session,
  now,
}: {
  storage: Storage;
  session: Session;
  now: () => number;
}) {
  const steps = new Set<WipeStep>();
  /** The mark as it was before the send on its way, by user id (null: none). */
  const beforeSend = new Map<string, AccountDeleteMark | null>();
  let chain: Promise<unknown> = Promise.resolve();

  const readMarks = async () => parseMarks(await storage.getItem(ACCOUNT_DELETE_KEY));

  /** Reads, changes and writes the list, one change at a time. */
  function change(next: (marks: AccountDeleteMark[]) => AccountDeleteMark[]): Promise<void> {
    const run = chain.then(async () => {
      const marks = await readMarks();
      const after = next(marks);
      if (JSON.stringify(after) === JSON.stringify(marks)) return;
      if (after.length === 0) await storage.removeItem(ACCOUNT_DELETE_KEY);
      else await storage.setItem(ACCOUNT_DELETE_KEY, JSON.stringify(after));
    });
    chain = run.catch(() => undefined);
    return run;
  }

  /** Puts one person's mark (null: takes it away). */
  const put = (userId: string, mark: AccountDeleteMark | null) =>
    change((marks) => [...marks.filter((m) => m.userId !== userId), ...(mark ? [mark] : [])]);

  async function markOf(userId: string): Promise<AccountDeleteMark | null> {
    await chain;
    return (await readMarks()).find((mark) => mark.userId === userId) ?? null;
  }

  const toDeleted = (mark: AccountDeleteMark): AccountDeleteMark => ({ ...mark, state: "deleted" });

  async function afterDelete(userId: string, answer: ApiResult<unknown>) {
    const before = beforeSend.get(userId) ?? null;
    beforeSend.delete(userId);
    if (answer.ok) {
      const mark = (await markOf(userId)) ?? { userId, sentAt: now(), leftAt: null };
      return put(userId, { ...mark, state: "deleted" });
    }
    if (mayHaveWorked(answer)) return;
    // 409 and 422 are said of a live account only. The others come before the API looks at it.
    const isAlive = answer.status === 409 || answer.status === 422;
    return put(userId, isAlive ? null : before);
  }

  /** The code request: a deleted account has no login email. With no mark it may never have had one. */
  function afterCode(userId: string, answer: ApiResult<unknown>) {
    const isGone = !answer.ok && answer.error.code === "no_login_email";
    if (!answer.ok && !isGone) return;
    return change((marks) =>
      marks
        .filter((mark) => mark.userId !== userId || isGone)
        .map((mark) => (mark.userId === userId ? toDeleted(mark) : mark)),
    );
  }

  /** Runs every step for this person, whoever is signed in; the mark goes only when all worked. */
  async function wipe(userId: string): Promise<void> {
    const work = (async () => {
      const results = await Promise.allSettled([...steps].map(async (step) => step(userId)));
      if (results.every((result) => result.status === "fulfilled")) await put(userId, null);
    })().catch(() => undefined);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, WIPE_LIMIT_MS);
    });
    await Promise.race([work, limit]);
    clearTimeout(timer);
  }

  /** The mark once we know who is signed in now; null when that proves the account alive. */
  function seen(mark: AccountDeleteMark, state: SessionState): AccountDeleteMark | null {
    if (mark.state === "deleted") return mark;
    if (state.status !== "signed_in" || state.session.userId !== mark.userId) {
      return mark.leftAt === null ? { ...mark, leftAt: now() } : mark;
    }
    // They logged in again, or their session was refreshed after the delete.
    const madeAt = tokenMadeAt(state.session.accessToken);
    const isAlive =
      mark.leftAt !== null || (madeAt !== null && madeAt >= mark.sentAt + TOKEN_PROOF_MS);
    return isAlive ? null : mark;
  }

  const isOwed = (mark: AccountDeleteMark) =>
    mark.state === "deleted" || (mark.leftAt !== null && now() - mark.leftAt >= KEEP_AFTER_LEFT_MS);

  return {
    /** Adds a step that removes one person's data from the phone. Add it at module load. */
    onAccountWipe(step: WipeStep): () => void {
      steps.add(step);
      return () => {
        steps.delete(step);
      };
    },
    /** Before the delete is sent. False when the phone can't keep it: then nothing may be sent. */
    async markSent(userId: string): Promise<boolean> {
      try {
        const before = await markOf(userId);
        await put(userId, { userId, state: "sent", sentAt: now(), leftAt: null });
        beforeSend.set(userId, before);
        return true;
      } catch {
        return false;
      }
    },
    /** What the answer of the code request or the delete says about the account. */
    async markAnswer(
      userId: string,
      call: "code" | "delete",
      answer: ApiResult<unknown>,
    ): Promise<void> {
      await (call === "delete" ? afterDelete(userId, answer) : afterCode(userId, answer));
    },
    markOf,
    wipe,
    /** Follows who is signed in; at app start it also runs the wipes that are owed. */
    watch() {
      let isStart = true;
      let last: Promise<unknown> = Promise.resolve();
      const sweep = () => {
        const state = session.state();
        if (state.status === "loading") return;
        const runsWipes = isStart;
        isStart = false;
        last = (async () => {
          await change((marks) =>
            marks.flatMap((mark) => {
              const next = seen(mark, state);
              return next ? [next] : [];
            }),
          );
          if (!runsWipes) return;
          for (const mark of (await readMarks()).filter(isOwed)) await wipe(mark.userId);
          // A locked keychain: the marks stay for the next change or app start.
        })().catch(() => undefined);
      };
      const stop = session.subscribe(sweep);
      sweep();
      return {
        /** The last sweep has ended. */
        settled: () => last,
        stop,
      };
    },
  };
}

export type AccountWipe = ReturnType<typeof createAccountWipe>;
