// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (B324, "Download first", the lines
// marked [P]): "Download my data" on the phone, over a fake API that decides as apps/api does: 403
// for the whole file when a business shows every job but gives no `export.run`, then 422 above
// EXPORT_INSTANT_MAX_JOBS. Assumed: `createMyData(deps)` with one `view()` in words; the module
// reads the business names from the API itself.
import {
  type ApiClient,
  type ApiResult,
  type BusinessActions,
  EXPORT_INSTANT_MAX_JOBS,
  exportJobs,
  getAccountDeletion,
  listMyBusinesses,
  queueJobsExport,
  type RouteContract,
  type SessionState,
  XLSX_MIME_TYPE,
} from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { createMyData } from "./my-data";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const BRIGHT_HOME = "0193b6a0-7c00-7000-8000-00000000000a";
const FAST_FIX = "0193b6a0-7c00-7000-8000-00000000000b";
const CITY_CARE = "0193b6a0-7c00-7000-8000-00000000000c";
const NAMES: Record<string, string> = {
  [BRIGHT_HOME]: "Bright Home",
  [FAST_FIX]: "Fast Fix",
  [CITY_CARE]: "City Care",
};
const OWNER = ["business.manage", "job.view_all", "export.run"] as const;
/** Sees every job but may not export them. */
const DISPATCHER = ["job.view_all", "job.assign"] as const;
const TECH = ["job.accept", "balance.view_own"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Answer = ApiResult<unknown>;
type Body = { id?: string; businessId?: string };
const fail = (status: number, code: string): Answer => ({
  ok: false,
  status,
  error: { code, message: code },
});
const noAnswer: Answer = {
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
};

function setUp({ businesses, jobs = 12 }: { businesses: BusinessActions; jobs?: number }) {
  const calls: { id: string; input: { body?: Body } }[] = [];
  /** Answers instead of the work, by route id and (for the queue) business. */
  const planned = new Map<string, Answer>();
  let hold: Promise<void> | undefined;
  let made = 0;
  let state: SessionState = {
    status: "signed_in",
    session: { accessToken: "token-dani", userId: DANI },
  };
  const ids = Object.keys(businesses);

  const exportNow = (): Answer => {
    const isRefused = Object.values(businesses).some(
      (actions) => actions.includes("job.view_all") && !actions.includes("export.run"),
    );
    if (isRefused) return fail(403, "permission_denied");
    if (jobs > EXPORT_INSTANT_MAX_JOBS) return fail(422, "export_too_large");
    return {
      ok: true,
      value: { fileBase64: "UEsDBA==", mimeType: XLSX_MIME_TYPE, jobs, totals: [] },
    };
  };
  const queue = ({ id, businessId = "" }: Body): Answer => {
    if (!businesses[businessId]?.includes("export.run")) return fail(403, "permission_denied");
    const createdAt = "2026-12-22T15:00:00.000Z";
    const times = { createdAt, readyAt: null, expiresAt: null };
    return { ok: true, value: { export: { id, businessId, state: "building", jobs, ...times } } };
  };
  const deletion = (): Answer => {
    const rows = ids.map((businessId) => ({
      businessId,
      name: NAMES[businessId],
      closes: false,
      balances: [],
      startedJobs: 0,
    }));
    return { ok: true, value: { canDelete: true, businesses: rows } };
  };
  const mine = (): Answer => ({
    ok: true,
    value: { businesses: ids.map((id) => ({ id, name: NAMES[id], owner: false, features: [] })) },
  });
  const routes: Record<string, (body: Body) => Answer> = {
    [exportJobs.id]: exportNow,
    [queueJobsExport.id]: queue,
    [getAccountDeletion.id]: deletion,
    [listMyBusinesses.id]: mine,
  };
  const work = (id: string, body: Body): Answer => {
    const route = routes[id];
    if (!route) throw new Error(`the data card never calls ${id}`);
    return route(body);
  };
  const api = {
    call: (async (route: RouteContract, input: { body?: Body }) => {
      calls.push({ id: route.id, input });
      const body = input.body ?? {};
      route.body?.parse(input.body);
      const key = `${route.id} ${body.businessId ?? ""}`.trim();
      const answer = planned.get(key) ?? work(route.id, body);
      planned.delete(key);
      if (route.id === exportJobs.id) await hold;
      return answer.ok ? { ok: true, value: route.response.schema?.parse(answer.value) } : answer;
    }) as ApiClient["call"],
  };
  const files = {
    write: vi.fn(async (userId: string, name: string, _base64: string) => {
      return `file:///cache/exports/${userId}/${name}`;
    }),
    share: vi.fn(async (_uri: string, _mimeType: string) => undefined),
    remove: vi.fn(async (_userId: string) => undefined),
  };
  /** As shell/account-wipe.ts: "sent" is not deleted, and "deleted" outlives the wipe of the mark. */
  let known: "sent" | "deleted" | null = null;
  const data = createMyData({
    api,
    userId: DANI,
    session: { state: () => state },
    businesses,
    files,
    accountWipe: { isDeleted: async (userId) => userId === DANI && known === "deleted" },
    newId: () => {
      made += 1;
      return `0193b6a0-7c00-7000-8000-${String(made).padStart(12, "0")}`;
    },
  });
  return {
    data,
    files,
    bodies: (id: string) => calls.filter((one) => one.id === id).map((one) => one.input.body),
    plan: (key: string, answer: Answer) => void planned.set(key, answer),
    holdExport() {
      let release: () => void = () => undefined;
      hold = new Promise<void>((resolve) => {
        release = resolve;
      });
      return () => release();
    },
    signIn: (userId: string | null) => {
      state = userId
        ? { status: "signed_in", session: { accessToken: `token-${userId}`, userId } }
        : { status: "signed_out" };
    },
    setAccount: (next: typeof known) => {
      known = next;
    },
    text: () => data.view().lines.join("\n"),
  };
}

describe("Download first (B324)", () => {
  it('Given 2,000 jobs or fewer, when "Download my data" is pressed, then `exportJobs` is asked once with no filter and the file opens in the share sheet', async () => {
    const { data, files, bodies } = setUp({ businesses: { [BRIGHT_HOME]: TECH }, jobs: 2_000 });

    await Promise.all([data.download(), data.download()]);

    expect(bodies(exportJobs.id)).toEqual([{}]);
    expect(bodies(queueJobsExport.id)).toEqual([]);
    expect(files.write).toHaveBeenCalledTimes(1);
    expect(files.write).toHaveBeenCalledWith(DANI, expect.stringMatching(/\.xlsx$/), "UEsDBA==");
    const uri = await files.write.mock.results[0]?.value;
    expect(files.share.mock.calls).toEqual([[uri, XLSX_MIME_TYPE]]);
    expect(data.view().tryAgain).toBeNull();
  });

  it("Given `exportJobs` answers `export_too_large`, when the person has `export.run` in two businesses, then one export is queued for each, the screen says to wait for the notice before deleting, and a business without `export.run` is named as not included", async () => {
    const { data, bodies, text, files } = setUp({
      businesses: { [BRIGHT_HOME]: OWNER, [FAST_FIX]: OWNER, [CITY_CARE]: TECH },
      jobs: 2_001,
    });

    await data.download();

    const queued = bodies(queueJobsExport.id);
    expect(queued).toEqual([
      { id: expect.stringMatching(UUID), businessId: BRIGHT_HOME },
      { id: expect.stringMatching(UUID), businessId: FAST_FIX },
    ]);
    expect(queued[0]?.id).not.toBe(queued[1]?.id);
    expect(data.view()).toMatchObject({ state: "queued", tryAgain: null });
    expect(text()).toMatch(/wait.*(before you delete|before deleting)/i);
    expect(text()).toMatch(/City Care.*not included|not included.*City Care/i);
    expect(files.write).not.toHaveBeenCalled();
  });

  it("Given that answer and no `export.run`, then nothing is queued and the screen points to History, month by month", async () => {
    const { data, bodies, text } = setUp({ businesses: { [BRIGHT_HOME]: TECH }, jobs: 2_001 });

    await data.download();

    expect(bodies(queueJobsExport.id)).toEqual([]);
    expect(text()).toMatch(/History/);
    expect(text()).toMatch(/month/i);
    expect(data.view().tryAgain).toBeNull();
  });

  it.each([
    ["too many exports", fail(429, "too_many_exports")],
    ["no answer", noAnswer],
  ])(
    "Given two exports are queued and one fails (%s), then that business is named, and Try again sends only that one with the same id",
    async (_, answer) => {
      const { data, bodies, plan, text } = setUp({
        businesses: { [BRIGHT_HOME]: OWNER, [FAST_FIX]: OWNER },
        jobs: 2_001,
      });
      plan(`${queueJobsExport.id} ${FAST_FIX}`, answer);

      await data.download();
      const failed = text();
      const { tryAgain } = data.view();
      await data.tryAgain();

      const [, second, third, ...more] = bodies(queueJobsExport.id);
      expect(failed).toContain("Fast Fix");
      // Bright Home's file is being built: it can't be opened after the delete.
      expect(failed).toMatch(/wait.*before you delete/i);
      expect(tryAgain).toBe("Try again");
      expect(second?.businessId).toBe(FAST_FIX);
      expect(third).toEqual(second);
      expect(more).toEqual([]);
      expect(bodies(exportJobs.id)).toHaveLength(1);
      expect(data.view()).toMatchObject({ state: "queued", tryAgain: null });
    },
  );

  it("Given `exportJobs` answers `permission_denied`, then the screen names the businesses whose jobs can't be downloaded, points to History and has no Try again", async () => {
    const { data, bodies, text } = setUp({
      businesses: { [BRIGHT_HOME]: OWNER, [FAST_FIX]: DISPATCHER, [CITY_CARE]: TECH },
    });

    await data.download();

    expect(text()).toContain("Fast Fix");
    expect(text()).not.toMatch(/Bright Home|City Care/);
    expect(text()).toMatch(/History/);
    expect(data.view()).toMatchObject({ state: "refused", tryAgain: null });
    expect(bodies(queueJobsExport.id)).toEqual([]);
  });

  it.each([
    ["no network", noAnswer],
    ["a 5xx", fail(503, "database_busy")],
  ])(
    "Given the export fails for another reason (%s), then an error with Try again shows",
    async (_, answer) => {
      const { data, files, plan, text } = setUp({ businesses: { [BRIGHT_HOME]: TECH } });
      plan(exportJobs.id, answer);

      await data.download();
      const failed = { ...data.view(), text: text() };
      await data.tryAgain();

      expect(failed).toMatchObject({ state: "failed", tryAgain: "Try again" });
      expect(failed.text).not.toBe("");
      expect(files.share).toHaveBeenCalledTimes(1);
    },
  );

  it("Given the phone can't write the file, then an error with Try again shows", async () => {
    const { data, files } = setUp({ businesses: { [BRIGHT_HOME]: TECH } });
    files.write.mockRejectedValueOnce(new Error("disk full"));

    await data.download();

    expect(data.view()).toMatchObject({ state: "failed", tryAgain: "Try again" });
    expect(files.share).not.toHaveBeenCalled();
  });

  it("Given Dani's export is on its way, when her session ends, Mike logs in and the answer lands, then no file is written and no share sheet opens", async () => {
    const { data, files, bodies, holdExport, signIn } = setUp({
      businesses: { [BRIGHT_HOME]: TECH },
    });
    const release = holdExport();

    const downloading = data.download();
    await vi.waitFor(() => expect(bodies(exportJobs.id)).toHaveLength(1));
    signIn(null);
    signIn(MIKE);
    release();
    await downloading;

    expect(files.write).not.toHaveBeenCalled();
    expect(files.share).not.toHaveBeenCalled();
  });

  it.each([
    ["Mike logs in", "mike"],
    ["Dani's account is known to be deleted", "deleted"],
  ])(
    "Given Dani's file is being written, when %s before it is done, then the file is removed and no share sheet opens",
    async (_, what) => {
      const { data, files, signIn, setAccount } = setUp({ businesses: { [BRIGHT_HOME]: TECH } });
      files.write.mockImplementationOnce(async () => {
        if (what === "mike") signIn(MIKE);
        else setAccount("deleted");
        return "file:///cache/my-data/dani/jovi-jobs.xlsx";
      });

      await data.download();

      expect(files.remove.mock.calls).toEqual([[DANI]]);
      expect(files.share).not.toHaveBeenCalled();
    },
  );

  it("Given the delete answered 200 and the wipe ended, when the export lands before the log out, then the file is removed and no share sheet opens", async () => {
    const { data, files, bodies, holdExport, setAccount } = setUp({
      businesses: { [BRIGHT_HOME]: TECH },
    });
    const release = holdExport();
    const downloading = data.download();
    await vi.waitFor(() => expect(bodies(exportJobs.id)).toHaveLength(1));
    setAccount("deleted");

    release();
    await downloading;

    expect(files.write).toHaveBeenCalledTimes(1);
    expect(files.remove.mock.calls).toEqual([[DANI]]);
    expect(files.share).not.toHaveBeenCalled();
  });

  it("Given a delete with no answer yet, when the file is written, then it is shared as always", async () => {
    const { data, files, setAccount } = setUp({ businesses: { [BRIGHT_HOME]: TECH } });
    setAccount("sent");

    await data.download();

    expect(files.share).toHaveBeenCalledTimes(1);
    expect(files.remove).not.toHaveBeenCalled();
  });

  it("Given Dani's big export is refused after Mike logged in, then nothing is queued with Mike's token", async () => {
    const { data, bodies, holdExport, signIn } = setUp({
      businesses: { [BRIGHT_HOME]: OWNER },
      jobs: 2_001,
    });
    const release = holdExport();

    const downloading = data.download();
    await vi.waitFor(() => expect(bodies(exportJobs.id)).toHaveLength(1));
    signIn(MIKE);
    release();
    await downloading;

    expect(bodies(queueJobsExport.id)).toEqual([]);
  });
});
