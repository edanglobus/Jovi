// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Background, B673). The street behind
// Today in the shell: never a second mascot, and what he does by the board and the clock.
// No network: getApi is a fake that answers by route id.
import type { Board, GetStarted } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mascotsIn, streetIn } from "../../../test/background-pictures.fake";
import { board, boardJob } from "../../../test/board.fake";
import { createFakeLiveJobs } from "../../../test/live-jobs.fake";
import { AppShell } from "../shell";
import { DashboardPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { A, OWNER } = vi.hoisted(() => ({
  A: "0193b6a0-7c00-7000-8000-00000000000a",
  OWNER: ["business.manage", "team.manage", "job.create", "job.assign", "job.view_all"],
}));

type Answer = { ok: boolean; [part: string]: unknown };
const world = vi.hoisted(() => ({
  board: undefined as unknown,
  started: undefined as unknown,
  liveJobs: undefined as unknown,
}));
vi.mock("../../config", () => ({ getConfig: () => ({}) }));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }) => {
      if (route.id === "getBoard") return world.board;
      if (route.id === "getGetStarted") return world.started;
      // Any job, so it is not a new owner's first day.
      if (route.id === "searchJobs") {
        return { ok: true, value: { items: [{ id: A }], nextCursor: null, totals: [] } };
      }
      return { ok: false, status: 404, error: { code: "not_found", message: "not_found" } };
    },
  }),
}));
vi.mock("../auth", () => {
  const businesses = { [A]: OWNER };
  return {
    useBusinesses: () => businesses,
    useUserId: () => "user-1",
    getWebAuth: () => ({ liveJobs: world.liveJobs }),
  };
});

const ok = (value: unknown): Answer => ({ ok: true, value });
const failed = (code: string, status: number): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});
const checklist = (hidden: boolean): GetStarted => ({
  steps: [{ key: "create_job", done: false }],
  doneCount: 0,
  allDone: false,
  hidden,
  show: !hidden,
});
const never = new Promise<Answer>(() => undefined);
/** A time on the device's own clock. */
const at = (hour: number, minute = 0) => new Date(2026, 11, 22, hour, minute);

let host: HTMLElement;
let root: Root;
let client: QueryClient;

const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

async function open({
  now = at(10),
  jobs = {},
  today = ok(board({ day: "2026-12-22", ...jobs })),
  started = ok(checklist(true)),
}: {
  now?: Date;
  jobs?: Partial<Board>;
  today?: Answer | Promise<Answer>;
  started?: Answer | Promise<Answer>;
}) {
  vi.useFakeTimers({ now });
  world.board = today;
  world.started = started;
  world.liveJobs = createFakeLiveJobs("live").liveJobs;
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <AppShell pathname="/" businesses={{ [A]: OWNER } as never}>
          <DashboardPage />
        </AppShell>
      </QueryClientProvider>,
    ),
  );
  // The drawing loads after the page.
  await act(() => vi.dynamicImportSettled());
  for (let i = 0; i < 5; i += 1) await wait(5);
}
const main = () => host.querySelector("main") as HTMLElement;
const MORNING = ["houses-morning"];

beforeEach(() => {
  localStorage.setItem("jovi.background", "street");
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the street on Today has no second mascot (B673)", () => {
  it("Given Get started shows with him on it, then the street has none, and he comes there once the card is gone", async () => {
    await open({ started: ok(checklist(false)) });
    const withCard = mascotsIn(main());

    world.started = ok(checklist(true));
    await wait(61_000);

    expect(withCard).toEqual(["peek"]);
    expect(mascotsIn(main())).toEqual(["wave"]);
    expect(streetIn(main())).toEqual(MORNING);
  });

  it("Given Get started has not answered, then he is left out, so he never shows and jumps away", async () => {
    await open({ started: never });

    expect(streetIn(main())).toEqual(MORNING);
    expect(mascotsIn(main())).toEqual([]);
  });

  it.each([
    ["hidden", ok(checklist(true))],
    ["refused", failed("permission_denied", 403)],
    ["failed after its last try", failed("internal", 500)],
  ])("Given Get started is %s, then exactly one mascot shows", async (_, started) => {
    await open({ started });

    await wait(10_000);

    expect(mascotsIn(main())).toEqual(["wave"]);
  });

  it.each([
    ["loading", never],
    ["an error", failed("internal", 500)],
  ])("Given Today is %s, then the street shows with no mascot", async (_, today) => {
    await open({ today });

    expect(streetIn(main())).toEqual(MORNING);
    expect(mascotsIn(main())).toEqual([]);
  });
});

describe("the street beside an error (B673)", () => {
  it("Given Today stands and then can't be read again, then the street stays and he goes, as he is never beside an error", async () => {
    await open({});
    const before = mascotsIn(main());

    world.board = failed("internal", 500);
    await wait(180_000);

    expect(main().textContent).toContain("Couldn't refresh");
    expect(before).toEqual(["wave"]);
    expect(streetIn(main())).toEqual(MORNING);
    expect(mascotsIn(main())).toEqual([]);
  });
});

describe("the street follows the day (B673)", () => {
  const closed = [boardJob({ status: "done" }), boardJob({ status: "canceled" })];

  it.each([
    ["all jobs are done or canceled, then he sleeps", { closed }, "asleep"],
    ["a job is open now, then he does not", { closed, openNow: [boardJob()] }, "thumbs-up"],
    ["a job is later today, then he does not", { closed, today: [boardJob()] }, "thumbs-up"],
  ])("Given it is after 17:00 and %s", async (_, jobs, pose) => {
    await open({ now: at(18), jobs });

    expect(mascotsIn(main())).toEqual([pose]);
  });

  it("Given Today is open at 16:59, when 17:00 comes, then it is evening without a reload", async () => {
    await open({ now: at(16, 59) });
    const before = [...streetIn(main()), ...mascotsIn(main())];

    await wait(61_000);

    expect(before).toEqual([...MORNING, "wave"]);
    expect(streetIn(main())).toEqual(["houses-evening"]);
    expect(mascotsIn(main())).toEqual(["thumbs-up"]);
  });
});
