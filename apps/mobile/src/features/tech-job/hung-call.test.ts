// Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604), "The phone keeps working": the
// action list on the real API client, whose first call gets no answer. The list's own rules hold today
// (offline-moves, close-outbox, photo-outbox tests); new is that a hung call ends.
import {
  type ApiRequest,
  closeJob,
  createApiClient,
  finishAttachmentUpload,
  getJobWork,
  moveJobStatus,
  startAttachmentUpload,
} from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PhotoDevice } from "../photos";
import {
  type CloseStorage,
  createActionQueue,
  createActionRounds,
  moveOrSave,
  type SavedAction,
} from "./close-outbox";

const LIMIT_MS = 35_000;
const ANN = "0193b6a0-7c00-7000-8000-0000000000a1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_2 = "0193b6a0-7c00-7000-8000-0000000000c2";
const PHOTO = "0193b6a0-7c00-7000-8000-0000000000d1";
const KEY = "0193b6a0-7c00-7000-8000-0000000000b1";
const KEY_2 = "0193b6a0-7c00-7000-8000-0000000000b2";
const moveBody = { businessId: BUSINESS, status: "on_the_way" as const };

function memoryStorage(): CloseStorage {
  const values = new Map<string, string>();
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => void values.set(key, value),
    removeItem: async (key) => void values.delete(key),
  };
}

/** Only what a photo needs before its start call. */
const device = {
  exists: async () => true,
  keptUri: (name: string) => `file:///photos/${name}`,
} as Partial<PhotoDevice> as PhotoDevice;

/** Ann's phone: the first call gets no answer, every later one a 500 (it stays for the next round). */
function phone() {
  const calls: { path: string; key: string | null; body: unknown }[] = [];
  const api = createApiClient({
    baseUrl: "https://api.test",
    fetch: (url: string, init: ApiRequest) => {
      const { pathname } = new URL(url);
      const key = init.headers.get("idempotency-key");
      calls.push({ path: pathname, key, body: JSON.parse(init.body ?? "null") });
      if (calls.length === 1) return new Promise(() => undefined);
      const json = async () => ({ error: { code: "internal_error", message: "Later" } });
      return Promise.resolve({ ok: false, status: 500, json });
    },
    getAccessToken: async () => "token-1",
    onUnauthorized: () => undefined,
    newId: () => KEY_2,
  });
  const queue = createActionQueue(memoryStorage(), ANN);
  const rounds = createActionRounds(
    queue,
    {
      move: ({ jobId, body }) => api.call(moveJobStatus, { params: { jobId }, body }),
      readJob: ({ jobId, businessId }) =>
        api.call(getJobWork, { params: { jobId }, query: { businessId } }),
      close: ({ jobId, body, key }) =>
        api.call(closeJob, { params: { jobId }, body, idempotencyKey: key }),
    },
    () => true,
    {
      device,
      start: (body) => api.call(startAttachmentUpload, { body }),
      finish: ({ attachmentId, businessId }) =>
        api.call(finishAttachmentUpload, { params: { attachmentId }, body: { businessId } }),
    },
  );
  return { api, calls, queue, rounds };
}

/** True when `work` ended before the limit was over. */
async function endsInTime(work: Promise<unknown>) {
  let ended = false;
  void work.then(() => {
    ended = true;
  });
  await vi.advanceTimersByTimeAsync(LIMIT_MS);
  return ended;
}

const closeOf = (key: string, jobId: string, savedAt: number) => ({
  kind: "close" as const,
  key,
  businessId: BUSINESS,
  jobId,
  savedAt,
  body: {
    businessId: BUSINESS,
    result: "done" as const,
    amountCents: 18500,
    parts: [],
    paymentMethod: "cash" as const,
    paidTo: "tech" as const,
    confirmPartsAboveAmount: false,
  },
});
const waiting = (list: readonly SavedAction[]) =>
  list.map(({ key, notSent }) => ({ key, notSent: notSent ?? null }));

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-12-25T18:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a call that gets no answer in time", () => {
  it("Given a status move whose call timed out, then it is saved on the phone and sent in the next round", async () => {
    const { api, calls, queue, rounds } = phone();
    const sent = { key: KEY, businessId: BUSINESS, jobId: JOB, body: moveBody };
    const press = api
      .call(moveJobStatus, { params: { jobId: JOB }, body: moveBody })
      .then((answer) => moveOrSave(answer, sent, queue));

    const ended = await endsInTime(press);

    expect(ended).toBe(true);
    expect(await press).toEqual({ kind: "saved" });
    expect(waiting(await queue.list())).toEqual([{ key: KEY, notSent: null }]);
    await rounds.run();
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ path: calls[0]?.path, body: moveBody });
  });

  it("Given a saved close whose call timed out, then the round stops, the close stays, and the next round sends the same key", async () => {
    const { calls, queue, rounds } = phone();
    await queue.save(closeOf(KEY, JOB, 1));
    await queue.save(closeOf(KEY_2, JOB_2, 2));

    const ended = await endsInTime(rounds.run());

    expect(ended).toBe(true);
    expect(calls.map(({ key }) => key)).toEqual([KEY]);
    expect(waiting(await queue.list())).toEqual([
      { key: KEY, notSent: null },
      { key: KEY_2, notSent: null },
    ]);
    await rounds.run();
    expect(calls[1]?.key).toBe(KEY);
  });

  it("Given a photo waiting and its start call timed out, then the photo stays and is tried again", async () => {
    const { calls, queue, rounds } = phone();
    const body = {
      businessId: BUSINESS,
      jobId: JOB,
      attachmentId: PHOTO,
      kind: "photo" as const,
      fileName: `${PHOTO}.jpg`,
      mimeType: "image/jpeg" as const,
      sizeBytes: 34,
      sha256: "0".repeat(64),
    };
    await queue.save({
      kind: "photo",
      key: PHOTO,
      businessId: BUSINESS,
      jobId: JOB,
      savedAt: 1,
      body,
    });

    const ended = await endsInTime(rounds.run());

    expect(ended).toBe(true);
    expect(waiting(await queue.list())).toEqual([{ key: PHOTO, notSent: null }]);
    await rounds.run();
    expect(calls.map((call) => call.body)).toEqual([
      expect.objectContaining({ id: PHOTO }),
      expect.objectContaining({ id: PHOTO }),
    ]);
  });
});
