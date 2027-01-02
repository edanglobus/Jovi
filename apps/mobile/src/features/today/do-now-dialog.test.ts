// Spec: agent-os/specs/2026-12-26-1930-today-shows-waiting-jobs (B764): the page holds the Do it now dialog,
// so a list read again under it never changes the question. The real screen and dialog, over stand-in lists.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  leave,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import type { NowJob } from "../do-now";
import { TodayScreen } from "./screens/TodayScreen";

const B = "0193b6a0-7c00-7000-8000-00000000000a";
/** An employer of theirs: no board, so their later jobs there show in their own list. */
const EMPLOYER = "0193b6a0-7c00-7000-8000-00000000000b";
const CARLOS = { id: "0193b6a0-7c00-7000-8000-0000000000a1", name: "Carlos" };
const DANI = { id: "0193b6a0-7c00-7000-8000-0000000000a2", name: "Dani" };
const JOB: NowJob = {
  businessId: B,
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  title: "Kevin Brooks, Car key",
  tech: CARLOS,
  planned: "Tue, Dec 29, 3:00 PM",
};
/** The job of every list now; null: it left them. */
const list = vi.hoisted(() => ({ job: null as unknown }));

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../opening", () => ({ useDayIsReady: () => undefined }));
vi.mock("../me", () => ({ useMyName: () => undefined }));
vi.mock("../insights", () => ({ useEarnedToday: () => null }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  BusinessesLeftOutNotice: () => null,
  useBusinessNames: () => undefined,
}));
// The door loads its parts with `require`, which the stand-ins don't reach.
vi.mock("../do-now", () => vi.importActual("../do-now/components/DoNow"));
vi.mock("../new-job", () => ({ UnfinishedJobs: () => null }));
vi.mock("../appearance", () => ({ useDayOnPage: () => undefined, useIsNewLook: () => false }));
vi.mock("../set-up", () => ({ StartBusinessCard: () => null }));
vi.mock("../my-schedule", () => ({ hasScheduleRow: () => true, MyScheduleLink: () => null }));
vi.mock("../team", () => ({
  JoinTeamCard: () => null,
  PendingJoin: () => null,
  usePendingJoin: () => ({}),
}));

/** A list with one row, whose button is named after the list. */
function rowOf(name: string) {
  return ({ onDoNow }: { onDoNow: (job: NowJob) => void }) =>
    list.job
      ? jsx("Button" as never, {
          onPress: () => onDoNow(list.job as NowJob),
          children: `Row of ${name}`,
        })
      : null;
}
vi.mock("../board", () => ({
  boardBusinesses: () => [B],
  useBoards: () => [{ businessId: B, state: "ready" }],
  useMayShowGetStarted: () => false,
  BusinessBoard: rowOf("board"),
  GetStartedCard: () => null,
}));
vi.mock("../tech-job", () => ({
  acceptsJobs: () => true,
  useTechDay: () => ({ day: { next: {}, later: [], comingUp: [] }, problem: null }),
  useTodayOffers: () => ({ count: 0, problem: null }),
  jobRoute: () => "/",
  LaterJobs: rowOf("later"),
  NextJob: rowOf("next"),
  OfferCards: () => null,
  OutboxBar: () => null,
  TakingJobs: () => null,
}));

async function pressMain(page: Page) {
  const { main } = page.parts("Dialog")[0] as { main: { onPress: () => void } };
  main.onPress();
  await settle();
}

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = {
    [B]: ["job.view_all", "job.create", "job.accept", "job.update_status"],
    [EMPLOYER]: ["job.accept", "job.update_status"],
  };
  list.job = JOB;
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Do it now on Today", () => {
  it.each(["next", "board", "later"])(
    "Given a row of the %s list, when its Do it now is pressed, then the dialog asks about that job",
    async (name) => {
      const page = await open(TodayScreen);

      await page.press(`Row of ${name}`);

      expect(page.words()).toContain(
        "It is planned for Tue, Dec 29, 3:00 PM. Carlos will be told.",
      );
    },
  );

  it.each([
    ["is Dani's now", { ...JOB, tech: DANI }],
    ["left the list", null],
  ])(
    "Given the dialog is open, when the lists are read again and the job %s, then the question and the tech sent stay the same",
    async (_, next) => {
      const api = fakeRoutes({ doJobNow: () => bad("tech_busy", 409) });
      const page = await open(TodayScreen);
      await page.press("Row of board");
      list.job = next;

      await pressMain(page);

      expect(page.words()).toContain("Carlos has another job now");
      await pressMain(page);
      expect(api.asked("doJobNow")).toMatchObject([
        { body: { techId: CARLOS.id, allowOverlap: false } },
        { body: { techId: CARLOS.id, allowOverlap: true } },
      ]);
    },
  );
});
