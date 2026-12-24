// Spec: agent-os/specs/2026-12-24-0600-phone-tech-adds-job (B436): the businesses a job can be for come from
// the schedule's read, so its saved copy gives them with no network. The real hook runs; these few lines
// stand in for React and the query.
// Assumed: hooks/use-work-businesses.ts has useWorkBusinesses(), giving { businesses: { id, name,
// timeZone }[] | undefined, state: ScheduleState, refetch() }, exported from the feature's door.
import { describe, expect, it, vi } from "vitest";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const B = "0193b6a0-7c00-7000-8000-00000000000b";

vi.mock("react", () => ({
  useState: (first: unknown) => [first, () => undefined],
  useMemo: (make: () => unknown) => make(),
  useCallback: (run: unknown) => run,
  useEffect: () => undefined,
}));
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (options: unknown) => options,
  skipToken: Symbol("skipToken"),
  // The schedule's read answered from the phone's saved copy; no other read has an answer.
  useQuery: (options: { queryKey: unknown[] }) => ({
    data:
      options.queryKey[0] === "mySchedule"
        ? {
            saved: true,
            value: {
              businesses: [
                {
                  id: B,
                  name: "Bright Home Services",
                  timeZone: "America/New_York",
                  today: "2026-12-24",
                },
              ],
              jobs: [],
            },
          }
        : undefined,
    error: null,
    isPending: options.queryKey[0] !== "mySchedule",
    dataUpdatedAt: 0,
    refetch: () => undefined,
  }),
  useQueries: () => [],
}));
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("../auth", () => ({
  api: {},
  isOffline: () => false,
  valueOrThrow: () => undefined,
  useSignedIn: () => ({ userId: DANI, businesses: { [B]: ["job.add_own", "job.update_status"] } }),
}));
vi.mock("../shell", () => ({ useAppActive: () => true }));
vi.mock("./hooks/phone-reads", () => ({ readMySchedule: async () => undefined }));

describe("the businesses a job can be for", () => {
  it("Given no network and a saved schedule, then its businesses show", async () => {
    const { useWorkBusinesses } = await import("./hooks/use-work-businesses");

    const work = useWorkBusinesses();

    expect(work.businesses).toMatchObject([
      { id: B, name: "Bright Home Services", timeZone: "America/New_York" },
    ]);
    expect(work.state).toBe("offline");
  });
});
