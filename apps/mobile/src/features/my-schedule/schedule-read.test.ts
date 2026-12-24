// Spec: agent-os/specs/2026-12-24-0040-phone-today-v4 (B352): when the schedule is asked, what stays after a
// refusal, and the My schedule row of Today.
//
// Assumed door: `./schedule-read` has scheduleOptions(read, userId, { focused, appActive }), query options over
// `read(userId)` (readMySchedule of hooks/phone-reads.ts); data is its Read, or `{ refused: code }` after a
// 403 or 404, never an error. `./schedule` has myScheduleRow(earlier): { title, line, href }, `line` or null.
import { ApiFailure, type MySchedule, type ScheduleJob } from "@jovi/shared";
import { environmentManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dropEarlierRow } from "./earlier-rows";
import type { Read } from "./saved-reads";

const load = () => import("./schedule-read");
const wait = (ms = 5) => vi.advanceTimersByTimeAsync(ms);
const front = { focused: true, appActive: true };
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const DAN = "0193b6a0-7c00-7000-8000-0000000000a3";
const KEY_PRO = "0193b6a0-7c00-7000-8000-00000000000a";

const job: ScheduleJob = {
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  businessId: KEY_PRO,
  status: "accepted",
  urgent: false,
  jobType: { name: "Lockout", icon: "key" },
  address: "12 Oak St",
  start: "2026-12-22T16:30:00.000Z",
  scheduledAt: "2026-12-22T16:30:00.000Z",
  minutes: 60,
  day: "2026-12-22",
};
const value: MySchedule = {
  businesses: [{ id: KEY_PRO, name: "Key Pro", timeZone: "America/Chicago", today: "2026-12-22" }],
  jobs: [job],
};

let client: QueryClient;
beforeEach(() => {
  vi.useFakeTimers();
  // TanStack Query sets no timers in node, which it takes for a server.
  environmentManager.setIsServer(() => false);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  client.clear();
  vi.useRealTimers();
});

async function openToday(view = front) {
  const { scheduleOptions } = await load();
  const asked: string[] = [];
  const world: { answer: Read<MySchedule> | Error } = { answer: { value, saved: false } };
  const readOf = async (userId: string) => {
    asked.push(userId);
    if (world.answer instanceof Error) throw world.answer;
    return world.answer;
  };
  const observer = new QueryObserver(client, scheduleOptions(readOf, ANN, view));
  observer.subscribe(() => undefined);
  await wait();
  return {
    asked,
    world,
    held: () => JSON.stringify(observer.getCurrentResult().data ?? null),
    refetch: () => observer.refetch(),
    move: async (change: Partial<typeof front>) => {
      observer.setOptions(scheduleOptions(readOf, ANN, { ...front, ...change }));
      await wait();
    },
  };
}

describe("the schedule's read", () => {
  it.each([{ focused: false }, { appActive: false }])(
    "Given Today or the app comes to the front, then the schedule is read at once, then every 15 s; in the background nothing is asked (%o)",
    async (away) => {
      const today = await openToday({ ...front, ...away });
      await wait(60_000);
      const inBackground = today.asked.length;

      await today.move(front);
      const atOnce = [...today.asked];
      await wait(15_000);

      expect(inBackground).toBe(0);
      expect(atOnce).toEqual([ANN]);
      expect(today.asked).toHaveLength(2);
    },
  );

  it.each(["permission_denied", "not_found", "no_business"])(
    "Given the schedule answers 403 or 404 (%s) after it showed, then its addresses leave the screen and don't come back when the next read gets no answer",
    async (code) => {
      const today = await openToday();
      const before = today.held();
      today.world.answer = new ApiFailure(code);
      await today.refetch();
      const after = today.held();
      today.world.answer = new ApiFailure("service_unavailable");

      await today.refetch();

      expect(before).toContain("12 Oak St");
      expect(after).not.toContain("12 Oak St");
      expect(today.held()).not.toContain("12 Oak St");
    },
  );

  it("Given no answer from the API, then the last schedule stays", async () => {
    const today = await openToday();
    today.world.answer = new ApiFailure("service_unavailable");

    await today.refetch();

    expect(today.held()).toContain("12 Oak St");
  });

  it("Given the person signs out, then the next person's read holds no job of theirs", async () => {
    const { scheduleOptions } = await load();
    const readOf = async () => ({ value, saved: false });

    const keys = [ANN, DAN].map((userId) => scheduleOptions(readOf, userId, front).queryKey);

    expect(keys[0]).not.toEqual(keys[1]);
  });
});

describe("the customer of a job on Today", () => {
  async function openJob() {
    const { scheduledWorkOptions } = await load();
    const world = { phone: "+15125550101" };
    const asked: string[] = [];
    const readOf = async (_userId: string, _businessId: string, jobId: string) => {
      asked.push(jobId);
      return { value: { phone: world.phone }, saved: false };
    };
    const options = (view: typeof front) => scheduledWorkOptions(readOf, ANN, job, view);
    const observer = new QueryObserver(client, options(front));
    observer.subscribe(() => undefined);
    await wait();
    return {
      asked,
      world,
      held: () => JSON.stringify(observer.getCurrentResult().data ?? null),
      move: async (change: Partial<typeof front>) => {
        observer.setOptions(options({ ...front, ...change }));
        await wait();
      },
    };
  }

  it.each([{ focused: false }, { appActive: false }])(
    "Given the customer's phone was edited, when Today comes to the front again, then Call has the new phone; while it stays in front nothing is asked (%o)",
    async (away) => {
      const today = await openJob();
      await wait(60_000);
      const inFront = today.asked.length;
      today.world.phone = "+15125550199";

      await today.move(away);
      await today.move(front);

      expect(inFront).toBe(1);
      expect(today.held()).toContain("+15125550199");
    },
  );

  it("Given a job closed or moved, when the schedule is read again, then the other jobs' customers are too, and keep showing meanwhile", async () => {
    const today = await openJob();
    today.world.phone = "+15125550199";

    await dropEarlierRow(client, KEY_PRO, "another-job");
    const meanwhile = today.held();
    await wait();

    expect(meanwhile).toContain("+15125550101");
    expect(today.held()).toContain("+15125550199");
  });
});

describe("the My schedule row", () => {
  it("Given 2 jobs open from before today, then the My schedule row says so; a tap opens My schedule", async () => {
    const { myScheduleRow } = await import("./schedule");
    const old = { ...job, day: "2026-12-21" };

    const rows = [myScheduleRow([old, { ...old, id: "second" }]), myScheduleRow([old])];
    const none = [myScheduleRow([]), myScheduleRow(undefined)];

    expect(rows).toEqual([
      {
        title: "My schedule",
        line: "2 jobs still open from before today",
        href: "/my-schedule",
      },
      { title: "My schedule", line: "1 job still open from before today", href: "/my-schedule" },
    ]);
    expect(none.map((row) => row.line)).toEqual([null, null]);
  });
});
