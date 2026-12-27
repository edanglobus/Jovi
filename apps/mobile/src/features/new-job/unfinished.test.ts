// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order (B858): Finish later.
import type { SessionState } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  createDraftStore,
  createUnfinishedJobs,
  DRAFT_MAX_AGE_MS,
  followDrafts,
  watchDrafts,
} from "./draft-store";
import { A, B, filled, JOB, MIKE, memoryStorage, NOW, OWNER, TWO_PM } from "./fake-new-job";
import { emptyDraft, type NewJobDraft } from "./form";
import { unfinishedLine, unfinishedTitle } from "./unfinished";

const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c2";
const maria = filled({ customerName: "Maria Lopez" });
const tom: NewJobDraft = { ...emptyDraft(OTHER_JOB), phone: "718-555-0142" };

function setUp(now = () => 1_000) {
  const storage = memoryStorage();
  return {
    storage,
    own: createDraftStore(storage, OWNER, A, now),
    unfinished: createUnfinishedJobs(storage, OWNER, now),
  };
}

describe("Finish later", () => {
  it("Given something typed, when Finish later is pressed, then it waits aside and New job opens empty", async () => {
    const { own, unfinished } = setUp();
    await own.save(maria);

    await unfinished.finishLater(A);

    expect(await own.load()).toBeNull();
    expect(await unfinished.list([A])).toEqual([{ businessId: A, draft: maria, isAside: true }]);
  });

  it("Given two that wait, when one is opened, then it is back as it was and the other still waits", async () => {
    let clock = 1_000;
    const { own, unfinished } = setUp(() => clock++);
    await own.save(maria);
    await unfinished.finishLater(A);
    await own.save(tom);

    await unfinished.resume(A, maria.id);

    expect(await own.load()).toEqual(maria);
    expect(await unfinished.list([A])).toEqual([
      { businessId: A, draft: tom, isAside: true },
      { businessId: A, draft: maria, isAside: false },
    ]);
  });

  it("Given one is opened twice, then nothing is lost", async () => {
    const { own, unfinished } = setUp();
    await own.save(maria);
    await unfinished.finishLater(A);

    await unfinished.resume(A, maria.id);
    await unfinished.resume(A, maria.id);

    expect(await own.load()).toEqual(maria);
  });

  it("Given the job is made or thrown away, then it is gone, and whoever watches is told each time", async () => {
    const { own, unfinished } = setUp();
    let told = 0;
    const stop = watchDrafts(() => {
      told += 1;
    });

    await own.save(maria);
    await own.clear();
    const left = await unfinished.list([A]);
    stop();
    await own.save(maria);

    expect(left).toEqual([]);
    expect(told).toBe(2);
  });

  it("Given a business without `job.create`, or another person, then its jobs are not listed", async () => {
    const { own, unfinished, storage } = setUp();
    await own.save(maria);

    expect(await unfinished.list([B])).toEqual([]);
    expect(await createUnfinishedJobs(storage, MIKE, () => 1_000).list([A])).toEqual([]);
  });

  it("Given 24 hours, then a job put aside is not listed any more", async () => {
    let clock = 0;
    const { own, unfinished } = setUp(() => clock);
    await own.save(maria);
    await unfinished.finishLater(A);
    clock = DRAFT_MAX_AGE_MS + 1;

    expect(await unfinished.list([A])).toEqual([]);
  });

  it("Given sign out, another person or a deleted account, then none of them is left on the phone", async () => {
    const signedIn = (userId: string) =>
      ({ status: "signed_in", session: { userId } }) as unknown as SessionState;
    const leave = {
      signOut: async (act: Acts) => act.signOut(),
      another: async (act: Acts) => act.become(signedIn(MIKE)),
      deleted: async (act: Acts) => act.wipe(OWNER),
    };
    interface Acts {
      signOut: () => Promise<void>;
      become: (state: SessionState) => void;
      wipe: (userId: string) => Promise<void>;
    }
    const left: number[] = [];
    for (const go of Object.values(leave)) {
      const { storage, own, unfinished } = setUp();
      await own.save(maria);
      await unfinished.finishLater(A);
      await own.save(tom);
      let state = signedIn(OWNER);
      let listen: () => void = () => undefined;
      const steps: Pick<Acts, "signOut" | "wipe"> = {
        signOut: async () => undefined,
        wipe: async () => undefined,
      };
      const drafts = followDrafts(storage, {
        session: {
          state: () => state,
          subscribe: (run) => {
            listen = run as () => void;
            return () => undefined;
          },
        },
        onSignOut: (step) => {
          steps.signOut = step;
          return () => undefined;
        },
        onAccountWipe: (step) => {
          steps.wipe = step;
          return () => undefined;
        },
        now: () => 1_000,
      });
      await drafts.settled();
      expect(storage.values.size).toBe(3);

      await go({
        signOut: () => {
          state = { status: "signed_out" } as SessionState;
          return steps.signOut();
        },
        become: (next) => {
          state = next;
          listen();
        },
        wipe: (userId) => steps.wipe(userId),
      });
      await drafts.settled();
      left.push(storage.values.size);
    }

    expect(left).toEqual([0, 0, 0]);
  });
});

describe("the words on Today", () => {
  it("Given what is typed, then the title is the name, else the address, else the number", () => {
    const drafts = [maria, filled(), tom];

    expect(drafts.map(unfinishedTitle)).toEqual(["Maria Lopez", "12 Oak St", "718-555-0142"]);
  });

  it("Given what is missing, then the line says the first of it", () => {
    const drafts = [
      { ...emptyDraft(JOB), customerName: "Maria" },
      tom,
      { ...tom, street: "9 Oak Ave" },
      filled({ when: "today", scheduledAt: "2026-12-14T20:00:00.000Z" }),
      filled({ when: "today", scheduledAt: TWO_PM }),
    ];

    expect(drafts.map((draft) => unfinishedLine(draft, NOW))).toEqual([
      "Still needs a phone",
      "Still needs an address",
      "Still needs a job type",
      "Still needs a later time",
      "Almost done",
    ]);
  });
});
