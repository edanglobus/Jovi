// Spec: agent-os/specs/2026-12-18-1600-undo-job-sent (B233, acceptance "App: Undo on the toast").
// The Job sent toast store with a fake call and fake timers.
import type { ApiResult } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSentToast, type UndoCall } from "./sent-toast";

const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const sent = { jobId: JOB, businessId: BUSINESS };
const noReread = async (): Promise<void> => undefined;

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
  it('given offers went out for a job, when Today shows the toast, then it reads "Job sent · Offered to 3 · waiting" with Undo', () => {
    const toast = createSentToast();

    toast.show(3, sent);

    expect(toast.read()).toEqual({ text: "Job sent · Offered to 3 · waiting", undo: "ready" });
  });

  it("given the toast, when the owner taps Undo, then `pullBackJob` is sent once for that job and business", async () => {
    const toast = createSentToast();
    const { call, calls, answer } = deferredCall();
    toast.show(3, sent);

    const undone = toast.undo({ call, reread: noReread });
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

    const first = toast.undo({ call, reread: noReread });
    const second = toast.undo({ call, reread: noReread });

    expect(toast.read()).toEqual({ text: "Job sent · Offered to 3 · waiting", undo: "sending" });
    answer(pulledBack);
    await Promise.all([first, second]);
    expect(calls).toHaveLength(1);
  });

  it("given `pullBackJob` answers 200, when it lands, then the toast goes away and the board is read again", async () => {
    const toast = createSentToast();
    const { call, answer } = deferredCall();
    const rereads: string[] = [];
    toast.show(3, sent);

    const undone = toast.undo({
      call,
      reread: async (businessId) => {
        rereads.push(businessId);
      },
    });
    answer(pulledBack);
    await undone;

    expect(toast.read()).toBeNull();
    expect(rereads).toEqual([BUSINESS]);
  });

  it('given `pullBackJob` fails offline, when it lands, then the toast reads "No connection. Try again." without Undo', async () => {
    const toast = createSentToast();
    const { call, answer } = deferredCall();
    toast.show(3, sent);

    const undone = toast.undo({ call, reread: noReread });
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

    const undone = toast.undo({ call, reread: noReread });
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

    const undone = toast.undo({ call, reread: noReread });
    vi.advanceTimersByTime(5000);

    expect(toast.read()).toEqual({ text: "Job sent · Offered to 3 · waiting", undo: "sending" });
    answer(pulledBack);
    await undone;
    expect(toast.read()).toBeNull();
  });
});
