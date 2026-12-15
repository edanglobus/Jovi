// Spec: agent-os/specs/2026-12-15-0715-offline-moves (F15: today's schedule and its jobs are
// cached per person; a read with no network shows the saved copy under the offline card)
// The app has no component test runner, so these test the feature logic the screens call.
import type { ApiResult, Job, JobWork, MySchedule, ScheduleJob } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import {
  createSavedReads,
  readJobWork,
  readSchedule,
  SAVED_READS_KEY_PREFIX,
  type SavedReadsStorage,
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
  stuck: false,
});
const work = (id = JOB): JobWork => ({
  job: job(id),
  jobType: { name: "Car lockout", icon: "car" },
  customer: { name: "Dana", phone: "+15555550100" },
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
