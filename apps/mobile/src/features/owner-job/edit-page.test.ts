// Spec: agent-os/specs/2026-12-26-1630-phone-owner-job-v4 (B643), "Edit job". The real page and its hook run
// on the stand-in screen over a fake API. What is sent: edit-job.test.ts; its fields: edit-screen.test.ts.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  good,
  held,
  leave,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { A, JOB, JOB_STATES, job, NOW, ownerApi } from "./fake-owner-job";
import { OwnerJobEditScreen } from "./screens/OwnerJobEditScreen";

const look = vi.hoisted(() => ({ isNew: false }));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("../brand", () => ({ ThingCard: "ThingCard" }));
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
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../calendar", () => ({ calendarKey: (businessId: string) => ["calendar", businessId] }));
vi.mock("../new-job", async () => ({
  ...(await vi.importActual<object>("../new-job/hooks/use-job-types")),
  CustomFieldInput: () => null,
  LengthChips: "LengthChips",
  AddressSuggestions: () => null,
  useAddressSuggestions: () => ({ rows: [], type: () => undefined, pick: () => undefined }),
}));

const SAVE = "Save changes";
const TYPE_SHEET = "Picking a type sets its usual length. You can still change it.";
const FAILED = "Couldn't save the changes. Try again.";

async function openEdit(...given: Parameters<typeof ownerApi>) {
  const api = ownerApi(...given);
  const page = await open(() => jsx(OwnerJobEditScreen, { businessId: A, jobId: JOB }));
  return { api, page };
}
const refused = (path: string, message: string) => () => ({
  ok: false,
  status: 400,
  error: { code: "validation_failed", message: "", details: [{ path, message }] },
});
/** The page's `save` says it as `isSaving`, the button itself as `loading`. */
const isBusy = (page: Page) => {
  const { isSaving, loading } = page.button(SAVE) ?? {};
  return Boolean(isSaving ?? loading);
};
const typePrice = async (page: Page) => {
  await page.type("Price", "150");
  await page.press(SAVE);
};

beforeEach(() => start(NOW));
afterEach(async () => {
  look.isNew = false;
  await leave();
  vi.useRealTimers();
});

describe("Edit job", () => {
  it('Given a job, then the page shows Cancel, "Edit job", the number and tech, the job type row, every field and Save changes, all from v4 parts', async () => {
    const { page } = await openEdit();

    const fields = ["Date", "Start time", "Address", "Price", "Tax", "Description (optional)"];
    expect(page.parts("EditPage")).toEqual([
      expect.objectContaining({ title: "Edit job", why: "#1042 · Dani" }),
    ]);
    expect(page.row("Lockout")?.line).toBe("Job type · usually 1 h");
    expect(fields.filter((label) => !page.field(label))).toEqual([]);
    expect(["LengthChips", "Checkbox", "ChoiceChips"].filter((part) => !page.has(part))).toEqual(
      [],
    );
    expect([page.canPress("Cancel"), page.canPress(SAVE)]).toEqual([true, true]);
    expect(page.oldKit()).toEqual([]);
  });

  it("Given the job type row is pressed, then the job type sheet opens; given a problem with the type, then it shows in red under the row", async () => {
    const { page } = await openEdit({}, { editJob: refused("jobTypeId", "Pick another type") });
    const before = page.words().includes(TYPE_SHEET);

    await page.press("Lockout");
    const opened = page.words().includes(TYPE_SHEET);
    await page.press("Rekey");
    await page.press(SAVE);

    expect([before, opened]).toEqual([false, true]);
    expect(page.row("Rekey")).toBeDefined();
    expect(page.reads("Job type · usually 1 h 30 min", "Pick another type")).toBe(true);
    expect(page.red()).toEqual(["Pick another type"]);
  });

  it("Given a save on its way, then the button shows the spinner; given it failed, then its words show in red over the button and what was typed stays", async () => {
    const call = held();
    const { page } = await openEdit({}, { editJob: call.route });
    const before = isBusy(page);

    await typePrice(page);
    const onItsWay = isBusy(page);
    call.answer(bad("internal_error", 500));
    await settle();

    expect([before, onItsWay, isBusy(page)]).toEqual([false, true, false]);
    // `EditPage` draws its `problem` in red, right over the button.
    expect(page.has("EditPage")).toBe(true);
    expect(page.reads(FAILED, SAVE)).toBe(true);
    expect(page.field("Price")?.value).toBe("150");
    expect(seen.router.back).not.toHaveBeenCalled();
  });

  // B957, picture 09
  it("Given the new look, when Starts is pressed, then the day's hours show with who is free, and the picked one is saved", async () => {
    look.isNew = true;
    const { page, api } = await openEdit(
      {},
      {
        editJob: () => good({ job: {}, techNotified: false }),
      },
    );

    await page.press("Starts");
    const sheet = page.parts("BottomSheet")[0]?.title;
    const hours = page.words().filter((word) => /^\d+:00 [AP]M$/.test(word));
    await page.press("8:00 PM");
    await page.press("Start at 8:00 PM");
    const isOpen = page.has("BottomSheet");
    await page.press(SAVE);

    expect(sheet).toBe("When does it start?");
    expect(hours.length).toBeGreaterThan(3);
    expect(isOpen).toBe(false);
    expect(api.asked("editJob")[0]?.body).toMatchObject({
      scheduledAt: expect.stringMatching(/T\d\d:00:00.000Z$/),
    });
  });

  // Holds before B643 too: a guard.
  it("Given the tech is busy, then the same question shows with Change time and Save anyway, and each does as before", async () => {
    const busy = () => bad("tech_busy", 409);
    const { page, api } = await openEdit({}, { editJob: busy, getCalendar: busy });
    const bodies = () => api.asked("editJob").map(({ body }) => body);
    await typePrice(page);
    const asked = page.words();

    await page.press("Change time");
    const closed = [page.has("Dialog"), page.field("Price")?.value, bodies().length];
    await page.press(SAVE);
    api.routes.editJob = () => good({ job: {}, techNotified: false });
    await page.press("Save anyway");

    expect(asked).toEqual(
      expect.arrayContaining(["Dani has another job then.", "Change time", "Save anyway"]),
    );
    expect(closed).toEqual([false, "150", 1]);
    expect(bodies()).toHaveLength(3);
    expect(bodies()[2]).toEqual({ ...bodies()[1], allowOverlap: true });
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  // Holds before B643 too: a guard.
  it("Given Cancel, when pressed, then the page closes and nothing is sent", async () => {
    const { page, api } = await openEdit();
    await page.type("Price", "150");

    await page.press("Cancel");

    expect(seen.router.back).toHaveBeenCalledTimes(1);
    expect(api.asked("editJob")).toEqual([]);
  });

  it.each(JOB_STATES)(
    "Given the job is %s, then its words show as on Owner job, with Cancel and no Save changes",
    async (_what, answer, words, button, isRed) => {
      const { page, api } = await openEdit({}, { getJobDetail: answer });
      const shown = page.words();
      const isShownRed = page.red().length > 0;
      const canSave = page.canPress(SAVE);
      const kit = page.oldKit();
      const before = api.asked("getJobDetail").length;
      api.routes.getJobDetail = () => good({ job });

      if (button) await page.press(button);

      expect(shown).toEqual(expect.arrayContaining(["Edit job", "Cancel", ...words]));
      expect(isShownRed).toBe(isRed);
      expect(canSave).toBe(false);
      expect(kit).toEqual([]);
      expect(api.asked("getJobDetail")).toHaveLength(before + (button ? 1 : 0));
      expect(page.canPress(SAVE)).toBe(button !== null);
    },
  );
});
