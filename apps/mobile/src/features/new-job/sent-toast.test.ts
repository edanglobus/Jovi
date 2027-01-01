// Spec: agent-os/specs/2026-12-18-1600-undo-job-sent (B233, acceptance "App: Undo on the toast")
// and agent-os/specs/2026-12-18-2100-undo-toast-fixes (B252, B250).
// The Job sent toast store with a fake call and fake timers.
import type { ApiResult } from "@jovi/shared";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { justSent } from "./just-sent";
import { createSentToast, readAgain, type UndoCall, type UndoDeps } from "./sent-toast";

// The app has no @types/node, so type just the fs call we use.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as { readFileSync(path: URL, encoding: "utf8"): string };

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const sent = { jobId: JOB, businessId: BUSINESS };
const noReread: UndoDeps["rereads"] = [];

const pulledBack: ApiResult<unknown> = {
  ok: true,
  value: { job: { id: JOB, status: "new" }, techNotified: false },
};
const offline: ApiResult<unknown> = {
  ok: false,
  error: { code: "service_unavailable", message: "No connection" },
};
const illegal: ApiResult<unknown> = {
  ok: false,
  status: 409,
  error: {
    code: "illegal_status_change",
    message: "This job can't be pulled back now. It is already arrived, done or canceled",
  },
};

/** A call that answers when the test says so, and keeps what was sent. */
function deferredCall() {
  const calls: { route: string; input: unknown }[] = [];
  let answer = (_result: ApiResult<unknown>): void => undefined;
  const call: UndoCall = (route, input) => {
    calls.push({ route: route.id, input });
    return new Promise((resolve) => {
      answer = resolve;
    });
  };
  return { call, calls, answer: (result: ApiResult<unknown>) => answer(result) };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Job sent toast: Undo", () => {
  it('given offers went out for a job, when Today shows the toast, then it reads "Sent to 3 techs" with Undo', () => {
    const toast = createSentToast();

    toast.show(3, sent);

    expect(toast.read()).toEqual({ text: "Sent to 3 techs", undo: "ready" });
  });

  // B957: the word on the button, and the job itself on top of Today.
  it("given one tech was picked, then it says their name, and Today knows which job it was until Undo", async () => {
    const toast = createSentToast();
    const { call, answer } = deferredCall();
    toast.show(1, { ...sent, name: "Mike" });
    expect(toast.read()?.text).toBe("Sent to Mike");
    expect(justSent.read()).toEqual({ jobId: JOB, name: "Mike" });

    const undone = toast.undo({ call, rereads: noReread });
    answer(pulledBack);
    await undone;
    expect(justSent.read()).toBeNull();
  });

  it("given the toast, when the owner taps Undo, then `pullBackJob` is sent once for that job and business", async () => {
    const toast = createSentToast();
    const { call, calls, answer } = deferredCall();
    toast.show(3, sent);

    const undone = toast.undo({ call, rereads: noReread });
    answer(pulledBack);
    await undone;

    expect(calls).toEqual([
      {
        route: "pullBackJob",
        input: { params: { jobId: JOB }, body: { businessId: BUSINESS } },
      },
    ]);
  });

  it("given Undo is on its way, when the owner taps Undo again, then nothing more is sent", async () => {
    const toast = createSentToast();
    const { call, calls, answer } = deferredCall();
    toast.show(3, sent);

    const first = toast.undo({ call, rereads: noReread });
    const second = toast.undo({ call, rereads: noReread });

    expect(toast.read()).toEqual({ text: "Sent to 3 techs", undo: "sending" });
    answer(pulledBack);
    await Promise.all([first, second]);
    expect(calls).toHaveLength(1);
  });

  it("given `pullBackJob` answers 200, when it lands, then the toast goes away and both Today views (board and calendar) of that business are read again", async () => {
    const toast = createSentToast();
    const { call, answer } = deferredCall();
    const rereads: string[] = [];
    toast.show(3, sent);

    const undone = toast.undo({
      call,
      rereads: [
        async (businessId) => {
          rereads.push(`board ${businessId}`);
        },
        async (businessId) => {
          rereads.push(`calendar ${businessId}`);
        },
      ],
    });
    answer(pulledBack);
    await undone;

    expect(toast.read()).toBeNull();
    expect(rereads).toEqual([`board ${BUSINESS}`, `calendar ${BUSINESS}`]);
  });

  it("given Undo worked, then only the board, the calendar, the schedule and the Jobs tab's list are read again: not an offer's distance, which the API measures 10 times an hour", async () => {
    const client = new QueryClient();
    const read: string[] = [];
    const show = (...queryKey: string[]) =>
      new QueryObserver(client, {
        queryKey,
        queryFn: async () => {
          read.push(queryKey.join(" "));
          return true;
        },
      }).subscribe(() => undefined);
    show("todayOfferMiles", BUSINESS);
    show("board", BUSINESS);
    show("mySchedule", "ann");
    show("jobsSearch", "true", "all");
    await vi.advanceTimersByTimeAsync(5);
    expect(read).toHaveLength(4);
    read.length = 0;

    const rereads = readAgain(client, [
      (businessId) => ["board", businessId],
      () => ["mySchedule"],
      () => ["jobsSearch"],
    ]);
    await Promise.all(rereads.map((reread) => reread(BUSINESS)));
    client.clear();

    expect(read).toEqual([`board ${BUSINESS}`, "mySchedule ann", "jobsSearch true all"]);
    const tabs = fs.readFileSync(new URL("../../app/(tabs)/_layout.tsx", import.meta.url), "utf8");
    expect(tabs).toMatch(/\[boardKey, calendarKey, \(\) => scheduleKey, \(\) => jobsSearchKey\]/);
    expect(tabs).toMatch(/<JobSentToast shownIn=\{/);
  });

  it("given `pullBackJob` answers 200, when reading the board again fails, then the toast still goes away and the calendar is still read again", async () => {
    const toast = createSentToast();
    const { call, answer } = deferredCall();
    const rereads: string[] = [];
    toast.show(3, sent);

    const undone = toast.undo({
      call,
      rereads: [
        async () => {
          throw new Error("board read failed");
        },
        async (businessId) => {
          rereads.push(`calendar ${businessId}`);
        },
      ],
    });
    answer(pulledBack);
    await undone;

    expect(toast.read()).toBeNull();
    expect(rereads).toEqual([`calendar ${BUSINESS}`]);
  });

  it('given `pullBackJob` fails offline, when it lands, then the toast reads "No connection. Try again." without Undo', async () => {
    const toast = createSentToast();
    const { call, answer } = deferredCall();
    toast.show(3, sent);

    const undone = toast.undo({ call, rereads: noReread });
    answer(offline);
    await undone;

    expect(toast.read()).toEqual({ text: "No connection. Try again.", undo: null });
    vi.advanceTimersByTime(4000);
    expect(toast.read()).toBeNull();
  });

  it("given `pullBackJob` answers 409, when it lands, then the toast shows the API's error words without Undo", async () => {
    const toast = createSentToast();
    const { call, answer } = deferredCall();
    toast.show(3, sent);

    const undone = toast.undo({ call, rereads: noReread });
    answer(illegal);
    await undone;

    expect(toast.read()).toEqual({
      text: "This job can't be pulled back now. It is already arrived, done or canceled",
      undo: null,
    });
  });

  it("given the 4 s pass while Undo is on its way, when the answer lands, then the toast was still shown until then", async () => {
    const toast = createSentToast();
    const { call, answer } = deferredCall();
    toast.show(3, sent);

    const undone = toast.undo({ call, rereads: noReread });
    vi.advanceTimersByTime(5000);

    expect(toast.read()).toEqual({ text: "Sent to 3 techs", undo: "sending" });
    answer(pulledBack);
    await undone;
    expect(toast.read()).toBeNull();
  });

  // B436: the bar now also carries a tech's added job (./own-job-undo.test.ts).
  it('Given an owner\'s "Job sent" bar, then its words, its 4 seconds and its Undo are as before', async () => {
    const toast = createSentToast();
    const { call, calls, answer } = deferredCall();
    toast.show(3, sent);
    const shown = toast.read();
    vi.advanceTimersByTime(3_999);
    const late = toast.read();
    vi.advanceTimersByTime(1);
    const gone = toast.read();
    toast.show(3, sent);

    const undone = toast.undo({ call, rereads: noReread });
    answer(pulledBack);
    await undone;

    expect(shown).toEqual({ text: "Sent to 3 techs", undo: "ready" });
    expect(late).toEqual(shown);
    expect(gone).toBeNull();
    expect(calls.map((one) => one.route)).toEqual(["pullBackJob"]);
    expect(toast.read()).toBeNull();
  });
});

describe("what was typed", () => {
  const node = (
    globalThis as unknown as { process: { getBuiltinModule(id: string): Record<string, unknown> } }
  ).process;
  /** Frees what nothing holds any more. */
  const free = async () => {
    const v8 = node.getBuiltinModule("node:v8") as { setFlagsFromString(flag: string): void };
    const vm = node.getBuiltinModule("node:vm") as { runInNewContext(code: string): () => void };
    v8.setFlagsFromString("--expose-gc");
    const { setImmediate } = node.getBuiltinModule("node:timers") as {
      setImmediate(run: () => void): void;
    };
    // A WeakRef keeps its target until this turn ends.
    await new Promise<void>((resolve) => setImmediate(resolve));
    vm.runInNewContext("gc")();
  };
  /** Shows an added job whose Undo holds `typed`; only the toast holds it after this. */
  const showTyped = (toast: ReturnType<typeof createSentToast>) => {
    const typed = { phone: "512-201-4410" };
    const onUndone = async () => typed.phone !== "";
    toast.showAdded({ ...sent, name: "Bright Home Services", onUndone });
    return new WeakRef(typed);
  };

  it.each([
    ["hides", () => vi.advanceTimersByTime(10_000)],
    [
      "is cleared as the person leaves",
      (toast: ReturnType<typeof createSentToast>) => toast.clear(),
    ],
  ])(
    "given an added job, when its bar %s, then what was typed is held no longer",
    async (_name, end) => {
      const toast = createSentToast();
      const typed = showTyped(toast);
      await free();
      const heldBefore = typed.deref() !== undefined;
      await free();

      end(toast);
      await free();

      expect(heldBefore).toBe(true);
      expect(toast.read()).toBeNull();
      expect(typed.deref()).toBeUndefined();
    },
  );
});
