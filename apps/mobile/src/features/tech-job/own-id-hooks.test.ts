// Spec: agent-os/specs/2026-12-24-0040-phone-close-own-id (B572). `closeBody` and `previewBody` take
// null for "signed out", so only the hooks can say that the person's real id goes in. React Native
// can't render here: these few lines stand in for React, and the hooks run as they are.
// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577: a move too; B578: the saved list
// tidies its picture files when it is made, and hands a tidy to the sign out).
import { closeJob, moveJobStatus, previewJobClose, type StatusPoint } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PhotoDevice } from "../photos";
import type { UnsentSource } from "../shell";
import type { CloseBody } from "./close-form";
import { QUEUE_KEY_PREFIX } from "./close-outbox";
import { useCloseOutbox, useOutboxRounds } from "./hooks/use-close-outbox";
import { useClosePage } from "./hooks/use-close-page";
import { useJobWork } from "./hooks/use-job-work";

const OLIVE = "0193b6a0-7c00-7000-8000-0000000000a0";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

const seen = vi.hoisted(() => ({
  cells: [] as unknown[],
  next: 0,
  closes: [] as { body: unknown }[],
  previews: [] as unknown[],
  moves: [] as unknown[],
  /** Who is signed in; Olive unless a test says other. */
  userId: "",
  storage: new Map<string, string>(),
  device: null as unknown,
  unsent: null as unknown,
  location: null as unknown,
  /** What the feature does when an account is gone. */
  wipe: async (_userId: string): Promise<void> => undefined,
}));

vi.mock("react", () => {
  const useState = (first: unknown) => {
    const at = seen.next++;
    if (!(at in seen.cells)) seen.cells[at] = typeof first === "function" ? first() : first;
    const set = (to: unknown) => {
      seen.cells[at] = typeof to === "function" ? to(seen.cells[at]) : to;
    };
    return [seen.cells[at], set];
  };
  return {
    useState,
    useRef: (first: unknown) => useState({ current: first })[0],
    useCallback: (run: unknown) => run,
    useEffect: (run: () => void) => run(),
    useSyncExternalStore: (_: unknown, snapshot: () => unknown) => snapshot(),
  };
});
vi.mock("react-native", () => ({
  AppState: { currentState: "active", addEventListener: () => ({ remove: () => undefined }) },
  Linking: {},
}));
vi.mock("expo-crypto", () => ({ randomUUID: () => "move-1" }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({
    getQueryData: () => undefined,
    invalidateQueries: async () => undefined,
  }),
  useQuery: () => ({ data: undefined, error: null, isPending: false }),
  useMutation: ({ mutationFn }: { mutationFn: (input: unknown) => Promise<unknown> }) => ({
    mutate: (input: unknown) => void mutationFn(input),
    isPending: false,
  }),
  skipToken: null,
}));
vi.mock("../priced", () => ({ savedRateOptions: () => ({}) }));
vi.mock("../auth", () => ({
  ApiFailure: Error,
  useSignedIn: () => ({ userId: seen.userId, businesses: {}, businessesTruncated: false }),
  sessionStore: {
    state: () => ({ status: "signed_in", session: { userId: seen.userId } }),
  },
  deviceStorage: {
    getItem: async (key: string) => seen.storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void seen.storage.set(key, value),
    removeItem: async (key: string) => void seen.storage.delete(key),
  },
  api: {
    call: async (route: { id: string }, input: { body: unknown }) => {
      (route.id === "moveJobStatus" ? seen.moves : seen.previews).push(input.body);
      return { ok: false, error: { code: "service_unavailable", message: "" } };
    },
  },
}));
vi.mock("../photos", async (original) => ({
  ...(await original<typeof import("../photos")>()),
  photoDeviceFor: () => seen.device,
}));
vi.mock("../my-schedule", () => ({ scheduleKey: ["schedule"] }));
vi.mock("../shell", () => ({
  onAccountWipe: (step: (userId: string) => Promise<void>) => {
    seen.wipe = step;
  },
  setWaitingCount: () => undefined,
  useAppActive: () => true,
  // Location is on, and the person said yes (B802).
  useBusinessNames: () => [{ id: BUSINESS, name: "Key Pro", locationOn: true }],
  setUnsentSource: (source: unknown) => {
    seen.unsent = source;
  },
}));
vi.mock("./hooks/phone-location", () => ({
  phoneLocation: {
    status: async () => (seen.location ? "granted" : "unavailable"),
    recent: async () => null,
    current: async () => seen.location,
  },
}));
vi.mock("./hooks/use-close-job", () => ({
  useCloseJob: () => ({
    send: { mutate: (sent: { body: unknown }) => seen.closes.push(sent), isPending: false },
    outcome: null,
    savedBody: null,
    clearOutcome: () => undefined,
  }),
}));
vi.mock("./hooks/use-close-photo", () => ({
  useClosePhoto: () => ({ state: { kind: "none" }, takeForClose: () => null, lost: () => null }),
}));

/** One render of the page with what was set so far. */
const render = (mode: "done" | "canceled") => {
  seen.next = 0;
  return useClosePage(BUSINESS, JOB, mode);
};

beforeEach(() => {
  vi.useFakeTimers();
  seen.cells = [];
  seen.closes = [];
  seen.previews = [];
  seen.moves = [];
  seen.userId = OLIVE;
  seen.storage.clear();
  seen.device = null;
  seen.unsent = null;
  seen.location = null;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the close page sends the id of the person signed in", () => {
  it("Given Olive's own job, when she closes it as done, then the split and the close have her id as `techId`", async () => {
    const { form, setForm } = render("done");
    setForm({ ...form, amountText: "185", paymentMethod: "cash" });

    render("done").onClose();
    await vi.runAllTimersAsync();

    expect(seen.closes.map(({ body }) => closeJob.body.parse(body))).toMatchObject([
      { result: "done", techId: OLIVE },
    ]);
    expect(seen.previews.map((body) => previewJobClose.body.parse(body))).toMatchObject([
      { amountCents: 18500, techId: OLIVE },
    ]);
  });

  it("Given Olive's own job, when she closes it as customer canceled, then the close has her id as `techId`", () => {
    render("canceled").setReason("No show");

    render("canceled").onClose();

    expect(seen.closes.map(({ body }) => closeJob.body.parse(body))).toMatchObject([
      { result: "customer_canceled", techId: OLIVE },
    ]);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B577)
describe("the job screen sends the id of the person signed in", () => {
  const POINT: StatusPoint = { lat: 40.7, lng: -74 };

  it.each([
    ["with a point", POINT],
    ["without a point", null],
  ])(
    "Given Olive's own job, when she taps the next step, then the body has her id as `techId`, %s",
    async (_, point) => {
      seen.location = point;
      seen.storage.set(`jovi.location.${OLIVE}.${BUSINESS}`, "yes.0");
      seen.next = 0;

      useJobWork(BUSINESS, JOB).moveTo("on_the_way");
      await vi.advanceTimersByTimeAsync(0);

      expect(seen.moves.map((body) => moveJobStatus.body.parse(body))).toEqual([
        {
          businessId: BUSINESS,
          status: "on_the_way",
          techId: OLIVE,
          ...(point && { location: point }),
        },
      ]);
    },
  );
});

// Spec: agent-os/specs/2026-12-26-1000-late-answers-after-log-out (B697)
describe("a close still on its way when its person leaves", () => {
  const listOf = (userId: string) => {
    seen.userId = userId;
    const saved = useCloseOutbox();
    if (!saved) throw new Error("no one signed in");
    return saved.outbox;
  };
  const lateClose = (key: string) => ({
    kind: "close" as const,
    key,
    businessId: BUSINESS,
    jobId: JOB,
    body: closeJob.body.parse({
      businessId: BUSINESS,
      result: "customer_canceled",
      cancelReason: "No show",
    }) as CloseBody,
  });

  it("Given someone else signed in and the first person came back, when the close is saved, then it is in the list they see now and the next save keeps it", async () => {
    const ann = "0193b6a0-7c00-7000-8000-0000000000b1";
    const before = listOf(ann);
    listOf(OLIVE);
    const now = listOf(ann);
    await now.list();

    await before.save(lateClose("close-1"));
    await now.save({ ...lateClose("close-2"), jobId: OLIVE });

    expect((await now.list()).map((s) => s.key).sort()).toEqual(["close-1", "close-2"]);
    expect(seen.storage.get(`${QUEUE_KEY_PREFIX}.${ann}`)).toContain("close-1");
  });

  it("Given their account was deleted after someone else signed in, when the close is saved, then nothing of theirs is written", async () => {
    const dani = "0193b6a0-7c00-7000-8000-0000000000b2";
    const before = listOf(dani);
    listOf(OLIVE);

    // The photo folder has no phone here; the list is what this looks at.
    await seen.wipe(dani).catch(() => undefined);

    await expect(before.save(lateClose("close-1"))).rejects.toThrow();
    expect(seen.storage.has(`${QUEUE_KEY_PREFIX}.${dani}`)).toBe(false);
  });
});

// Spec: agent-os/specs/2026-12-24-0640-saved-moves-own-id (B578)
describe("the picture files of the person signed in", () => {
  const LOST = "0193b6a0-7c00-7000-8000-0000000000d9.jpg";
  const PHOTO = "0193b6a0-7c00-7000-8000-0000000000d1";
  /** A phone with these kept files; only what a tidy may use. */
  const phoneWith = (...names: string[]) => {
    const files = new Set(names);
    seen.device = {
      keptNames: async () => [...files],
      keptUri: (name: string) => name,
      remove: async (uri: string) => void files.delete(uri),
    } as Partial<PhotoDevice>;
    return files;
  };
  /** A list is made once per person, so each test signs in someone new. */
  const signIn = (userId: string) => {
    seen.userId = userId;
    seen.next = 0;
  };
  // Refused, so no round sends it.
  const refusedPhoto = {
    kind: "photo",
    key: PHOTO,
    businessId: BUSINESS,
    jobId: JOB,
    savedAt: 1,
    notSent: { code: "not_found", message: "gone" },
    body: {
      businessId: BUSINESS,
      jobId: JOB,
      attachmentId: PHOTO,
      kind: "photo",
      fileName: `${PHOTO}.jpg`,
      mimeType: "image/jpeg",
      sizeBytes: 10,
      sha256: "a".repeat(64),
    },
  };

  it("Given two kept files and an entry that names one, when the app starts, then only the other file leaves the phone", async () => {
    signIn("0193b6a0-7c00-7000-8000-0000000000a6");
    seen.storage.set(`${QUEUE_KEY_PREFIX}.${seen.userId}`, JSON.stringify([refusedPhoto]));
    const files = phoneWith(`${PHOTO}.jpg`, LOST);

    useCloseOutbox();
    await vi.advanceTimersByTimeAsync(0);

    expect([...files]).toEqual([`${PHOTO}.jpg`]);
  });

  it("Given the tabs are open, when the sign out asks for a tidy, then a file no entry names leaves the phone", async () => {
    signIn("0193b6a0-7c00-7000-8000-0000000000a7");
    const files = phoneWith();
    useOutboxRounds();
    await vi.advanceTimersByTimeAsync(0);
    files.add(LOST);

    await (seen.unsent as UnsentSource).tidy();

    expect([...files]).toEqual([]);
  });

  it("Given a build without the shrinker, when the app starts or the person signs out, then nothing is tidied and nothing fails", async () => {
    signIn("0193b6a0-7c00-7000-8000-0000000000a8");
    useOutboxRounds();
    await vi.advanceTimersByTimeAsync(0);

    await expect((seen.unsent as UnsentSource).tidy()).resolves.toBeUndefined();
  });
});
