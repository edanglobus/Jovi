// Spec: agent-os/specs/2026-12-14-1150-create-job-screen ("draft is cleared" once the job is created)
import { describe, expect, it } from "vitest";
import { createDraftSaver } from "./draft-saver";
import { emptyDraft, type NewJobDraft } from "./form";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const draft = (phone: string): NewJobDraft => ({ ...emptyDraft(JOB), phone });

/** A store whose writes finish only when the test lets them, to show the order. */
function slowStore(failClear = false) {
  const log: string[] = [];
  const waiting: Array<() => void> = [];
  const later = (entry: string, fail = false) =>
    new Promise<void>((resolve, reject) => {
      log.push(`start ${entry}`);
      waiting.push(() => {
        log.push(`end ${entry}`);
        if (fail) reject(new Error("keychain locked"));
        else resolve();
      });
    });
  return {
    log,
    /** Lets each write finish in turn; a queued write starts only after the one before. */
    async flush() {
      const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
      await tick();
      while (waiting.length > 0) {
        waiting.shift()?.();
        await tick();
      }
    },
    save: (saved: NewJobDraft) => later(`save ${saved.phone}`),
    clear: () => later("clear", failClear),
  };
}

describe("draft saver", () => {
  it("Given two saves and the clear close together, when they run, then each waits for the one before", async () => {
    const store = slowStore();
    const saver = createDraftSaver(store);
    void saver.save(draft("1"));
    void saver.save(draft("2"));
    const cleared = saver.finish();
    await store.flush();

    expect(await cleared).toBe(true);
    expect(store.log).toEqual([
      "start save 1",
      "end save 1",
      "start save 2",
      "end save 2",
      "start clear",
      "end clear",
    ]);
  });

  it("Given the job was created, when a late keystroke saves, then the draft is not written again", async () => {
    const store = slowStore();
    const saver = createDraftSaver(store);
    const cleared = saver.finish();
    void saver.save(draft("late"));
    await store.flush();

    expect(await cleared).toBe(true);
    expect(store.log).toEqual(["start clear", "end clear"]);
    expect(saver.done).toBe(true);
  });

  it("Given the clear fails, when the job was created, then finish answers false and does not throw", async () => {
    const store = slowStore(true);
    const cleared = createDraftSaver(store).finish();
    await store.flush();

    expect(await cleared).toBe(false);
  });

  it("Given a save fails, when it runs, then it answers false and the next save still runs", async () => {
    let calls = 0;
    const saver = createDraftSaver({
      save: async () => {
        calls += 1;
        if (calls === 1) throw new Error("keychain locked");
      },
      clear: async () => undefined,
    });
    expect(await saver.save(draft("1"))).toBe(false);
    expect(await saver.save(draft("2"))).toBe(true);
  });
});
