// Spec: agent-os/specs/2027-01-02-0900-opening-the-app (B1030): the app opens on the saved schedule.
import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { leaveSavedReads, openWithSavedSchedule } from "./hooks/phone-reads";
import { scheduleKeyOf, workKeyOf } from "./schedule-read";

const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const SAVED_AT = Date.now() - 60_000;
const NOON = Date.parse("2026-12-15T17:00:00.000Z");

const phone = vi.hoisted(() => ({ kept: new Map<string, string>() }));
vi.mock("../auth", () => ({
  api: {},
  ApiFailure: class extends Error {},
  deviceStorage: {
    getItem: async (key: string) => phone.kept.get(key) ?? null,
    setItem: async (key: string, value: string) => void phone.kept.set(key, value),
    removeItem: async (key: string) => void phone.kept.delete(key),
  },
  onSignOut: () => undefined,
  sessionStore: {
    state: () => ({
      status: "signed_in",
      session: { userId: "0193b6a0-7c00-7000-8000-0000000000a1", accessToken: "token" },
    }),
    subscribe: () => () => undefined,
  },
}));

const row = {
  id: JOB,
  businessId: A,
  status: "accepted",
  urgent: false,
  jobType: { name: "Car lockout", icon: "car" },
  address: "1 Main St",
  start: "2026-12-15T19:00:00.000Z",
  scheduledAt: "2026-12-15T19:00:00.000Z",
  minutes: 30,
  day: "2026-12-15",
};
const schedule = {
  businesses: [{ id: A, name: "Key Pro", timeZone: "America/New_York", today: "2026-12-15" }],
  jobs: [row],
};
const open = async (now = NOON) => {
  const client = new QueryClient();
  await openWithSavedSchedule(client, ANN, now);
  const state = client.getQueryState(scheduleKeyOf(ANN));
  const work = client.getQueryState(workKeyOf(ANN, row));
  client.clear();
  return { state, work };
};

beforeEach(() => {
  phone.kept.set(
    `jovi.savedReads.${ANN}`,
    JSON.stringify({ savedAt: SAVED_AT, schedule, jobs: {} }),
  );
});

describe("The app opens on the saved schedule", () => {
  it("Given a schedule saved today, then it is there with its time, as a read that worked", async () => {
    const { state } = await open();
    expect(state).toMatchObject({
      status: "success",
      dataUpdatedAt: SAVED_AT,
      data: { value: { jobs: [{ id: JOB }] }, saved: false },
    });
  });

  it("Given one of another day, then it is not", async () => {
    expect((await open(NOON + 13 * 60 * 60 * 1000)).state).toBeUndefined();
  });

  it("Given a job that was closed or handed back, then it is not there", async () => {
    await leaveSavedReads(ANN, A, JOB);
    const { state, work } = await open();
    expect(state?.data).toMatchObject({ value: { jobs: [] } });
    expect(work).toBeUndefined();
  });
});
