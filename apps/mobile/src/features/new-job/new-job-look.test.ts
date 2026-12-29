// Spec: agent-os/specs/2026-12-28-1400-servlex-look, "New job on the phone" (B907): the real screen and hooks over
// the stand-in React and a fake API. What the rules under it do: new-job-screen.test.ts.
import type { CustomerListItem, CustomerLookup, JobType, TodayTech } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Screen } from "../../testing/fake-screen";
import { mount } from "../../testing/fake-screen";
import { A, fake, OWNS, resetPhone } from "./fake-add-job";
import { lockout, OWNER, sarah } from "./fake-new-job";

vi.mock("react", async () => (await import("../../testing/fake-screen")).react);
vi.mock(
  "@tanstack/react-query",
  async () => (await import("../../testing/fake-screen")).reactQuery,
);
vi.mock("@jovi/ui", async () => (await import("../../testing/fake-screen")).ui);
vi.mock("react-native", async () => (await import("../../testing/fake-screen")).reactNative);
vi.mock(
  "react-native-safe-area-context",
  async () => (await import("../../testing/fake-screen")).safeArea,
);
vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("../auth", async () => (await import("./fake-add-job")).auth);
vi.mock("../shell", async () => (await import("./fake-add-job")).shell);
vi.mock("../my-schedule", async () => (await import("./fake-add-job")).mySchedule);
vi.mock("expo-router", async () => (await import("./fake-add-job")).expoRouter);
vi.mock("expo-crypto", async () => (await import("./fake-add-job")).expoCrypto);
vi.mock("./components/TimePicker", async () => (await import("./fake-add-job")).timePicker);

const tick = () => vi.advanceTimersByTimeAsync(0);
/** Past the search's and the draft's short waits. */
const pause = async (screen: Screen) => {
  await vi.advanceTimersByTimeAsync(700);
  await screen.settle();
};
const ok = (value: unknown) => ({ ok: true as const, value });

const TYPE: JobType = { ...lockout, fields: [], durationMinutes: 30 };
const tom: CustomerLookup = {
  ...sarah,
  id: "0193b6a0-7c00-7000-8000-0000000000f2",
  phone: "+17185550142",
  name: "Tom Becker",
  lastAddress: "88 Bay Ridge Pkwy, Brooklyn",
};
const ann: CustomerLookup = {
  ...tom,
  id: "0193b6a0-7c00-7000-8000-0000000000f3",
  phone: "+17185550199",
  name: "Ann Park",
  lastAddress: "1 Elm St",
  properties: [
    { id: "0193b6a0-7c00-7000-8000-0000000000d1", label: "Shop", address: "7 Pine St", note: null },
  ] as unknown as CustomerLookup["properties"],
};
const CUSTOMERS = [sarah, tom, ann];
const asItem = ({ id, name, phone, lastAddress }: CustomerLookup) =>
  ({ id, name, phone, company: null, lastAddress, lastJob: null }) as unknown as CustomerListItem;
const mike = {
  id: "0193b6a0-7c00-7000-8000-000000000201",
  name: "Mike Tan",
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
} as unknown as TodayTech;
const SUGGESTION = { placeId: "p1", mainText: "9 Meisel Ave", secondaryText: "Springfield, NJ" };

let found: CustomerLookup[];
const answers = (route: string, input: unknown): unknown => {
  const { body = {} } = input as { body?: Record<string, unknown> };
  switch (route) {
    case "listJobTypes":
      return ok({ jobTypes: [TYPE] });
    case "getBoard":
      return ok({ timeZone: "America/New_York", techs: [mike], columns: [] });
    case "getBusinessTaxRate":
      return ok({ taxBasisPoints: null });
    case "searchCustomers":
      return ok({ items: found.map(asItem), total: found.length, nextCursor: null });
    case "lookupCustomer":
      return ok({ customer: CUSTOMERS.find(({ phone }) => phone === body.phone) ?? null });
    case "suggestAddresses":
      return ok({ suggestions: [SUGGESTION] });
    case "resolveAddress":
      return ok({ address: { text: "9 Meisel Ave, Springfield, NJ 07081", lat: 1, lng: 1 } });
    case "createJob":
      return ok({ job: { id: body.id }, customer: null });
    case "assignJob":
      return ok({ job: { id: "x" } });
    default:
      return undefined;
  }
};

async function open(): Promise<Screen> {
  const { NewJobScreen } = await import("./screens/NewJobScreen");
  const screen = mount(() => jsx(NewJobScreen, {}), tick);
  await screen.settle();
  return screen;
}
const FIND = "Who is it for?";
const REST = ["What is it?", "When?", "Price to say", "Who goes?", "Before you go in"];
const restOf = (screen: Screen) => {
  const words = screen.words();
  return words.filter((one) => REST.includes(one));
};
const rows = (screen: Screen) =>
  screen
    .nodes()
    .filter(({ type }) => type === "ListRow")
    .map(({ props }) => [props.title, props.line]);

beforeEach(() => {
  // 10:00 AM in New York.
  vi.useFakeTimers({ now: new Date("2026-12-24T15:00:00.000Z") });
  resetPhone();
  fake.signIn(OWNER, { [A]: OWNS });
  fake.answerWith(answers);
  found = CUSTOMERS;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("who is it for", () => {
  it("Given New job opens, then there is one search and the latest customers with their addresses, and nothing else to fill in", async () => {
    const screen = await open();

    expect(screen.value(FIND)).toBe("");
    expect(screen.words()).toContain("Lately");
    expect(rows(screen)).toContainEqual(["Tom Becker", "88 Bay Ridge Pkwy, Brooklyn"]);
    expect(rows(screen).map(([title]) => title)).not.toContain("Someone new");
    expect(restOf(screen)).toEqual([]);
    expect(screen.nodes().some(({ type }) => type === "Button")).toBe(false);
  });

  it("Given the digits of a phone, then who fits shows by number, the typed part is known, and Someone new is last", async () => {
    const screen = await open();
    found = [tom, ann];

    await screen.type(FIND, "71855501");
    await pause(screen);

    expect(screen.value(FIND)).toBe("718-555-01");
    expect(rows(screen)).toEqual([
      ["Tom Becker", "718-555-0142"],
      ["Ann Park", "718-555-0199"],
      ["Someone new", "718-555-01"],
    ]);
    const typed = screen.nodes().find(({ props }) => props.title === "Tom Becker")?.props.typed;
    expect(typed).toBe("718-555-01");
  });

  it("Given one letter, then nothing is asked and the latest ones that fit stay", async () => {
    const screen = await open();
    const before = fake.calls("searchCustomers").length;

    await screen.type(FIND, "B");
    await pause(screen);

    expect(fake.calls("searchCustomers")).toHaveLength(before);
    expect(rows(screen).map(([title]) => title)).toEqual(["Tom Becker", "Someone new"]);
  });

  it("Given a pressed customer, then a card says name, number and address, what they had before, and the rest shows in order", async () => {
    const screen = await open();

    await screen.press("Tom Becker");

    const words = screen.words();
    expect(words).toEqual(
      expect.arrayContaining(["Tom Becker", "718-555-0142", "88 Bay Ridge Pkwy, Brooklyn"]),
    );
    expect(words).toContain("3 past jobs, last $180");
    expect(restOf(screen)).toEqual(REST);
    expect(screen.value(FIND)).toBeUndefined();
  });

  it("Given Change on the customer, then the search is back and empty; given Change on the address, then it is a field and stays one", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    const changes = () => screen.nodes().filter(({ type }) => type === "TextLink");

    (changes()[1]?.props.onPress as (() => void) | undefined)?.();
    await screen.settle();
    const field = screen.value("Address");
    await screen.type("Address", "88 Bay Ridge Pkwy, Apt 2");
    const typed = screen.value("Address");
    (changes()[0]?.props.onPress as (() => void) | undefined)?.();
    await screen.settle();

    expect([field, typed]).toEqual(["88 Bay Ridge Pkwy, Brooklyn", "88 Bay Ridge Pkwy, Apt 2"]);
    expect(screen.value(FIND)).toBe("");
    expect(restOf(screen)).toEqual([]);
  });

  it("Given a customer with several addresses, then none is filled in, and a pressed one is", async () => {
    const screen = await open();

    await screen.press("Ann Park");
    const street = screen.value("Address");
    await screen.press("Shop");

    expect(street).toBe("");
    expect(screen.value("Address")).toBe("7 Pine St");
  });

  it("Given a whole number that nobody has, then phone, name and address are fields with it filled in", async () => {
    const screen = await open();

    await screen.type(FIND, "512-201-9999");
    await pause(screen);

    expect(["Phone", "Name", "Address"].map((one) => screen.value(one))).toEqual([
      "512-201-9999",
      "",
      "",
    ]);
  });

  it("Given a street typed letter by letter, then the space after its number stays, and Someone new has it whole", async () => {
    const screen = await open();
    found = [];

    for (const letter of "64 Elm St") await screen.type(FIND, `${screen.value(FIND)}${letter}`);
    await pause(screen);
    await screen.press("Someone new");

    expect(screen.value("Address")).toBe("64 Elm St");
    expect(screen.nodes().find(({ props }) => props.autoFocus === true)?.props.label).toBe("Phone");
  });

  it("Given suggestions are open for a customer's address, when another customer is picked, then nothing of the first is left", async () => {
    const screen = await open();
    await screen.press("Ann Park");
    await screen.type("Address", "9 m");
    await pause(screen);
    const during = restOf(screen);

    await screen.press("Change");
    await screen.press("Tom Becker");

    expect(during).toEqual([]);
    expect(rows(screen).map(([title]) => title)).not.toContain("9 Meisel Ave");
    expect(restOf(screen)).toEqual(REST);
  });

  it("Given a name and Someone new, then the name is in its field, and Search again goes back", async () => {
    const screen = await open();
    found = [];
    await screen.type(FIND, "Dan Moss");
    await pause(screen);

    await screen.press("Someone new");
    const name = screen.value("Name");
    await screen.press("Search again");

    expect(name).toBe("Dan Moss");
    expect(screen.value(FIND)).toBe("");
  });

  it("Given no right to see customers, then the three fields show at once and nothing is asked", async () => {
    fake.signIn(OWNER, { [A]: OWNS.filter((action) => action !== "customer.view") });

    const screen = await open();

    expect(screen.value("Phone")).toBe("");
    expect(screen.words()).not.toContain("Search again");
    expect(fake.calls("searchCustomers")).toEqual([]);
  });
});

describe("the address of someone new", () => {
  const typeAddress = async () => {
    const screen = await open();
    await screen.type(FIND, "512-201-9999");
    await pause(screen);
    await screen.type("Address", "9 m");
    await pause(screen);
    return screen;
  };

  it("Given suggestions, then only they show under the fields, and the button says the address comes first; a pressed one fills it in and the rest shows", async () => {
    const screen = await typeAddress();
    const during = { rest: restOf(screen), rows: rows(screen), words: screen.words() };

    await screen.press("9 Meisel Ave");

    expect(during.rest).toEqual([]);
    expect(during.rows).toEqual([
      ["9 Meisel Ave", "Springfield, NJ"],
      ["Use it as I wrote it", "9 m"],
    ]);
    expect(during.words).toContain("Add the address first");
    expect(screen.value("Address")).toContain("9 Meisel Ave");
    expect(restOf(screen)).toEqual(REST);
  });

  it("Given Use it as I wrote it, then what is typed stays and the rest shows", async () => {
    const screen = await typeAddress();

    await screen.press("Use it as I wrote it");

    expect(screen.value("Address")).toBe("9 m");
    expect(restOf(screen)).toEqual(REST);
  });
});

describe("the rest", () => {
  const chips = (screen: Screen, label: string) =>
    screen.nodes().find(({ type, props }) => type === "ChoiceChips" && props.label === label)
      ?.props;

  it("Given When, then Now, 4:00 PM today, 8:00 AM tomorrow and Other time are one press each", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    const choices = chips(screen, "When?")?.choices as { label: string }[] | undefined;
    const labels = choices?.map(({ label }) => label);

    await screen.press("Today, 4:00 PM");
    const picked = chips(screen, "When?")?.picked;
    await screen.press("Other time");

    expect(labels).toEqual(["Now", "Today, 4:00 PM", "Tomorrow, 8:00 AM", "Other time"]);
    expect(picked).toBe("today");
    expect(fake.pickers).toEqual([{ when: "scheduled", timeZone: "America/New_York" }]);
  });

  it("Given a job type, then it says how long it takes; given a price, then it is big, with Change", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("Lockout");

    await screen.type("Price", "150");

    const card = screen.nodes().find(({ props }) => props.title === "Price to say");
    expect(card?.props.count).toBe("Takes about 30 min");
    expect(screen.words()).toContain("$150");
    expect(screen.value("Price")).toBeUndefined();

    const change = screen
      .nodes()
      .find(({ props }) => props["aria-label"] === "Change the price")?.props;
    (change?.onPress as (() => void) | undefined)?.();
    await screen.settle();
    expect(screen.value("Price")).toBe("150");
  });

  it("Given a part is missing, then the one button says which; at the end it sends the job for the picked time", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    const buttons = () => screen.nodes().filter(({ type }) => type === "Button");
    const first = buttons().map(({ children }) => children[0]);

    await screen.press("Lockout");
    await screen.press("Tomorrow, 8:00 AM");
    await pause(screen);
    const last = String(buttons().at(-1)?.children[0]);
    await screen.press(last);

    expect(first).toEqual(["Pick the job first"]);
    expect(last).toBe("Assign to Mike");
    expect(fake.bodies("createJob")[0]).toMatchObject({
      phone: "+17185550142",
      scheduledAt: "2026-12-25T13:00:00.000Z",
    });
  });

  it("Given Cancel with something filled in, then it asks, and Finish later keeps the job", async () => {
    const screen = await open();
    await screen.press("Tom Becker");

    await screen.press("Cancel");
    const asked = screen.words();
    await screen.press("Finish later");

    expect(asked).toContain("Leave this job?");
    expect(fake.closes).toHaveLength(1);
    expect([...fake.storage.values.values()].join()).toContain("Tom Becker");
  });
});
