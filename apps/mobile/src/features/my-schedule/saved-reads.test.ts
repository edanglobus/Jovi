// Spec: agent-os/specs/2026-12-15-0715-offline-moves (F15: today's schedule and its jobs are
// cached per person; a read with no network shows the saved copy under the offline card)
// The app has no component test runner, so these test the feature logic the screens call.
import type { ApiResult, Job, JobWork, MySchedule, ScheduleJob, SessionState } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  clearSavedReadsExcept,
  createSavedReads,
  readJobWork,
  readSchedule,
  SAVED_READS_INDEX_KEY,
  SAVED_READS_KEY_PREFIX,
  SAVED_READS_MAX_AGE_MS,
  type SavedReadsStorage,
  watchSavedReads,
} from "./saved-reads";
import { scheduleState, scheduleView } from "./schedule";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const KEY_PRO = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const OTHER_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";

const row: ScheduleJob = {
  id: JOB,
  businessId: KEY_PRO,
  status: "accepted",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  address: "1 Main St",
  start: "2026-12-15T19:00:00.000Z",
  scheduledAt: "2026-12-15T19:00:00.000Z",
  minutes: 30,
  day: "2026-12-15",
};
const schedule: MySchedule = {
  businesses: [{ id: KEY_PRO, name: "Key Pro", timeZone: "America/New_York", today: "2026-12-15" }],
  jobs: [row],
};
const job = (id: string): Job => ({
  id,
  businessId: KEY_PRO,
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  status: "accepted",
  techId: ANN,
  address: "1 Main St",
  scheduledAt: null,
  urgent: false,
  quotedPriceCents: null,
  leadSource: null,
  notes: null,
  customFields: {},
  createdAt: "2026-12-14T03:00:00.000Z",
  number: 1001,
  stuck: false,
  durationMinutes: 60,
});
const work = (id = JOB): JobWork => ({
  job: job(id),
  jobType: { name: "Car lockout", icon: "car" },
  customFieldList: [],
  customer: { name: "Dana", phone: "+15555550100", email: null },
});

const ok = <T>(value: T): ApiResult<T> => ({ ok: true, value });
const offline = {
  ok: false as const,
  status: 503,
  error: { code: "service_unavailable", message: "offline" },
};

function memoryStorage(): SavedReadsStorage & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
}

const viewOf = (read: { value: MySchedule; saved: boolean }) => {
  const state = scheduleState({ isPending: false, hasData: true, offline: read.saved });
  return scheduleView({ state, hasData: true, groups: read.value.jobs.length, chips: 0 });
};

describe("cached reads", () => {
  it("Given a schedule read once, when it is read again with no network, then the saved schedule shows under the offline card", async () => {
    const reads = createSavedReads(memoryStorage(), ANN);
    await readSchedule(async () => ok(schedule), reads);

    const again = await readSchedule(async () => offline, reads);

    expect(again).toEqual({ value: schedule, saved: true });
    expect(viewOf(again)).toMatchObject({ card: null, offlineNote: true, agenda: true });
  });

  it("Given a schedule read with the network, when it shows, then it is the API's answer with no offline card", async () => {
    const reads = createSavedReads(memoryStorage(), ANN);

    const read = await readSchedule(async () => ok(schedule), reads);

    expect(read).toEqual({ value: schedule, saved: false });
    expect(viewOf(read).offlineNote).toBe(false);
  });

  it("Given a job on the saved schedule read once, when its job screen opens with no network, then the saved job shows and its next step can be marked", async () => {
    const storage = memoryStorage();
    const reads = createSavedReads(storage, ANN);
    await readSchedule(async () => ok(schedule), reads);
    await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);

    // The app was closed and opened again with no network.
    const read = await readJobWork(
      async () => offline,
      createSavedReads(storage, ANN),
      KEY_PRO,
      JOB,
    );

    expect(read).toEqual({ value: work(), saved: true });
    // The job screen's next step comes from this status (tech-job work.ts nextStep).
    expect(read.value.job.status).toBe("accepted");
  });

  it("Given a job not on the saved schedule, when its job screen opens with no network, then nothing of it was kept and the offline state shows", async () => {
    const reads = createSavedReads(memoryStorage(), ANN);
    await readSchedule(async () => ok(schedule), reads);
    await readJobWork(async () => ok(work(OTHER_JOB)), reads, KEY_PRO, OTHER_JOB);

    const read = readJobWork(async () => offline, reads, KEY_PRO, OTHER_JOB);

    await expect(read).rejects.toMatchObject({ code: "service_unavailable" });
    expect(await reads.job(KEY_PRO, OTHER_JOB)).toBeNull();
  });

  it("Given no saved schedule, when it is read with no network, then the offline state shows as today", async () => {
    const reads = createSavedReads(memoryStorage(), ANN);

    const read = readSchedule(async () => offline, reads);

    await expect(read).rejects.toMatchObject({ code: "service_unavailable" });
    const state = scheduleState({ isPending: false, hasData: false, offline: true });
    expect(scheduleView({ state, hasData: false, groups: 0, chips: 0 }).card).toBe("offline");
  });

  it("Given broken saved data, when the schedule is read with no network, then the offline state shows and nothing crashes", async () => {
    const storage = memoryStorage();
    const reads = createSavedReads(storage, ANN);
    await readSchedule(async () => ok(schedule), reads);
    for (const key of storage.values.keys()) storage.values.set(key, "{oops");

    const read = readSchedule(async () => offline, createSavedReads(storage, ANN));

    await expect(read).rejects.toMatchObject({ code: "service_unavailable" });
  });

  // B185: jobs saved before the app update have no number; the update must not lose the schedule.
  it("Given a job saved before the app update (no number), when read with no network, then the schedule still shows and only that job is gone", async () => {
    const storage = memoryStorage();
    const reads = createSavedReads(storage, ANN);
    await readSchedule(async () => ok(schedule), reads);
    await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);
    const key = `${SAVED_READS_KEY_PREFIX}.${ANN}`;
    const saved = JSON.parse(storage.values.get(key) ?? "null");
    delete saved.jobs[`${KEY_PRO}.${JOB}`].work.job.number;
    storage.values.set(key, JSON.stringify(saved));
    const after = createSavedReads(storage, ANN);

    const read = await readSchedule(async () => offline, after);

    expect(read).toEqual({ value: schedule, saved: true });
    expect(await after.job(KEY_PRO, JOB)).toBeNull();
  });

  it("Given saved reads, when the person signs out, then none of them shows", async () => {
    const storage = memoryStorage();
    const reads = createSavedReads(storage, ANN);
    await readSchedule(async () => ok(schedule), reads);
    await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);

    await reads.clear();

    const after = createSavedReads(storage, ANN);
    expect(await after.schedule()).toBeNull();
    expect(await after.job(KEY_PRO, JOB)).toBeNull();
    expect([...storage.values.keys()].filter((k) => k.startsWith(SAVED_READS_KEY_PREFIX))).toEqual(
      [],
    );
  });

  it("Given saved reads, when another person signs in, then none of them shows", async () => {
    const storage = memoryStorage();
    const reads = createSavedReads(storage, ANN);
    await readSchedule(async () => ok(schedule), reads);
    await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);
    const olive = createSavedReads(storage, OLIVE);

    const read = readSchedule(async () => offline, olive);

    await expect(read).rejects.toMatchObject({ code: "service_unavailable" });
    expect(await olive.schedule()).toBeNull();
    expect(await olive.job(KEY_PRO, JOB)).toBeNull();
  });
});

describe("permissions", () => {
  it("Given a tech's saved reads, when a different user signs in on the phone, then they are not shown", async () => {
    const storage = memoryStorage();
    await readSchedule(async () => ok(schedule), createSavedReads(storage, ANN));
    const olive = createSavedReads(storage, OLIVE);

    const read = readJobWork(async () => offline, olive, KEY_PRO, JOB);

    await expect(read).rejects.toMatchObject({ code: "service_unavailable" });
  });
});

const HOUR = 60 * 60 * 1000;
const savedKeys = (storage: { values: Map<string, string> }) =>
  [...storage.values.keys()].filter((k) => k.startsWith(SAVED_READS_KEY_PREFIX));

describe("age limit", () => {
  // The longest life of a copy, from saving: a phone with no network can't hear about a cancel.
  it("Given the limit, when it is read, then it is 24 hours", () => {
    expect(SAVED_READS_MAX_AGE_MS).toBe(24 * HOUR);
  });

  it("Given a schedule and job saved 23 hours ago, when read with no network, then they show", async () => {
    const storage = memoryStorage();
    let now = 1_000 * HOUR;
    const reads = createSavedReads(storage, ANN, () => now);
    await readSchedule(async () => ok(schedule), reads);
    await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);
    now += 23 * HOUR;

    expect((await readSchedule(async () => offline, reads)).value).toEqual(schedule);
    expect((await readJobWork(async () => offline, reads, KEY_PRO, JOB)).value).toEqual(work());
  });

  it("Given a schedule saved more than 24 hours ago, when read with no network, then nothing shows and the saved copy is removed", async () => {
    const storage = memoryStorage();
    let now = 1_000 * HOUR;
    const reads = createSavedReads(storage, ANN, () => now);
    await readSchedule(async () => ok(schedule), reads);
    await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);
    now += 24 * HOUR + 1;

    await expect(readSchedule(async () => offline, reads)).rejects.toMatchObject({
      code: "service_unavailable",
    });
    expect(await reads.job(KEY_PRO, JOB)).toBeNull();
    expect(savedKeys(storage)).toEqual([]);
  });

  it("Given a fresh schedule and a job saved more than 24 hours ago, when the job is read with no network, then it does not show and leaves the phone", async () => {
    const storage = memoryStorage();
    let now = 1_000 * HOUR;
    const reads = createSavedReads(storage, ANN, () => now);
    await readSchedule(async () => ok(schedule), reads);
    await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);
    now += 20 * HOUR;
    await readSchedule(async () => ok(schedule), reads);
    now += 5 * HOUR;

    await expect(readJobWork(async () => offline, reads, KEY_PRO, JOB)).rejects.toMatchObject({
      code: "service_unavailable",
    });
    expect(await reads.schedule()).toEqual(schedule);
    expect([...storage.values.values()].join()).not.toContain("+15555550100");
  });

  it("Given a saved copy whose saved time is later than now (clock turned back), when read with no network, then nothing shows and the saved copy is removed", async () => {
    const storage = memoryStorage();
    let now = 1_000 * HOUR;
    const reads = createSavedReads(storage, ANN, () => now);
    await readSchedule(async () => ok(schedule), reads);
    await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);
    now -= 1;

    await expect(readSchedule(async () => offline, reads)).rejects.toMatchObject({
      code: "service_unavailable",
    });
    expect(savedKeys(storage)).toEqual([]);
  });
});

describe("what is saved", () => {
  it("Given a job that is not active (done or canceled), when it is read with the network, then it is not saved and its old copy leaves the phone", async () => {
    for (const status of ["done", "canceled"] as const) {
      const storage = memoryStorage();
      const reads = createSavedReads(storage, ANN);
      await readSchedule(async () => ok(schedule), reads);
      await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);
      const closed = { ...work(), job: { ...job(JOB), status } };

      await readJobWork(async () => ok(closed), reads, KEY_PRO, JOB);

      expect(await reads.job(KEY_PRO, JOB)).toBeNull();
      expect([...storage.values.values()].join()).not.toContain("+15555550100");
    }
  });

  it("Given a read in flight when the person signs out, when its answer comes back, then nothing is saved", async () => {
    const storage = memoryStorage();
    let signedInAsAnn = true;
    const reads = createSavedReads(storage, ANN, Date.now, () => signedInAsAnn);

    await readSchedule(async () => {
      signedInAsAnn = false;
      return ok(schedule);
    }, reads);

    expect(savedKeys(storage)).toEqual([]);
  });
});

/** A session like the auth feature's: loading until started. */
function fakeSession(first: SessionState = { status: "loading" }) {
  let state = first;
  const listeners = new Set<() => void>();
  return {
    state: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next: SessionState) {
      state = next;
      for (const listener of listeners) listener();
    },
  };
}
const signedIn = (userId: string): SessionState => ({
  status: "signed_in",
  session: { userId, accessToken: `token-${userId}` },
});

describe("cleared on the phone", () => {
  it("Given Ann's saved reads and the app was killed before they were cleared, when it starts signed out, then they are removed once the session loads", async () => {
    const storage = memoryStorage();
    await readSchedule(async () => ok(schedule), createSavedReads(storage, ANN));
    const session = fakeSession();

    const watch = watchSavedReads(storage, session);
    expect(savedKeys(storage)).not.toEqual([]);
    session.set({ status: "signed_out" });
    await watch.settled();

    expect(savedKeys(storage)).toEqual([]);
  });

  it("Given Ann's and Olive's saved reads, when the code loads while Olive is signed in, then Ann's are removed and Olive's stay", async () => {
    const storage = memoryStorage();
    await readSchedule(async () => ok(schedule), createSavedReads(storage, ANN));
    await readSchedule(async () => ok(schedule), createSavedReads(storage, OLIVE));

    const watch = watchSavedReads(storage, fakeSession(signedIn(OLIVE)));
    await watch.settled();

    expect(await createSavedReads(storage, ANN).schedule()).toBeNull();
    expect(await createSavedReads(storage, OLIVE).schedule()).toEqual(schedule);
    expect(JSON.parse(storage.values.get(SAVED_READS_INDEX_KEY) ?? "[]")).toEqual([OLIVE]);
  });

  it("Given Ann signed in with saved reads, when she signs out, then they are removed", async () => {
    const storage = memoryStorage();
    const session = fakeSession(signedIn(ANN));
    const watch = watchSavedReads(storage, session);
    await readSchedule(async () => ok(schedule), createSavedReads(storage, ANN));

    session.set({ status: "signed_out" });
    await watch.settled();

    expect(savedKeys(storage)).toEqual([]);
  });

  it("Given removing Ann's saved reads fails once, when the next clear runs, then they are removed then", async () => {
    const storage = memoryStorage();
    await readSchedule(async () => ok(schedule), createSavedReads(storage, ANN));
    const remove = storage.removeItem;
    storage.removeItem = async () => {
      throw new Error("keychain locked");
    };

    await clearSavedReadsExcept(storage, null);
    storage.removeItem = remove;
    expect(savedKeys(storage).length).toBeGreaterThan(0);

    await clearSavedReadsExcept(storage, null);
    expect(savedKeys(storage)).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-23-0008-contact-ends-at-close (B433), "Phone".
const both: MySchedule = {
  ...schedule,
  jobs: [row, { ...row, id: OTHER_JOB, address: "9 Elm St" }],
};
const without: MySchedule = { ...both, jobs: both.jobs.filter((one) => one.id !== JOB) };
const gone = (code: string) => ({
  ok: false as const,
  status: 404,
  error: { code, message: code },
});

/** A phone that holds the schedule with two jobs, both read once. */
async function savedShop() {
  const storage = memoryStorage();
  const reads = createSavedReads(storage, ANN);
  await readSchedule(async () => ok(both), reads);
  await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);
  await readJobWork(async () => ok(work(OTHER_JOB)), reads, KEY_PRO, OTHER_JOB);
  return { storage, reads };
}

/** A read on its way: `answer` ends it. */
function pending<T>() {
  let answer: (result: ApiResult<T>) => void = () => undefined;
  const result = new Promise<ApiResult<T>>((resolve) => {
    answer = resolve;
  });
  return { fetch: () => result, answer: (value: T) => answer(ok(value)) };
}

const stored = (storage: { values: Map<string, string> }) => [...storage.values.values()].join();

describe("a job leaves the phone", () => {
  it("Given a saved job, when the API takes its close, then its schedule row and saved job leave the phone, and with no network neither shows", async () => {
    const { storage, reads } = await savedShop();

    await reads.leave(KEY_PRO, JOB);

    const after = createSavedReads(storage, ANN);
    expect(await readSchedule(async () => offline, after)).toEqual({ value: without, saved: true });
    await expect(readJobWork(async () => offline, after, KEY_PRO, JOB)).rejects.toMatchObject({
      code: "service_unavailable",
    });
    expect(stored(storage)).not.toContain(JOB);
  });

  it("Given a saved job, when its read answers `not_found`, `permission_denied` or `no_business`, then it leaves the copy and the page shows gone; other saved jobs stay", async () => {
    for (const code of ["not_found", "permission_denied", "no_business"]) {
      const { reads } = await savedShop();

      const read = readJobWork(async () => gone(code), reads, KEY_PRO, JOB);

      await expect(read).rejects.toMatchObject({ code });
      expect(await reads.job(KEY_PRO, JOB)).toBeNull();
      expect(await reads.schedule()).toEqual(without);
      expect(await reads.job(KEY_PRO, OTHER_JOB)).toEqual(work(OTHER_JOB));
    }
  });

  it("Given a saved job, when its read answers `internal_error` or finds no network, then the copy stays", async () => {
    const { reads } = await savedShop();

    const failed = readJobWork(async () => gone("internal_error"), reads, KEY_PRO, JOB);
    await expect(failed).rejects.toMatchObject({ code: "internal_error" });
    const noNetwork = await readJobWork(async () => offline, reads, KEY_PRO, JOB);

    expect(noNetwork).toEqual({ value: work(), saved: true });
    expect(await reads.schedule()).toEqual(both);
  });

  it("Given a saved schedule, when its read answers `permission_denied` or `no_business`, then the whole copy leaves the phone", async () => {
    for (const code of ["permission_denied", "no_business"]) {
      const { storage, reads } = await savedShop();

      const read = readSchedule(async () => gone(code), reads);

      await expect(read).rejects.toMatchObject({ code });
      expect(await reads.schedule()).toBeNull();
      expect(await reads.job(KEY_PRO, OTHER_JOB)).toBeNull();
      expect([...storage.values.keys()]).toEqual([]);
    }
  });

  it("Given a schedule or job read that started before the job left, when its answer comes after, then the job does not come back", async () => {
    const { reads } = await savedShop();
    const lateSchedule = pending<MySchedule>();
    const lateJob = pending<JobWork>();
    const scheduleRead = readSchedule(lateSchedule.fetch, reads);
    const jobRead = readJobWork(lateJob.fetch, reads, KEY_PRO, JOB);
    await reads.leave(KEY_PRO, JOB);

    lateSchedule.answer(both);
    await scheduleRead;
    lateJob.answer(work());
    await jobRead;

    expect(await reads.schedule()).toEqual(without);
    expect(await reads.job(KEY_PRO, JOB)).toBeNull();
  });

  it("Given two reads of one job, when the one that started first answers last, then the newer answer stays", async () => {
    const { reads } = await savedShop();
    const older = pending<JobWork>();
    const newer = pending<JobWork>();
    const onTheWay: JobWork = { ...work(), job: { ...job(JOB), status: "on_the_way" } };
    const first = readJobWork(older.fetch, reads, KEY_PRO, JOB);
    const second = readJobWork(newer.fetch, reads, KEY_PRO, JOB);

    newer.answer(onTheWay);
    await second;
    older.answer(work());
    await first;

    expect(await reads.job(KEY_PRO, JOB)).toEqual(onTheWay);
  });

  it("Given a job that left and is given to the tech again, when a new read answers it, then it is saved", async () => {
    const { reads } = await savedShop();
    await reads.leave(KEY_PRO, JOB);

    await readSchedule(async () => ok(both), reads);
    await readJobWork(async () => ok(work()), reads, KEY_PRO, JOB);

    expect(await reads.schedule()).toEqual(both);
    expect(await reads.job(KEY_PRO, JOB)).toEqual(work());
  });

  it("Given two saves at the same time, then both are in the copy", async () => {
    const reads = createSavedReads(memoryStorage(), ANN);
    await readSchedule(async () => ok(both), reads);

    await Promise.all([
      readJobWork(async () => ok(work()), reads, KEY_PRO, JOB),
      readJobWork(async () => ok(work(OTHER_JOB)), reads, KEY_PRO, OTHER_JOB),
    ]);

    expect(await reads.job(KEY_PRO, JOB)).toEqual(work());
    expect(await reads.job(KEY_PRO, OTHER_JOB)).toEqual(work(OTHER_JOB));
  });

  it("Given the phone can't write when the job leaves, then the job still does not show while the app runs, and the next good change removes it", async () => {
    const { storage, reads } = await savedShop();
    const { setItem, removeItem } = storage;
    const locked = async () => {
      throw new Error("keychain locked");
    };
    storage.setItem = locked;
    storage.removeItem = locked;

    await reads.leave(KEY_PRO, JOB);
    const whileLocked = [await reads.schedule(), await reads.job(KEY_PRO, JOB)];
    storage.setItem = setItem;
    storage.removeItem = removeItem;
    await readJobWork(async () => ok(work(OTHER_JOB)), reads, KEY_PRO, OTHER_JOB);

    expect(whileLocked).toEqual([without, null]);
    expect(stored(storage)).not.toContain(JOB);
  });
});
