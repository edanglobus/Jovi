// Writes the draft one save at a time, then clears it once the job is created. The chunked
// secure-store writes many keys per save, so two saves (or a save and the clear) must never
// overlap, and nothing may save the draft again after its job was created.
import { t } from "../../i18n";
import type { DraftStore } from "./draft-store";
import type { NewJobDraft } from "./form";

export function createDraftSaver(store: Pick<DraftStore, "save" | "clear">) {
  let chain: Promise<unknown> = Promise.resolve();
  let done = false;
  return {
    /** Queues a save. Answers false when the write failed (locked keychain); ignored once done. */
    save(draft: NewJobDraft): Promise<boolean> {
      if (done) return Promise.resolve(true);
      const run = chain
        .then(() => store.save(draft))
        .then(
          () => true,
          () => false,
        );
      chain = run;
      return run;
    },
    /**
     * The job was created: no more saves, and the draft is removed after the writes already
     * queued. Never throws: the job exists either way. Answers false when the clear failed.
     */
    finish(): Promise<boolean> {
      done = true;
      const run = chain
        .then(() => store.clear())
        .then(
          () => true,
          () => false,
        );
      chain = run;
      return run;
    },
    get done() {
      return done;
    },
  };
}

/** What the sheet says about the draft: a calm word by the title, or the failure over the button. */
export const draftWords = (
  saveFailed: boolean,
): { titleEnd: string | undefined; problem: string | null } =>
  saveFailed
    ? { titleEnd: undefined, problem: t("newJob.draftNotSaved") }
    : { titleEnd: t("newJob.draftSaved"), problem: null };

export type DraftSaver = ReturnType<typeof createDraftSaver>;
