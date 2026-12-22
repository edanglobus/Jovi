// Download my data (B324): the jobs Excel of every business at once; too big, one queued export per
// business. Both apps use these steps; saving the file and the words are each app's own.
// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens
import { exportJobs, type JobsExport, queueJobsExport } from "../contract/analytics";
import type { ApiClient, ApiResult } from "../contract/client";
import { listMyBusinesses } from "../contract/identity";
import type { BusinessActions } from "../permissions";

export interface MyDataState {
  /**
   * queued: the files are being built. queue_failed: some could not be asked for. too_big: the
   * person can't queue one anywhere. refused: a business gives no export. failed: anything else.
   */
  step: "idle" | "busy" | "done" | "queued" | "queue_failed" | "too_big" | "refused" | "failed";
  /** Businesses the message names: not included, refused or not asked for. Null: name not known. */
  leftOut: (string | null)[];
  notQueued: (string | null)[];
  /** Some file is being built: the person should wait for it before a delete. */
  hasQueued: boolean;
}

export interface MyDataDeps {
  api: Pick<ApiClient, "call">;
  /** From the token, display only: the API decides. */
  businesses: () => BusinessActions;
  newId: () => string;
  /** Saves or shares the file; throws when it can't. */
  save: (file: JobsExport) => Promise<void>;
  /** False once someone else, or no one, is signed in: then nothing more is sent or saved. */
  isSamePerson?: () => boolean;
}

const idle: MyDataState = { step: "idle", leftOut: [], notQueued: [], hasQueued: false };

export function createMyDataSteps(deps: MyDataDeps) {
  let state = idle;
  /** The export of each business, with the id it keeps through Try again and Download again. */
  const exports = new Map<string, { id: string; isQueued: boolean }>();
  let names: Map<string, string> | null = null;
  const listeners = new Set<() => void>();
  const isSamePerson = deps.isSamePerson ?? (() => true);

  const set = (next: Partial<MyDataState>) => {
    const hasQueued = [...exports.values()].some((one) => one.isQueued);
    state = { ...idle, hasQueued, ...next };
    for (const listener of listeners) listener();
  };

  /** The names of these businesses; a read that fails leaves them unnamed, never the flow. */
  async function namesOf(ids: string[]): Promise<(string | null)[]> {
    if (ids.length > 0 && !names && isSamePerson()) {
      const answer = await deps.api.call(listMyBusinesses, {}).catch(() => null);
      if (answer?.ok) names = new Map(answer.value.businesses.map((b) => [b.id, b.name]));
    }
    return ids.map((id) => names?.get(id) ?? null);
  }

  const idsWhere = (wanted: (actions: readonly string[]) => boolean) =>
    Object.entries(deps.businesses())
      .filter(([, actions]) => wanted(actions))
      .map(([id]) => id);

  async function queueAll() {
    const failed: string[] = [];
    for (const [businessId, one] of exports) {
      if (one.isQueued) continue;
      if (!isSamePerson()) return set(idle);
      const body = { id: one.id, businessId };
      const answer = await deps.api.call(queueJobsExport, { body }).catch(() => null);
      if (answer?.ok) one.isQueued = true;
      else failed.push(businessId);
    }
    const notQueued = await namesOf(failed);
    const leftOut = await namesOf(idsWhere((actions) => !actions.includes("export.run")));
    set({ step: failed.length > 0 ? "queue_failed" : "queued", leftOut, notQueued });
  }

  async function refused(answer: Extract<ApiResult<unknown>, { ok: false }>) {
    const { code } = answer.error;
    if (code === "permission_denied") {
      const ids = idsWhere((a) => a.includes("job.view_all") && !a.includes("export.run"));
      return set({ step: "refused", leftOut: await namesOf(ids) });
    }
    if (code !== "export_too_large") return set({ step: "failed" });
    const ids = idsWhere((actions) => actions.includes("export.run"));
    if (ids.length === 0) return set({ step: "too_big" });
    for (const id of ids) {
      if (!exports.has(id)) exports.set(id, { id: deps.newId(), isQueued: false });
    }
    return queueAll();
  }

  async function download() {
    const answer = await deps.api.call(exportJobs, { body: {} });
    if (!isSamePerson()) return set(idle);
    if (!answer.ok) return refused(answer);
    await deps.save(answer.value);
    set({ step: "done" });
  }

  /** One at a time; a throw (the disk is full, a locked keychain) reads as a failure. */
  async function runOnce(work: () => Promise<void>) {
    if (state.step === "busy" || !isSamePerson()) return;
    set({ step: "busy" });
    try {
      await work();
    } catch {
      set({ step: "failed" });
    }
  }

  return {
    state: (): MyDataState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    download: () => runOnce(download),
    /** After a failure: only the exports not asked for yet, each with its own id, or the file again. */
    tryAgain: () => runOnce(state.step === "queue_failed" ? queueAll : download),
  };
}

export type MyDataSteps = ReturnType<typeof createMyDataSteps>;
