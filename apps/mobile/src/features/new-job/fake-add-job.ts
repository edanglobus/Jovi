// The tech's Add a job (B436) for its tests: the real screen and hooks over the stand-in React, a fake
// phone (storage, session, router, picker) and a fake API. Spec: agent-os/specs/2026-12-24-0600-phone-tech-adds-job
//
// The doors it stands in for:
//   screens/AddJobScreen.tsx: <AddJobScreen />, no props; closes itself through expo-router
//   ../my-schedule: useWorkBusinesses() gives { businesses: { id, name, timeZone }[] | undefined,
//     state: "loading" | "offline" | "failed" | "ready", refetch() }; leaveSavedReads as today
//   components/TimePicker.tsx: useTimePicker(onPick) as today
// A test file mocks ../auth, ../shell, ../my-schedule, expo-router, expo-crypto and
// ./components/TimePicker with the exports below (only test files may import vitest).
import {
  ApiFailure,
  type ApiResult,
  type BusinessActions,
  type JobType,
  valueOrThrow,
} from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { mount, resetScreens, type Screen } from "../../testing/fake-screen";
import { lockout, memoryStorage, offline } from "./fake-new-job";

export { offline };

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const C = "0193b6a0-7c00-7000-8000-00000000000c";
export const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
export const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
export const BRIGHT = "Bright Home Services";
export const COAST = "Coast Locks";
export const AVI = "Avi Keys";
/** 10:00 AM in New York, 7:00 AM in Los Angeles. */
export const NOW = new Date("2026-12-24T15:00:00.000Z");
export const TECH: BusinessActions[string] = ["job.add_own", "job.accept", "job.close"];
export const OWNS: BusinessActions[string] = [
  "job.create",
  "job.add_own",
  "job.assign",
  "job.view_all",
  "job.accept",
  "customer.view",
];

export const PHONE = "512-201-4410";
export const rekey: JobType = {
  ...lockout,
  id: "0193b6a0-7c00-7000-8000-0000000000e2",
  key: "rekey",
  name: "Rekey",
  fields: [],
};

const WORK = [
  { id: B, name: BRIGHT, timeZone: "America/New_York" },
  { id: C, name: COAST, timeZone: "America/Los_Angeles" },
];

export interface Sent {
  route: string;
  input: {
    params?: { jobId?: string };
    query?: Record<string, unknown>;
    body?: Record<string, unknown>;
  };
}

const fresh = () => ({
  signedIn: null as null | { userId: string; businesses: Record<string, string[]> },
  sessionListeners: [] as (() => void)[],
  signOutSteps: [] as (() => Promise<void>)[],
  wipeSteps: [] as ((userId: string) => Promise<void>)[],
  storage: null as unknown as {
    values: Map<string, string>;
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  },
  work: {
    businesses: undefined as unknown,
    state: "ready",
    refetch: () => undefined as unknown,
  },
  sent: [] as unknown[],
  queued: {} as Record<string, unknown[]>,
  fallback: (_route: string, _input: unknown): unknown => undefined,
  closes: [] as string[],
  pickers: [] as { when: string; timeZone: string }[],
  pick: (() => undefined) as (when: string, picked: Date) => void,
  refreshed: 0,
  savedLeft: [] as unknown[][],
  ids: 0,
  refetches: 0,
});
// On globalThis: after `vi.resetModules()` the mocks and the test still share one phone.
const holder = globalThis as unknown as { fakePhone?: ReturnType<typeof fresh> };
holder.fakePhone ??= fresh();
const phone = holder.fakePhone;

export const auth = (() => {
  const state = () =>
    phone.signedIn
      ? { status: "signed_in", session: { userId: phone.signedIn.userId, accessToken: "" } }
      : { status: "signed_out" };
  return {
    ApiFailure,
    valueOrThrow,
    isOffline: (error: unknown) =>
      error instanceof ApiFailure && error.code === "service_unavailable",
    api: {
      call: async (route: { id: string }, input: unknown) => {
        phone.sent.push({ route: route.id, input });
        const next = phone.queued[route.id]?.shift() ?? phone.fallback(route.id, input);
        if (next === undefined) throw new Error(`no answer queued for ${route.id}`);
        return next;
      },
    },
    deviceStorage: {
      getItem: (key: string) => phone.storage.getItem(key),
      setItem: (key: string, value: string) => phone.storage.setItem(key, value),
      removeItem: (key: string) => phone.storage.removeItem(key),
    },
    useSignedIn: () => phone.signedIn,
    sessionStore: {
      state,
      subscribe: (listener: () => void) => {
        phone.sessionListeners.push(listener);
        return () => undefined;
      },
    },
    onSignOut: (step: () => Promise<void>) => {
      phone.signOutSteps.push(step);
      return () => undefined;
    },
    refreshSession: async () => {
      phone.refreshed += 1;
    },
  };
})();
export const shell = {
  useAppActive: () => true,
  useBusinessTimeZone: () => undefined,
  onAccountWipe: (step: (userId: string) => Promise<void>) => {
    phone.wipeSteps.push(step);
    return () => undefined;
  },
  sheetHandoff: (next: () => void) => next(),
  BottomSheet: "BottomSheet",
};
export const mySchedule = {
  scheduleKey: ["mySchedule"],
  useWorkBusinesses: () => phone.work,
  leaveSavedReads: async (...job: unknown[]) => {
    phone.savedLeft.push(job);
  },
};
export const expoRouter = (() => {
  const close = (how: string) => () => void phone.closes.push(how);
  const router = {
    back: close("back"),
    dismiss: close("dismiss"),
    dismissTo: close("dismissTo"),
    replace: close("replace"),
    navigate: () => undefined,
    push: () => undefined,
    canGoBack: () => true,
  };
  return { router, useRouter: () => router, useIsFocused: () => true };
})();
export const expoCrypto = {
  getRandomBytes: (length: number) => {
    phone.ids += 1;
    return new Uint8Array(length).fill(phone.ids % 256);
  },
  randomUUID: () => `session-token-${++phone.ids}`,
};
export const timePicker = {
  useTimePicker: (onPick: (when: string, picked: Date) => void) => {
    phone.pick = onPick;
    return {
      open: (_draft: unknown, at: { when: string; timeZone: string }) => {
        phone.pickers.push(at);
      },
      element: null,
    };
  },
};

const tellSession = () => {
  for (const listener of phone.sessionListeners) listener();
};
const ok = (value: unknown): ApiResult<unknown> => ({ ok: true, value });
export const refused = (status: number, code: string, message = code): ApiResult<unknown> => ({
  ok: false,
  status,
  error: { code, message },
});

/** What the API answers when a test queued nothing. */
function answer(route: string, input: unknown): unknown {
  const { query, body, params } = input as Sent["input"];
  switch (route) {
    case "listJobTypes":
      return ok({ jobTypes: query?.businessId === C ? [rekey] : [lockout] });
    case "suggestAddresses":
      return ok({
        suggestions: [{ placeId: "place-1", mainText: "12 Oak St", secondaryText: "Austin, TX" }],
      });
    case "resolveAddress":
      return ok({ address: { text: "12 Oak St, Austin, TX 78701" } });
    case "addOwnJob":
      return ok({ job: { id: body?.id, businessId: body?.businessId } });
    case "undoOwnJob":
      return ok({ jobId: params?.jobId });
    default:
      return undefined;
  }
}

/** Call in `beforeEach`, with fake timers on: Dani, a tech of Bright and Coast, an empty phone. */
export function resetPhone() {
  resetScreens();
  const refetch = () => void phone.refetches++;
  Object.assign(phone, {
    signedIn: { userId: DANI, businesses: { [B]: [...TECH], [C]: [...TECH] } },
    storage: memoryStorage(),
    work: { businesses: WORK, state: "ready", refetch },
    refetches: 0,
    sent: [],
    queued: {},
    fallback: answer,
    closes: [],
    pickers: [],
    refreshed: 0,
    savedLeft: [],
    ids: 0,
  });
  tellSession();
}

/** The fake phone, to read what happened and to change what it holds. */
export const fake = {
  signIn(userId: string, businesses: BusinessActions) {
    phone.signedIn = { userId, businesses: businesses as Record<string, string[]> };
  },
  /** What the schedule's read gives. */
  work(businesses: typeof WORK | undefined, state = "ready") {
    phone.work = { businesses, state, refetch: phone.work.refetch };
  },
  only(...ids: string[]) {
    fake.work(WORK.filter((one) => ids.includes(one.id)));
  },
  /** How often the schedule was asked to read again. */
  get workRefetches() {
    return phone.refetches;
  },
  /** Answers for what no test queued: New job asks more than Add a job. */
  answerWith(fallback: (route: string, input: unknown) => unknown) {
    phone.fallback = fallback;
  },
  queue(route: string, ...answers: (ApiResult<unknown> | Promise<ApiResult<unknown>>)[]) {
    phone.queued[route] = [...(phone.queued[route] ?? []), ...answers];
  },
  get sent() {
    return phone.sent as Sent[];
  },
  calls: (route: string) => (phone.sent as Sent[]).filter((one) => one.route === route),
  bodies: (route: string) => fake.calls(route).map((one) => one.input.body ?? {}),
  get closes() {
    return phone.closes;
  },
  get pickers() {
    return phone.pickers;
  },
  /** The person picks a time in the phone's picker: its wall clock is `hour:minute`. */
  async pickTime(screen: Screen, when: "today" | "scheduled", hour: number, minute: number) {
    phone.pick(when, new Date(2026, 11, 24, hour, minute));
    await screen.settle();
  },
  get refreshed() {
    return phone.refreshed;
  },
  get leftSavedReads() {
    return phone.savedLeft;
  },
  get storage() {
    return phone.storage;
  },
  /** The saved draft of Add a job, or null. */
  draft(userId = DANI): Record<string, unknown> | null {
    const text = phone.storage.values.get(`jovi.newJob.draft.${userId}.own`);
    return text === undefined ? null : JSON.parse(text).draft;
  },
  /** As in the app: the session ends first, then the steps run. */
  async signOut() {
    phone.signedIn = null;
    tellSession();
    for (const step of phone.signOutSteps) await step();
  },
  async signInAs(userId: string) {
    fake.signIn(userId, { [B]: TECH });
    tellSession();
  },
  async deleteAccount(userId: string) {
    for (const step of phone.wipeSteps) await step(userId);
  },
};

/** Opens the sheet. */
export async function openSheet(wait: () => Promise<unknown>): Promise<Screen> {
  const { AddJobScreen } = await import("./screens/AddJobScreen");
  const screen = mount(() => jsx(AddJobScreen, {}), wait);
  await screen.settle();
  return screen;
}

/** Closes the sheet as a person would: what was typed is saved. */
export async function closeSheet(screen: Screen) {
  await screen.unmount();
}

export const addButton = (business = BRIGHT) => `Add job for ${business}`;

/** Pick, phone, name, address, job type and its required field. */
export async function fillJob(screen: Screen) {
  await screen.press(BRIGHT);
  await screen.type("Phone", PHONE);
  await screen.type("Name", "Sarah Miller");
  await screen.type("Address", "12 Oak St");
  await screen.press("Lockout");
  await screen.type("Door", "Front");
}
