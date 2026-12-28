// Spec: agent-os/specs/2026-12-24-0600-phone-tech-adds-job (B436): the business's name on the job page and the
// close screen, for a business the person works for. The real screens run over the stand-in React.
// Assumed door, from shape.md: ../my-schedule `useWorkBusinesses()` gives { businesses, state, refetch }.
import type { JobWork } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, resetScreens } from "../../testing/fake-screen";
import { CloseJobScreen } from "./screens/CloseJobScreen";
import { JobScreen } from "./screens/JobScreen";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const NAME = "Bright Home Services";

const seen = vi.hoisted(() => ({
  /** The person works in another business too. */
  several: true,
  actions: [] as string[],
  named: true,
  work: null as unknown,
}));

const work = {
  job: {
    id: "0193b6a0-7c00-7000-8000-0000000000c1",
    businessId: "0193b6a0-7c00-7000-8000-00000000000b",
    number: 1042,
    status: "accepted",
    address: "12 Oak St",
    scheduledAt: null,
    durationMinutes: 60,
    notes: null,
    quotedPriceCents: null,
  },
  jobType: { name: "Lockout", icon: "key" },
  customFieldList: [],
  customer: { name: "Sarah Miller", phone: "+15555550100", email: null },
} as unknown as JobWork;

vi.mock("react", async () => (await import("../../testing/fake-screen")).react);
vi.mock(
  "@tanstack/react-query",
  async () => (await import("../../testing/fake-screen")).reactQuery,
);
vi.mock("@jovi/ui", async () => (await import("../../testing/fake-screen")).ui);
vi.mock("react-native", async () => (await import("../../testing/fake-screen")).reactNative);
vi.mock(
  "react-native-safe-area-context",
  async () => (await import("../../testing/fake-screen")).safeArea,
);
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", () => ({
  api: { call: async () => ({ ok: false, error: { code: "service_unavailable", message: "" } }) },
  useSignedIn: () => ({
    userId: DANI,
    businesses: { [B]: seen.actions, ...(seen.several && { other: seen.actions }) },
    businessesTruncated: false,
  }),
}));
vi.mock("../my-schedule", () => ({
  useWorkBusinesses: () => ({
    businesses: seen.named ? [{ id: B, name: NAME, timeZone: "America/New_York" }] : undefined,
    state: seen.named ? "ready" : "loading",
    refetch: () => undefined,
  }),
}));
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("expo-router", () => {
  const router = { back: () => undefined, canGoBack: () => true, push: () => undefined };
  return { useRouter: () => router, router, useIsFocused: () => true };
});
vi.mock("./hooks/use-job-work", () => ({
  useJobWork: () => ({
    work: { data: seen.work, isPending: false, refetch: () => undefined },
    pending: null,
    errorCode: null,
    moveTo: () => undefined,
    moving: false,
    moved: null,
    location: { view: null },
  }),
}));
vi.mock("./hooks/use-close-outbox", () => ({ useCloseOutbox: () => null }));
vi.mock("./hooks/use-canceled-job", () => ({ useCanceledJob: () => ({ isPending: true }) }));
vi.mock("./hooks/use-close-job", () => ({
  useCloseJob: () => ({
    send: { mutate: () => undefined, isPending: false },
    outcome: null,
    savedBody: null,
    clearOutcome: () => undefined,
  }),
}));
vi.mock("./hooks/use-close-photo", () => ({
  useClosePhoto: () => ({ state: { kind: "none" }, takeForClose: () => null, lost: () => null }),
}));
vi.mock("./hooks/use-close-preview", () => ({
  useClosePreview: () => ({ view: { kind: "none" }, retry: () => undefined }),
}));
// The parts of the two pages that don't say the business's name.
vi.mock("./components/JobHead", () => ({ JobHead: "JobHead" }));
vi.mock("./components/JobDetails", () => ({ JobDetails: "JobDetails" }));
vi.mock("./components/JobWhere", () => ({ JobWhere: "JobWhere" }));
vi.mock("./components/JobActions", () => ({
  JobActions: "JobActions",
  JobFooter: "JobFooter",
  jobNotes: () => [],
}));
vi.mock("./components/LocationViews", () => ({
  LocationDenied: "LocationDenied",
  LocationExplainer: "LocationExplainer",
}));
vi.mock("./components/CloseEnd", () => ({ Closed: "Closed", Saved: "Saved" }));
vi.mock("./components/PaidCard", () => ({ PaidCard: "PaidCard" }));
vi.mock("./components/PartsRow", () => ({ PartsRow: "PartsRow" }));
vi.mock("./components/SplitCard", () => ({ SplitCard: "SplitCard" }));
vi.mock("./components/ClosePhoto", () => ({ PhotoRow: "PhotoRow", photoWaitsNote: () => null }));
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("../shell", () => ({
  useLockedSheetInsets: () => ({}),
  useCloseInsets: () => ({}),
  useAppActive: () => true,
  usePageBack: () => ({ label: "Today", onPress: () => undefined }),
}));

async function show(screen: typeof JobScreen | typeof CloseJobScreen) {
  const props = { businessId: B, jobId: JOB, mode: "done" as const };
  const page = mount(
    () => jsx(screen as typeof CloseJobScreen, props),
    () => vi.advanceTimersByTimeAsync(0),
  );
  await page.settle();
  return page;
}

beforeEach(async () => {
  vi.useFakeTimers();
  resetScreens();
  Object.assign(seen, { actions: ["job.add_own", "job.close"], named: true, several: true, work });
  const { useQueryClient } = await import("@tanstack/react-query");
  const { workKeyFor } = await import("./moved-job");
  useQueryClient().setQueryData(workKeyFor(DANI, B, JOB), { value: work, saved: false });
});

describe("the business's name", () => {
  it("Given a business is picked, then its name is on the form, the button, the job and the close screen (parent): the job page", async () => {
    const page = await show(JobScreen);
    const named = page.words();
    seen.several = false;
    const alone = (await show(JobScreen)).words();
    seen.several = true;
    seen.actions = ["job.create", "job.add_own", "job.close"];
    const own = (await show(JobScreen)).words();
    Object.assign(seen, { actions: ["job.add_own", "job.close"], named: false });
    const unread = (await show(JobScreen)).words();

    expect(named).toContain(NAME);
    expect(own).not.toContain(NAME);
    expect(alone).not.toContain(NAME);
    expect(unread).not.toContain(NAME);
  });

  it("Given a business is picked, then its name is on the form, the button, the job and the close screen (parent): the close screen", async () => {
    const named = (await show(CloseJobScreen)).words();
    seen.several = false;
    const alone = (await show(CloseJobScreen)).words();
    seen.several = true;
    seen.named = false;
    const unread = (await show(CloseJobScreen)).words();

    expect(named.some((word) => word === `Sarah Miller, #1042, ${NAME}`)).toBe(true);
    expect(alone.join()).not.toContain(NAME);
    expect(unread.join()).not.toContain(NAME);
  });
});
