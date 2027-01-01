// Spec: agent-os/specs/2026-12-26-1630-phone-owner-job-v4 (B643), "Sheets": the job type sheet over Edit job,
// the Tech share sheet over Owner job, and the close page before its job is there. The real pages over a fake
// API. What a pick or a save sends: edit-job.test.ts and tech-share.test.ts.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, good, leave, open, type Page, seen, settle, start } from "../../../test/screen.fake";
import {
  A,
  inside,
  JOB,
  JOB_STATES,
  job,
  LOCKOUT_TYPE,
  lookOf,
  NOW,
  ownerApi,
  partWith,
  preview,
  REKEY_TYPE,
} from "./fake-owner-job";
import { OwnerJobCloseScreen } from "./screens/OwnerJobCloseScreen";
import { OwnerJobEditScreen } from "./screens/OwnerJobEditScreen";
import { OwnerJobScreen } from "./screens/OwnerJobScreen";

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
vi.mock("../shell", async () => ({
  ...(await (await import("../../../test/screen.fake")).shell()),
  // The real frame: what closes it is tested here.
  ...(await vi.importActual<object>("../shell/components/BottomSheet")),
}));
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../brand", () => ({ ThingCard: "ThingCard" }));
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../calendar", () => ({ calendarKey: (businessId: string) => ["calendar", businessId] }));
vi.mock("../new-job", async () => ({
  ...(await vi.importActual<object>("../new-job/hooks/use-job-types")),
  CustomFieldInput: () => null,
  LengthChips: "LengthChips",
  AddressSuggestions: () => null,
  useAddressSuggestions: () => ({ rows: [], type: () => undefined, pick: () => undefined }),
}));
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));

type Routes = Parameters<typeof ownerApi>[1];

async function openTypes(routes: Routes = {}) {
  const api = ownerApi({}, routes);
  const page = await open(() => jsx(OwnerJobEditScreen, { businessId: A, jobId: JOB }));
  await page.press("Lockout");
  return { api, page };
}
async function openShare(routes: Routes = {}) {
  const api = ownerApi({}, routes);
  const page = await open(() => jsx(OwnerJobScreen, { businessId: A, jobId: JOB }));
  await page.press("Tech share");
  return { api, page };
}
/** The types as the sheet lists them: radio rows only. */
const types = (page: Page) =>
  page
    .parts("ListRow")
    .filter(({ picked }) => picked !== undefined)
    .map(({ title, line, picked }) => [title, line, picked]);
const pickCustom = async (page: Page) => {
  const { onPick } = page.parts("ShareChoices")[0] ?? {};
  (onPick as (choice: string) => void)("custom");
  await settle();
  const { onStep } = page.parts("ShareChoices")[0] ?? {};
  (onStep as (by: number) => void)(1);
  await settle();
};
/** Outside the sheet: a button with a name and no words. */
const pressShade = async (page: Page) => {
  const modal = page.all().find(({ type }) => type === "Modal");
  const shade = (modal ? inside(modal) : []).find(
    ({ props, kids }) => typeof props.onPress === "function" && kids.length === 0,
  );
  if (!shade) throw new Error(`nothing beside the sheet: ${page.text()}`);
  (shade.props.onPress as () => void)();
  await settle();
};
const pressPhoneBack = async (page: Page) => {
  const { onRequestClose } = page.parts("Modal")[0] ?? {};
  (onRequestClose as () => void)();
  await settle();
};

beforeEach(() => start(NOW));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Sheets", () => {
  it("Given the job type sheet, then each type is a radio row with its usual length and only the picked one is checked; a press picks it as before", async () => {
    const { page } = await openTypes();
    const first = types(page);
    const isGroup = page
      .all()
      .some(({ props }) => (props.accessibilityRole ?? props.role) === "radiogroup");
    const kit = page.oldKit();

    await page.press("Rekey");
    const isOpen = page.has("Modal");
    await page.press("Rekey");

    // A ListRow with `picked` is a radio that says if it is checked (packages/ui).
    expect(first).toEqual([
      ["Lockout", "Usually 1 h", true],
      ["Rekey", "Usually 1 h 30 min", false],
    ]);
    expect(isGroup).toBe(true);
    expect(kit).toEqual([]);
    expect(isOpen).toBe(false);
    expect(types(page).map(([, , picked]) => picked)).toEqual([false, true]);
  });

  it.each(JOB_STATES)(
    "Given the types are %s, then their words show in the sheet, and the button asks again",
    async (_what, answer, words, button, isRed) => {
      const { page, api } = await openTypes({ listJobTypes: answer });
      const sheet = partWith(page, "Modal", words[0]);
      const shown = page.words();
      const isShownRed = page.red().length > 0;
      const kit = page.oldKit();
      const before = api.asked("listJobTypes").length;
      api.routes.listJobTypes = () => good({ jobTypes: [LOCKOUT_TYPE, REKEY_TYPE] });

      if (button) await page.press(button);

      expect(sheet).toBeDefined();
      expect(shown).toEqual(expect.arrayContaining([...words]));
      expect(isShownRed).toBe(isRed);
      expect(kit).toEqual([]);
      expect(api.asked("listJobTypes")).toHaveLength(before + (button ? 1 : 0));
      expect(types(page)).toHaveLength(button ? 2 : 0);
    },
  );

  it("Given the Tech share sheet, then its title, line, both choices, the API's three amounts and Save share show, all from v4 parts; given no price, then no amounts", async () => {
    const { page } = await openShare();
    const words = page.words();
    const [choices] = page.parts("ShareChoices");
    const lines = page.parts("MoneyLines").flatMap((props) => props.lines as object[]);
    const look = lookOf(page, "Save share");
    const kit = page.oldKit();
    await leave();
    await start(NOW);

    const noPrice = await openShare({
      previewJobPercent: () =>
        good({ preview: { ...preview, quotedPriceCents: null, split: null } }),
    });

    expect(words).toEqual(
      expect.arrayContaining([
        "Tech share for this job",
        "Changes this job only. Closed jobs keep the split they closed with.",
      ]),
    );
    expect(choices).toMatchObject({
      follow: { label: "Business default", detail: "35% for Dani", picked: true },
      custom: { label: "Custom for this job", picked: false },
    });
    expect(lines).toEqual([
      expect.objectContaining({
        label: "Job $180 less $20 parts",
        amount: "$160.00",
        look: "quiet",
      }),
      expect.objectContaining({ label: "Dani gets 35%", amount: "$56.00" }),
      expect.objectContaining({ label: "Business keeps", amount: "$104.00" }),
    ]);
    expect(look).toBe("primary");
    expect(kit).toEqual([]);
    expect(noPrice.page.has("ShareChoices")).toBe(true);
    expect(noPrice.page.has("MoneyLines")).toBe(false);
    expect(noPrice.page.words()).not.toContain("Business keeps");
  });

  it.each([
    ["fails", bad("internal_error", 500), "The share wasn't saved. Try again.", true],
    [
      "has no connection",
      bad("service_unavailable"),
      "You're offline. Your pick is kept: try again.",
      false,
    ],
  ])(
    "Given Save share fails or there is no connection, then its words show, only the failure in red, and the pick stays (it %s)",
    async (_what, answer, words, isRed) => {
      const { page } = await openShare({ setJobPercent: () => answer });
      await pickCustom(page);

      await page.press("Save share");

      const note = page.parts("FormNote").find(({ children }) => children === words);
      expect(page.words()).toContain(words);
      expect(note?.announce ?? note?.tone === "error").toBe(true);
      expect(page.red()).toEqual(isRed ? [words] : []);
      expect(page.parts("ShareChoices")[0]?.custom).toMatchObject({ picked: true, percent: 36 });
      expect(page.oldKit()).toEqual([]);
    },
  );

  // Holds before B643 too: a guard for the frame both sheets share.
  it.each([
    ["job type sheet, the shade", openTypes, pressShade],
    ["job type sheet, the phone's back", openTypes, pressPhoneBack],
    ["Tech share sheet, the shade", openShare, pressShade],
    ["Tech share sheet, the phone's back", openShare, pressPhoneBack],
  ])(
    "Given either sheet, when the shade or the phone's back is pressed, then it closes and nothing is sent (%s)",
    async (_what, openSheet, close) => {
      const { page, api } = await openSheet();
      const isOpen = page.has("Modal");

      await close(page);

      expect([isOpen, page.has("Modal")]).toEqual([true, false]);
      expect([...api.asked("editJob"), ...api.asked("setJobPercent")]).toEqual([]);
      expect(seen.router.back).not.toHaveBeenCalled();
    },
  );

  it.each(JOB_STATES)(
    "Given the close page's job is %s, then its words show with Cancel, from v4 parts, and the button asks again",
    async (_what, answer, words, button, isRed) => {
      const api = ownerApi({}, { getJobDetail: answer });
      const closePage = () => "The close page";
      const page = await open(() =>
        jsx(OwnerJobCloseScreen, { businessId: A, jobId: JOB, closePage }),
      );
      const shown = page.words();
      const isShownRed = page.red().length > 0;
      const kit = page.oldKit();
      const before = api.asked("getJobDetail").length;
      api.routes.getJobDetail = () => good({ job });

      if (button) await page.press(button);
      const after = [api.asked("getJobDetail").length, page.words()];

      expect(shown).toEqual(expect.arrayContaining(["Cancel", ...words]));
      expect(isShownRed).toBe(isRed);
      expect(kit).toEqual([]);
      expect(after[0]).toBe(before + (button ? 1 : 0));
      expect(after[1]).toEqual(button ? ["The close page"] : shown);
    },
  );
});
