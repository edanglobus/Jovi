// Spec: agent-os/specs/2026-12-26-1930-job-page-actions (B786), "Change the tech, phone": the real sheet on a job a tech holds.
import type { JobDetail } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, never, open, seen, start } from "../../../test/screen.fake";
import {
  BUSINESS,
  CARLOS,
  carlos,
  DANI,
  daniBusy,
  freeTechs,
  JOB,
  jobDetail,
  MIKE,
  tech,
} from "./fake-who";
import { changeTechRoute } from "./routes";
import { WhoTakesItScreen } from "./screens/WhoTakesItScreen";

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
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

const NOW = "2026-12-22T20:10:00.000Z";
const held = { status: "accepted", techId: DANI, techName: "Dani" } as const;
const TAKE_BACK = "Take back, no tech yet";
const MOVE_BODY = { businessId: BUSINESS, techId: CARLOS, allowOverlap: false };

async function openSheet(
  parts: Partial<JobDetail> = held,
  routes: Parameters<typeof fakeRoutes>[0] = {},
  isChange = true,
) {
  const api = fakeRoutes({
    listUnavailableTechs: () => good({ techIds: [] }),
    getFreeTechs: () => good(freeTechs([carlos, { ...daniBusy, current: true }])),
    getJobDetail: () => good({ job: jobDetail(parts) }),
    takeBackJob: () => good({}),
    ...routes,
  });
  const page = await open(() =>
    jsx(WhoTakesItScreen, { businessId: BUSINESS, jobId: JOB, isChange }),
  );
  return { api, page, moves: () => api.asked("takeBackJob").map(({ body }) => body) };
}

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [BUSINESS]: ["job.assign", "job.view_all"] };
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the sheet on a held job", () => {
  it('Given the sheet on a held job, then it is titled "Change the tech", the holder is first with no button, the others have Move, and there is no offer', async () => {
    const { page } = await openSheet();

    expect(page.parts("SheetPage")[0]).toMatchObject({ title: "Change the tech" });
    expect(page.rows().map(({ title, end }) => [title, end])).toEqual([
      ["Dani", undefined],
      ["Carlos Mendez", "Move"],
    ]);
    expect(page.row("Dani")?.line).toBe("Has this job now");
    expect(page.text()).not.toMatch(/Offer to/);
  });

  it("Given a team with nobody but the holder, then the note says so, as no new tech gets a message", async () => {
    const { page } = await openSheet(held, {
      getFreeTechs: () => good(freeTechs([{ ...daniBusy, current: true }])),
    });

    expect(page.text()).toContain("There's nobody else to give it to yet. Invite techs from Team.");
    expect(page.text()).not.toContain("get a message");
  });

  it("Given an accepted job, when Move is pressed, then `takeBackJob` is sent once with that tech and the sheet closes", async () => {
    const { page, moves } = await openSheet();

    await page.press("Move");
    await page.press("Move");

    expect(moves()).toEqual([MOVE_BODY]);
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["on_the_way", "Dani is on the way"],
    ["arrived", "Dani is already there"],
  ] as const)(
    "Given a job on the way or arrived (%s), when Move is pressed, then it asks first; Keep sends nothing, Move sends it",
    async (status, title) => {
      const { page, moves } = await openSheet({ ...held, status });

      await page.press("Move");
      const asked = [page.words().includes(title), moves().length];
      await page.press("Keep Dani");
      const kept = [page.words().includes(title), moves().length];
      await page.press("Move");
      const go = page.parts("Dialog").find((dialog) => dialog.title === title)?.second;
      (go as { onPress: () => void }).onPress();
      await vi.waitFor(() => expect(moves()).toEqual([MOVE_BODY]));

      expect(asked).toEqual([true, 0]);
      expect(kept).toEqual([false, 0]);
    },
  );

  it("Given the tech left for the job after the sheet was read, when Move is pressed, then it asks first", async () => {
    const { page, api, moves } = await openSheet();
    api.routes.getJobDetail = () => good({ job: jobDetail({ ...held, status: "on_the_way" }) });

    await page.press("Move");

    expect(page.words()).toContain("Dani is on the way");
    expect(moves()).toEqual([]);
  });

  it("Given another tech got the job after the sheet was read, when Move is pressed, then nothing is sent and it says so", async () => {
    const { page, api, moves } = await openSheet();
    api.routes.getJobDetail = () => good({ job: jobDetail({ ...held, techId: MIKE }) });

    await page.press("Move");

    expect(page.red()).toHaveLength(1);
    expect(moves()).toEqual([]);
  });

  it("Given another tech got the job while the question was open, when the person says yes, then nothing is sent and it says so (B789)", async () => {
    const { page, api, moves } = await openSheet({ ...held, status: "on_the_way" });
    await page.press(TAKE_BACK);
    api.routes.getJobDetail = () => good({ job: jobDetail({ ...held, techId: MIKE }) });

    await page.press("Take back");

    expect(page.red()).toHaveLength(1);
    expect(moves()).toEqual([]);
  });

  it("Given the person takes the job from themselves, then no question says they get a message", async () => {
    const { page } = await openSheet({ ...held, status: "arrived", techId: seen.userId });

    await page.press("Move");
    const move = page.text();
    await page.press("Keep Dani");
    await page.press(TAKE_BACK);

    expect(move).toContain("Move the job to Carlos Mendez?");
    expect(`${move} ${page.text()}`).not.toContain("Dani gets a message");
  });

  // Spec: agent-os/specs/2027-01-02-1030-built-like-the-pictures (B1041)
  it("Given the owner can take it from the tech, then their own row says I'll take it, not their name", async () => {
    const own = tech(seen.userId, "Olive");
    const { page } = await openSheet(held, {
      getFreeTechs: () => good(freeTechs([own, carlos, { ...daniBusy, current: true }])),
    });

    expect(page.text()).toContain("I'll take it");
    expect(page.text()).not.toContain("Olive");
  });

  it("Given Take back, when pressed, then it asks first, then `takeBackJob` is sent with no tech", async () => {
    const { page, moves } = await openSheet();

    await page.press(TAKE_BACK);
    const before = moves().length;
    await page.press("Take back");

    expect(before).toBe(0);
    expect(moves()).toEqual([{ businessId: BUSINESS, allowOverlap: false }]);
  });

  it("Given the new tech is busy, then the overlap question shows, and Assign anyway sends the move with `allowOverlap`", async () => {
    const answers = [bad("tech_busy", 409), good({})];
    const { page, moves } = await openSheet(held, { takeBackJob: () => answers.shift() });

    await page.press("Move");
    await page.press("Send to Carlos Mendez anyway");

    expect(moves()).toEqual([MOVE_BODY, { ...MOVE_BODY, allowOverlap: true }]);
  });

  it("Given a move that failed, then its words show and the list stays; Try again sends the same move", async () => {
    const answers = [bad("service_unavailable"), good({})];
    const { page, moves } = await openSheet(held, { takeBackJob: () => answers.shift() });

    await page.press("Move");
    const [failed, rows] = [page.red().length, page.rows().length];
    await page.press("Try again");

    expect([failed, rows]).toEqual([1, 2]);
    expect(moves()).toEqual([MOVE_BODY, MOVE_BODY]);
  });

  it("Given the job lost its tech meanwhile, then the sheet is the assign list; given it was closed, then it says so", async () => {
    const { page } = await openSheet({ status: "new", techId: null, techName: null });
    const title = page.parts("SheetPage")[0]?.title;
    const assigns = page.canPress("Assign");
    await leave();
    await start(NOW);
    const closed = await openSheet({ ...held, status: "done" });

    expect([title, assigns]).toEqual(["Who should take it?", true]);
    expect(closed.page.rows()).toEqual([]);
    expect(closed.page.words()).toContain("Close");
  });

  it("Given the sheet opened with Assign and the job was taken meanwhile, then it says who has it, as before", async () => {
    const { page } = await openSheet(held, {}, false);

    expect(page.rows()).toEqual([]);
    expect(page.text()).toContain("Dani");
  });

  it("Given someone without `job.assign` or `job.view_all`, then the sheet reads nothing", async () => {
    seen.businesses = { [BUSINESS]: ["job.view_all"] };

    const { page, api } = await openSheet(held, { getJobDetail: never });

    expect(api.asked("getJobDetail")).toEqual([]);
    expect(page.rows()).toEqual([]);
  });
});

describe("the way in", () => {
  it("Given someone without `job.assign` or `job.view_all`, or a job no tech holds, then there is no Change", () => {
    const job = { id: JOB, status: "accepted" } as const;
    const all = ["job.assign", "job.view_all"] as const;

    const routes = [
      changeTechRoute(job, BUSINESS, { [BUSINESS]: ["job.assign"] }),
      changeTechRoute(job, BUSINESS, { [BUSINESS]: ["job.view_all"] }),
      ...(["new", "offered", "done", "canceled"] as const).map((status) =>
        changeTechRoute({ id: JOB, status }, BUSINESS, { [BUSINESS]: all }),
      ),
    ];

    expect(routes).toEqual([null, null, null, null, null, null]);
    expect(changeTechRoute(job, BUSINESS, { [BUSINESS]: all })).not.toBeNull();
  });
});
