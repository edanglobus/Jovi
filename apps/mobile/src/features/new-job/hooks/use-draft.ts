// The New job draft: loaded when the form opens, saved on the device as it is typed, removed once the
// job is made. Rules live in ../draft-store.ts and ../draft-saver.ts; this only wires them to React.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deviceStorage } from "../../auth";
import { createDraftSaver } from "../draft-saver";
import { createDraftStore, createUnfinishedJobs } from "../draft-store";
import type { NewJobDraft } from "../form";
import { isSignedIn } from "./app-drafts";

/** Wait this long after the last change before saving the draft. */
const SAVE_DELAY_MS = 500;

export function useDraft(input: {
  userId: string;
  /** The key's last part: the business, or `OWN_DRAFT`. */
  businessId: string;
  /** The draft the form starts from, given the saved one. Read once, when the form opens. */
  open: (saved: NewJobDraft | null) => NewJobDraft;
  /** The id of a job put aside with Finish later, to go on with. */
  resume?: string | undefined;
  /** What was left half typed goes to Not finished first, so the form opens empty (B956). */
  startsEmpty?: boolean;
}) {
  const { userId, businessId } = input;
  // The screen keys this hook's component by person and business, so these never change in place.
  const store = useMemo(
    () => createDraftStore(deviceStorage, userId, businessId, Date.now, () => isSignedIn(userId)),
    [userId, businessId],
  );
  const unfinished = useMemo(
    () => createUnfinishedJobs(deviceStorage, userId, Date.now, () => isSignedIn(userId)),
    [userId],
  );
  const saver = useMemo(() => createDraftSaver(store), [store]);
  const [draft, setDraft] = useState<NewJobDraft | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [isFinished, setFinished] = useState(false);
  /** The draft as it is now, before React draws it; null before it loads and once the job is made. */
  const latest = useRef<NewJobDraft | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = useRef(input.open);
  const resume = useRef(input.resume);
  const startsEmpty = useRef(input.startsEmpty);

  useEffect(() => {
    let live = true;
    // Storage that can't be read starts an empty draft: the form must still open.
    const jobId = resume.current;
    const ready = jobId
      ? unfinished.resume(businessId, jobId)
      : startsEmpty.current
        ? unfinished.finishLater(businessId)
        : Promise.resolve();
    // A draft that can't be put aside opens again: an empty form would write over it.
    const saved = ready
      .catch(() => undefined)
      .then(store.load)
      .catch(() => null);
    void saved.then((found) => {
      if (!live) return;
      latest.current = open.current(found);
      setDraft(latest.current);
    });
    return () => {
      live = false;
    };
  }, [store, unfinished, businessId]);

  // Saves run one at a time and stop once the job is created (draft-saver.ts).
  const saveNow = useCallback(
    (next: NewJobDraft) => {
      if (saver.done) return;
      void saver.save(next).then((saved) => setSaveFailed(!saved));
    },
    [saver],
  );

  // Leaving the sheet saves at once, so a draft typed just before closing is kept.
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (latest.current) saveNow(latest.current);
    },
    [saveNow],
  );

  /** Changes the draft and saves it soon. Answers the draft before; null when nothing changed. */
  const change = useCallback(
    (edit: (current: NewJobDraft) => NewJobDraft): NewJobDraft | null => {
      const before = latest.current;
      const next = before && edit(before);
      if (!before || !next || next === before) return null;
      latest.current = next;
      setDraft(next);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => saveNow(next), SAVE_DELAY_MS);
      return before;
    },
    [saveNow],
  );

  /** Saves the draft now, not in a moment. A failed write only shows: it must not stop a send. */
  const flush = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (latest.current) setSaveFailed(!(await saver.save(latest.current)));
  }, [saver]);

  /** The job exists: stop saving and remove the draft after any write already queued. */
  const finish = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    latest.current = null;
    setFinished(true);
    // Only shown; it must not hide that the job was created.
    if (!(await saver.finish())) setSaveFailed(true);
  }, [saver]);

  /** Saves what is typed and puts it aside, so the next job starts empty. False: it could not be saved. */
  const finishLater = useCallback(async (): Promise<boolean> => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    const isSaved = latest.current ? await saver.save(latest.current) : true;
    if (!isSaved) {
      setSaveFailed(true);
      return false;
    }
    const isKept = await unfinished.finishLater(businessId).then(
      () => true,
      () => false,
    );
    // Closing saves the draft again: it is aside now.
    if (isKept) latest.current = null;
    return isKept;
  }, [businessId, saver, unfinished]);

  return { finishLater, draft, latest, change, flush, finish, isFinished, saveFailed };
}
