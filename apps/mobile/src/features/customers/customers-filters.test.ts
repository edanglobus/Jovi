// Spec: agent-os/specs/2027-01-02-0010-customer-filters (B1002): the pills, the sheet of filters and the chips.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, type Page, seen, settle, start } from "../../../test/screen.fake";
import ListRoute from "../../app/customers/index";
import { A, B, bad, DANI, fakeApi, good, item, LOCKOUT, NOW, never, OWNER } from "./fake-customers";

vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
// Its doors bring screens, which don't load in node.
vi.mock("./components/NewCustomer", () => ({ NewCustomer: () => null }));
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
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../search", async () => (await import("../../../test/screen.fake")).search());
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../brand", async () => (await import("../../../test/screen.fake")).brand());
vi.mock("../calendar", () => ({ CalendarButton: () => null, calendarRoute: "/calendar" }));
vi.mock("../business-settings", () => ({ BusinessRows: () => null }));
vi.mock("../me", () => ({ MeLinks: () => null }));
vi.mock("../team", () => ({ JoinTeamCard: () => null }));

let api: ReturnType<typeof fakeApi>;
const asked = () => {
  const body = api.calls.filter(({ id }) => id === "searchCustomers").at(-1)?.input.body;
  return { filters: body?.filters, order: body?.order };
};

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

/** The X of one line's choices: back to all the lines. */
const back = async (page: Page) => {
  const sheet = page.parts("BottomSheet")[0] as { onClose: () => void };
  sheet.onClose();
  await settle();
};
const openFilters = async () => {
  const page = await open(ListRoute);
  await page.pick("Filters");
  return page;
};

describe("the list", () => {
  it("Given Customers, then All, Coming up, Not paid and Filters are under the search, and nothing more", async () => {
    const page = await open(ListRoute);

    expect(page.chips()).toEqual(["All", "Coming up", "Not paid", "Filters"]);
    expect(page.text()).toContain("Latest");
    expect(asked()).toEqual({ filters: undefined, order: "last_job" });
  });

  it("Given Not paid, then the list is who owes, with what they owe in red", async () => {
    api.world.customers = [item({ owesCents: 18_000 })];
    const page = await open(ListRoute);

    await page.pick("Not paid");

    expect(asked().filters).toEqual({ standing: ["not_paid"] });
    expect(page.text()).toContain("Owes you");
    expect(page.parts("JobRow")[0]?.end).toEqual({ top: "$180", topColor: "late" });
  });

  it("Given picks, then each is a chip that takes itself off, and the title says the sort", async () => {
    const page = await openFilters();
    await page.press("Sort by");
    await page.press("Paid you most");
    await back(page);
    await page.press("City");
    await page.press("Dallas");
    await back(page);
    await page.press("Who did it");
    await page.press("Dani");
    await page.press("Show 1 customer");

    expect(asked()).toEqual({ filters: { cities: ["Dallas"], techIds: [DANI] }, order: "paid" });
    expect(page.chips().slice(4)).toEqual(["Dallas", "Dani", "Clear all"]);
    expect(page.parts("CardPart")[0]?.title).toBe("Paid you most");

    await page.pick("Dallas");
    expect(asked().filters).toEqual({ techIds: [DANI] });
  });

  it("Given a mix nobody fits, then the page says so and offers to clear it", async () => {
    const page = await open(ListRoute);
    api.world.customers = [];
    await page.pick("Coming up");

    expect(page.text()).toContain("No customer fits these filters");
    expect(page.chips()).toContain("Filters");

    // While the whole list loads, the empty answer before it is not "no customers yet".
    api.routes.searchCustomers = never;
    await page.press("Clear all");
    expect(asked().filters).toBeUndefined();
    expect(page.chips()).toContain("Filters");
  });
});

describe("the sheet", () => {
  it("Given Filters, then each line says what is picked and opens its own choices", async () => {
    const page = await openFilters();
    const lines = () => page.parts("ListRow").map(({ title, value }) => [title, value]);

    expect(lines()).toEqual([
      ["Sort by", "Latest job"],
      ["Last job", "Any time"],
      ["Where it stands", "Any"],
      ["How many jobs", "Any"],
      ["Paid you", "Any"],
      ["Owes you", "Any"],
      ["What they needed", "Any"],
      ["City", "Any"],
      ["Who did it", "Anyone"],
    ]);

    await page.press("What they needed");
    await page.press("Lockout");
    expect(page.row("Lockout")?.checked).toBe(true);
    await back(page);
    expect(page.row("What they needed")).toMatchObject({ value: "Lockout", isSet: true });
    expect(asked().filters).toEqual({ jobTypeIds: [LOCKOUT] });
  });

  it("Given no city is known and no tech may be seen, then there is no line for them", async () => {
    api.routes.listCustomerFilterChoices = () => good({ jobTypes: [], cities: [], techs: [] });
    const page = await openFilters();

    expect(page.row("City")).toBeUndefined();
    expect(page.row("Who did it")).toBeUndefined();
    await page.press("What they needed");
    expect(page.text()).toContain("Nothing to pick yet");
  });

  it("Given the choices can't load, then the line says so and asks again", async () => {
    const answer = api.routes.listCustomerFilterChoices as () => unknown;
    api.routes.listCustomerFilterChoices = () => bad("internal_error", 500);
    const page = await openFilters();
    await page.press("City");
    expect(page.text()).toContain("Job types, cities and techs couldn't load");

    api.routes.listCustomerFilterChoices = answer;
    await page.press("Try again");
    await page.press("Dallas");
    expect(asked().filters).toEqual({ cities: ["Dallas"] });
  });

  it("Given a number typed from and to, or a ready choice, then the button says how many fit", async () => {
    const page = await openFilters();
    await page.press("Paid you");
    await page.type("Paid you, From", "300");
    await page.type("Paid you, To", "3000");
    await settle(500);

    expect(asked().filters).toEqual({ paidCents: { from: 30_000, to: 300_000 } });
    expect(page.canPress("Show 1 customer")).toBe(true);

    await page.type("Paid you, To", "20");
    await settle(500);
    expect(page.text()).toContain("From is more than To");
    expect(asked().filters).toEqual({ paidCents: { from: 30_000, to: 300_000 } });

    await page.pick("$500 or more");
    expect(asked().filters).toEqual({ paidCents: { from: 50_000 } });
    expect(page.field("Paid you, From")?.value).toBe("$500");

    await page.press("Clear");
    expect(asked().filters).toBeUndefined();
  });

  it("Given Pick days, then the list asks only once a day is picked", async () => {
    const page = await openFilters();
    await page.press("Last job");
    await page.press("Over a year ago");
    expect(asked().filters).toEqual({ lastJob: "over_year" });
    await page.press("Any time");
    await page.press("Pick days");

    expect(asked().filters).toBeUndefined();
    await page.type("To", "2026-06-03");
    expect(asked().filters).toEqual({ lastJob: { to: "2026-06-03" } });
    await page.type("From", "2026-07-01");
    expect(asked().filters).toEqual({ lastJob: { from: "2026-07-01" } });
    expect(page.field("From")?.value).toBe("Jul 1");
  });

  it("Given Keep these filters and a name, then it is under Your filters, and a press brings the mix back", async () => {
    const page = await openFilters();
    expect(page.canPress("Keep these filters")).toBe(false);
    await page.press("Where it stands");
    await page.press("Not paid");
    await back(page);
    await page.press("Keep these filters");
    await page.type("Name", "Who owes");
    await page.press("Keep");

    expect(page.chips()).toContain("Who owes");
    await page.press("Clear all");
    expect(asked().filters).toBeUndefined();
    await page.pick("Who owes");
    expect(asked().filters).toEqual({ standing: ["not_paid"] });
  });

  it("Given 20 are kept already, then it says so and stays on the name", async () => {
    const page = await openFilters();
    await page.press("City");
    await page.press("Plano");
    await back(page);
    await page.press("Keep these filters");
    api.routes.saveCustomerFilters = () => bad("too_many_saved_filters", 422);
    await page.type("Name", "One more");
    await page.press("Keep");

    expect(page.field("Name")?.error).toContain("You keep 20 filters already");
  });

  it("Given a person who sees customers in two businesses, then they filter both, and keep nothing", async () => {
    seen.businesses = { [A]: OWNER, [B]: OWNER };
    const page = await openFilters();
    await page.press("City");
    await page.press("Plano");
    await back(page);

    expect(asked().filters).toEqual({ cities: ["Plano"] });
    expect(page.canPress("Keep these filters")).toBe(false);
    expect(api.calls.some(({ id }) => id === "listSavedCustomerFilters")).toBe(false);
  });
});
