// Spec: agent-os/specs/2026-12-26-0900-tax-on-top, "Phone" (B720): Tax on New job, on the real form.
import { createJob } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import { MorePart } from "./components/MorePart";
import { NewJobForm } from "./components/NewJobForm";
import { A, filled, JOB, lockout, OWNER } from "./fake-new-job";
import { emptyDraft, moreLabel } from "./form";
import { useNewJob } from "./hooks/use-new-job";
import { toOwnBody } from "./own-job";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-crypto", () => ({
  randomUUID: () => "0193b6a0-7c00-7000-8000-0000000000ff",
  getRandomBytes: (count: number) => new Uint8Array(count).fill(7),
}));
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", () => ({ onAccountWipe: () => undefined, useAppActive: () => true }));
vi.mock("@react-native-community/datetimepicker", () => ({ default: () => null }));
vi.mock("./hooks/use-address-suggestions", () => ({
  useAddressSuggestions: () => ({ rows: [], type: () => undefined, pick: () => undefined }),
}));

let api: ReturnType<typeof fakeRoutes>;
let rate: unknown;

beforeEach(async () => {
  await start("2026-12-15T15:07:00.000Z");
  signInAs(OWNER);
  seen.kept.clear();
  rate = good({ taxBasisPoints: 825 });
  api = fakeRoutes({
    getBusinessTaxRate: () => rate,
    listJobTypes: () => good({ jobTypes: [lockout] }),
    getBoard: () => good({ timeZone: "America/Chicago", techs: [], columns: [] }),
    createJob: () => bad("database_busy", 503),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

const openForm = async () => {
  const onClose = () => undefined;
  const page = await open(() =>
    NewJobForm({
      form: useNewJob({
        businessId: A,
        userId: OWNER,
        canSeeCustomers: false,
        canAssign: false,
        canAccept: false,
        canList: false,
        onCreated: onClose,
      }),
      businessRow: null,
      onClose,
    }),
  );
  await settle();
  return page;
};
const taxOn = (page: Page) => page.field("Tax");
/** Fills what a job must have, and presses the main button. */
async function create(page: Page) {
  await page.type("Phone", "512-201-4410");
  await page.type("Address", "12 Oak St");
  await page.pick(lockout.name);
  await page.type("Door", "Front");
  await page.press("Create job");
}
const sent = () =>
  api.asked("createJob").map(({ body }) => createJob.body.parse(body).taxBasisPoints);

describe("Tax on New job", () => {
  it("Given a saved rate of 8.25%, when New job opens, then Tax starts with it, the part stays closed, and the job is sent with it", async () => {
    const page = await openForm();
    const shown = taxOn(page)?.value;
    const isOpen = page.parts("MoreRow")[0]?.open;

    await create(page);

    expect([shown, isOpen]).toEqual(["8.25%", false]);
    expect(sent()).toEqual([825]);
  });

  it.each([
    ["changed to 5", "5", 500],
    ["emptied", "", 0],
  ])("Given a saved rate, when Tax is %s, then that is sent", async (_, typed, expected) => {
    const page = await openForm();

    await page.type("Tax", typed);
    await create(page);

    expect(sent()).toEqual([expected]);
  });

  it.each(["101", "abc"])(
    'Given "%s" in Tax, then nothing is sent and the field says what to type; typing again clears it',
    async (typed) => {
      const page = await openForm();
      await page.type("Tax", typed);
      await create(page);
      const problem = taxOn(page)?.error;
      const calls = sent();

      await page.type("Tax", "7");

      expect(problem).toBe("Use 0 to 100, like 8.25");
      expect(calls).toEqual([]);
      expect(taxOn(page)?.error).toBeUndefined();
    },
  );

  it("Given the saved rate can't be read, then Tax is empty and no rate is sent, so the close asks again", async () => {
    rate = bad("database_busy", 503);
    const page = await openForm();
    const shown = taxOn(page)?.value;

    await create(page);

    expect(shown).toBe("");
    expect(sent()).toEqual([undefined]);
  });

  it("Given a tax was typed, then the closed part says there is something in it", () => {
    expect(moreLabel({ ...emptyDraft(JOB), tax: "5" })).toBe(
      moreLabel({ ...emptyDraft(JOB), customerEmail: "a@b.co" }),
    );
  });

  it("Given a tech adds their own job, then there is no Tax field and none is sent", async () => {
    const form = {
      errors: {},
      jobType: lockout,
      more: { isOpen: true, setOpen: () => undefined },
      setCustomField: () => undefined,
      update: () => undefined,
    };
    const page = await open(() => MorePart({ form, draft: filled(), isOwn: true }));

    const body = toOwnBody(filled({ tax: "5" }), {
      businessId: A,
      jobType: lockout,
      allowOpenJob: false,
    });

    expect(page.field("Price")).toBeDefined();
    expect(taxOn(page)).toBeUndefined();
    expect(body).not.toHaveProperty("taxBasisPoints");
  });
});
