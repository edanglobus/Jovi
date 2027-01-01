// Spec: agent-os/specs/2026-12-26-0300-edit-whole-job (B628): the parts of Edit job a person types in.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRoutes, good, leave, open, seen, start } from "../../../test/screen.fake";
import { JobExtras } from "./components/JobExtras";
import { OwnerJobEditScreen } from "./screens/OwnerJobEditScreen";

const look = vi.hoisted(() => ({ isNew: false }));
const pick = vi.hoisted(() => ({
  onPick: (_: { street: string; placeId: string | null }): void => undefined,
}));
vi.mock("../appearance", () => ({ useIsNewLook: () => look.isNew }));
vi.mock("../brand", () => ({ ThingCard: "ThingCard" }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../calendar", () => ({ calendarKey: (businessId: string) => ["calendar", businessId] }));
vi.mock("./components/JobTypeSheet", () => ({ JobTypeSheet: () => null }));
vi.mock("../new-job", () => ({
  CustomFieldInput: () => null,
  LengthChips: "LengthChips",
  useJobTypes: () => ({ data: [] }),
  AddressSuggestions: () => null,
  useAddressSuggestions: (input: typeof pick) => {
    pick.onPick = input.onPick;
    return { rows: [], type: () => undefined, pick: () => undefined };
  },
}));

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const extras = {
  address: "412 Elm St" as string | null,
  placeId: null,
  notes: "Gate code 4" as string | null,
  price: "130",
  tax: "",
  urgent: false,
  leadSource: null,
};
const onEdit = vi.fn();
const show = (parts: Partial<typeof extras> = {}, fieldErrors = {}) =>
  open(
    () =>
      JobExtras({
        businessId: BUSINESS,
        view: { extras: { ...extras, ...parts }, fieldErrors },
        onEdit,
      }),
    {},
  );

beforeEach(async () => {
  await start("2026-12-20T15:41:00.000Z");
  onEdit.mockClear();
  look.isNew = false;
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("address, price, notes and Urgent on the phone's Edit job", () => {
  it("Given a job, then they show what is saved, and typing or picking says what changed", async () => {
    const page = await show();
    const shown = ["Address", "Price", "Description (optional)"].map(
      (one) => page.field(one)?.value,
    );
    await page.type("Address", "9 oak");
    pick.onPick({ street: "9 Oak Ave", placeId: "p9" });
    await page.type("Price", "150");

    expect(shown).toEqual(["412 Elm St", "130", "Gate code 4"]);
    expect(onEdit.mock.calls.map(([change]) => change)).toEqual([
      { address: "9 oak", placeId: null },
      { address: "9 Oak Ave", placeId: "p9" },
      { price: "150" },
    ]);
  });

  it("Given a problem, then it is under its field; given no customer, then no address or notes", async () => {
    const wrong = await show({}, { quotedPriceCents: "Enter an amount" });
    const said = wrong.field("Price")?.error;
    const hidden = await show({ address: null, notes: null });

    expect(said).toBe("Enter an amount");
    expect(hidden.field("Address")).toBeUndefined();
    expect(hidden.field("Description (optional)")).toBeUndefined();
    expect(hidden.field("Price")?.value).toBe("130");
  });
});

describe("Edit job on the phone, the whole page", () => {
  const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
  const job = {
    id: JOB,
    number: 1047,
    businessId: BUSINESS,
    status: "new",
    urgent: false,
    scheduledAt: "2026-12-20T22:30:00.000Z",
    createdAt: "2026-12-20T14:00:00.000Z",
    jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
    durationMinutes: 90,
    jobType: { name: "AC service call", priceMinCents: null, priceMaxCents: null },
    techId: null,
    techName: null,
    quotedPriceCents: 13_000,
    leadSource: null,
    customer: { id: "c", name: "Maria", phone: null, address: "412 Elm St", notes: "Gate code 4" },
    customFieldList: [],
  };
  const openPage = async (editJob: () => unknown) => {
    const api = fakeRoutes({
      getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
      getJobDetail: () => good({ job }),
      previewJobPercent: () => good({ preview: {} }),
      editJob,
    });
    return {
      api,
      page: await open(() => OwnerJobEditScreen({ businessId: BUSINESS, jobId: JOB })),
    };
  };

  it("Given a saved job, then the page shows its address, price, notes and Urgent; given all change, then those are sent and the page closes", async () => {
    const { api, page } = await openPage(() => good({ job: {}, techNotified: false }));
    const shown = ["Address", "Price", "Description (optional)"].map(
      (one) => page.field(one)?.value,
    );
    await page.type("Address", "9 oak");
    pick.onPick({ street: "9 Oak Ave", placeId: "p9" });
    await page.type("Price", "150.50");
    await page.type("Description (optional)", "");
    const [urgent] = page.parts("Checkbox");
    (urgent?.onCheckedChange as ((on: boolean) => void) | undefined)?.(true);
    await page.pick("Referral");
    await page.press("Save changes");

    expect(shown).toEqual(["412 Elm St", "130", "Gate code 4"]);
    expect(api.asked("editJob").map((one) => one.body)).toEqual([
      {
        businessId: BUSINESS,
        address: "9 Oak Ave",
        placeId: "p9",
        quotedPriceCents: 15_050,
        notes: null,
        urgent: true,
        leadSource: "referral",
      },
    ]);
    expect(seen.router.back).toHaveBeenCalled();
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939)
  it("Given the new look, then where it is comes first, the day, the start and the length are rows of When?, and Takes opens the choices", async () => {
    look.isNew = true;
    const { api, page } = await openPage(() => good({ job: {}, techNotified: false }));
    const words = page.words();
    expect(words.indexOf("412 Elm St")).toBeLessThan(words.indexOf("What is it?"));
    expect(page.field("Day")).toBeDefined();
    expect(page.canPress("Starts")).toBe(true);
    expect(page.has("LengthChips")).toBe(false);
    await page.press("Takes");
    expect(page.has("LengthChips")).toBe(true);

    await page.type("Before you go in", "Dog");
    await page.press("Save changes");
    expect(api.asked("editJob")[0]?.body).toMatchObject({ notes: "Dog" });
  });

  it("Given the API refuses the address, the price and the notes, then its words show under each", async () => {
    const { page } = await openPage(() => ({
      ok: false,
      status: 400,
      error: {
        code: "validation_failed",
        message: "",
        details: ["address", "quotedPriceCents", "notes"].map((path) => ({
          path,
          message: `Wrong ${path}`,
        })),
      },
    }));
    await page.type("Price", "150");
    await page.press("Save changes");

    expect(
      ["Address", "Price", "Description (optional)"].map((one) => page.field(one)?.error),
    ).toEqual(["Wrong address", "Wrong quotedPriceCents", "Wrong notes"]);
  });

  // Spec: agent-os/specs/2026-12-26-0900-tax-on-top, "Phone" (B720)
  it("Given Tax is typed on Edit job, then only the rate is sent; a wrong one says what to type and sends nothing", async () => {
    const { api, page } = await openPage(() => good({ job: {}, techNotified: false }));
    const shown = page.field("Tax")?.value;
    await page.type("Tax", "101");
    await page.press("Save changes");
    const problem = page.field("Tax")?.error;
    const early = api.asked("editJob").length;
    await page.type("Tax", "8.25");
    await page.press("Save changes");

    expect(shown).toBe("");
    expect([problem, early]).toEqual(["Use 0 to 100, like 8.25", 0]);
    expect(api.asked("editJob").map((one) => one.body)).toEqual([
      { businessId: BUSINESS, taxBasisPoints: 825 },
    ]);
  });
});
