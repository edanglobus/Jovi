// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes (B1033, B1035): the real screen and hooks over the
// stand-in React and a fake API. What the rules under it do: page.test.ts and team-lines.test.ts.
import {
  type CustomerListItem,
  type CustomerLookup,
  createClockStore,
  type JobType,
  type TodayTech,
} from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Screen } from "../../testing/fake-screen";
import { backListeners, forgetBacks, mount, pressBack } from "../../testing/fake-screen";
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
const field = (
  key: string,
  label: string,
  type: "text" | "number" | "boolean",
  required = true,
) => ({
  key,
  label,
  type,
  required,
});
const CAR_KEY: JobType = {
  ...TYPE,
  id: "0193b6a0-7c00-7000-8000-0000000000e2",
  key: "car_key",
  name: "Car key",
  priceMinCents: 20000,
  priceMaxCents: 20000,
  fields: [
    field("vehicle_make", "Car make", "text"),
    field("vehicle_model", "Car model", "text"),
    field("vehicle_year", "Car year", "number"),
  ],
};
const REKEY: JobType = {
  ...TYPE,
  id: "0193b6a0-7c00-7000-8000-0000000000e3",
  key: "rekey",
  name: "Rekey",
  fields: [
    field("lock_count", "How many locks", "number"),
    field("parts", "Bring locks", "boolean"),
  ],
};
const MORE_TYPES: JobType[] = ["Safe", "Garage", "Gate", "Trunk"].map((name, index) => ({
  ...TYPE,
  id: `0193b6a0-7c00-7000-8000-0000000001e${index}`,
  key: name,
  name,
}));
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
const dana = { ...mike, id: "0193b6a0-7c00-7000-8000-000000000202", name: "Dana Lee" };
const chris = {
  ...mike,
  id: "0193b6a0-7c00-7000-8000-000000000203",
  name: "Chris Ortiz",
  now: { jobId: "x" },
} as unknown as TodayTech;
const SUGGESTION = { placeId: "p1", mainText: "9 Meisel Ave", secondaryText: "Springfield, NJ" };

let found: CustomerLookup[];
let team: TodayTech[];
let waiting: Record<string, unknown>;
const answers = (route: string, input: unknown): unknown => {
  const { body = {}, query = {} } = input as {
    body?: Record<string, unknown>;
    query?: Record<string, unknown>;
  };
  switch (route) {
    case "listJobTypes":
      return ok({ jobTypes: [TYPE, CAR_KEY, REKEY, ...MORE_TYPES] });
    case "getBoard":
      return ok({ timeZone: "America/New_York", techs: team, columns: [] });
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
    case "getCalendar":
      return ok({
        timeZone: "America/New_York",
        days: [],
        from: query.from,
        // 9:30 AM to 11:45 AM.
        jobs: [
          {
            id: "j1",
            techId: chris.id,
            start: "2026-12-24T14:30:00.000Z",
            minutes: 135,
            status: "arrived",
          },
        ],
      });
    case "createJob":
      return ok({ job: { id: body.id }, customer: null });
    case "assignJob":
      return ok({ job: { id: "x" } });
    case "sendOffers": {
      const asked = (body.techIds as string[] | undefined) ?? [mike.id, dana.id];
      return ok({ job: { id: "x" }, offers: asked.map((techId) => ({ techId })) });
    }
    case "getJobDetail":
      return ok({ job: waiting });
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
const fieldsOf = (screen: Screen) => ["Phone", "Name", "Address"].map((one) => screen.value(one));
const all = (screen: Screen, type: string) =>
  screen
    .nodes()
    .filter((node) => node.type === type)
    .map(({ props }) => props);
const chips = (screen: Screen, label: string) =>
  all(screen, "ChoiceChips").find((props) => props.label === label);
const labels = (screen: Screen, label: string) =>
  ((chips(screen, label)?.choices ?? []) as { label: string }[]).map((one) => one.label);
/** Calls what a part of the page calls, as the phone would. */
const call = async (screen: Screen, run: unknown, ...values: unknown[]) => {
  (run as (...all: unknown[]) => void)(...values);
  await screen.settle();
};
const row = (screen: Screen, label: string) =>
  [...all(screen, "FieldRow"), ...all(screen, "ValueRow")].find((props) => props.label === label);
/** The big button at the bottom. */
const button = (screen: Screen) =>
  screen
    .nodes()
    .filter(({ type, props }) => type === "Button" && props.size !== "sm")
    .at(-1)?.children[0];
const pressButton = async (screen: Screen) => {
  const last = screen
    .nodes()
    .filter(({ type, props }) => type === "Button" && props.size !== "sm")
    .at(-1)?.props;
  if (!last?.disabled) await call(screen, last?.onPress);
};
const rows = (screen: Screen) => all(screen, "ListRow").map(({ title, line }) => [title, line]);
/** What of the page is there, in its order. */
const PAGE = ["Phone", "Name", "Address", "What is it?", "When?", "Price", "Source"];
const pageOf = (screen: Screen) => {
  const words = screen.words().filter((one) => PAGE.includes(one));
  return [...new Set(words)];
};
const blur = async (screen: Screen, label: string, event: "onFocus" | "onBlur" = "onBlur") => {
  await call(screen, row(screen, label)?.[event]);
};
/** A known customer and a job type with one price: all a usual job needs. */
const usual = async () => {
  const screen = await open();
  await screen.press("Tom Becker");
  await screen.press("Lockout");
  return screen;
};
const people = (screen: Screen) =>
  all(screen, "TeamRow").map(({ name, word, checked }) => [name, word, checked]);

beforeEach(() => {
  // 10:00 AM in New York.
  vi.useFakeTimers({ now: new Date("2026-12-24T15:00:00.000Z") });
  resetPhone();
  forgetBacks();
  fake.signIn(OWNER, { [A]: OWNS });
  fake.answerWith(answers);
  found = CUSTOMERS;
  team = [mike, dana, chris];
  waiting = {
    status: "offered",
    techId: null,
    techName: null,
    openOffers: [],
    declinedTechIds: [],
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("who is it for", () => {
  it("Given New job opens, then the whole job is on one page, Now is picked and the button says the phone is next", async () => {
    const screen = await open();

    expect(fieldsOf(screen)).toEqual(["", "", ""]);
    expect(labels(screen, "Lately")).toContain("Tom Becker");
    expect(pageOf(screen)).toEqual(PAGE);
    expect(rows(screen)).toEqual([]);
    expect(chips(screen, "When?")?.picked).toBe("now");
    expect(button(screen)).toBe("Next: phone");
  });

  it("Given the digits of a phone, then who fits lies over the page, New customer first, and nothing else goes", async () => {
    const screen = await open();
    found = [tom, ann];

    await screen.type("Phone", "71855501");
    await pause(screen);

    expect(screen.value("Phone")).toBe("718-555-01");
    expect(rows(screen)).toEqual([
      ["New customer", "718-555-01"],
      ["Tom Becker", "718-555-0142"],
      ["Ann Park", "718-555-0199"],
    ]);
    expect(pageOf(screen)).toEqual(PAGE);
  });

  it("Given one letter of a name, then nothing is asked and the latest ones that fit show", async () => {
    const screen = await open();
    const before = fake.calls("searchCustomers").length;

    await screen.type("Name", "B");
    await pause(screen);

    expect(fake.calls("searchCustomers")).toHaveLength(before);
    expect(rows(screen).map(([title]) => title)).toEqual(["New customer", "Tom Becker"]);
  });

  it("Given a name nobody has, then no list is in the way", async () => {
    const screen = await open();
    found = [];

    await screen.type("Name", "Dan Moss");
    await pause(screen);

    expect(rows(screen)).toEqual([]);
    expect(screen.value("Name")).toBe("Dan Moss");
  });

  it("Given a street a customer has, then they stand over the addresses, and Use it as I wrote it closes the list", async () => {
    const screen = await open();
    found = [tom];

    await screen.type("Address", "88 Bay");
    await pause(screen);
    await pause(screen);

    expect(rows(screen).map(([title]) => title)).toEqual([
      "Tom Becker",
      "9 Meisel Ave",
      "Use it as I wrote it",
    ]);
    await screen.press("Use it as I wrote it");
    expect(rows(screen)).toEqual([]);
    expect(screen.value("Address")).toBe("88 Bay");
  });

  it("Given a pressed customer, then the three rows are filled in, one line says what they had, and they came back", async () => {
    const screen = await open();

    await screen.press("Tom Becker");

    expect(fieldsOf(screen)).toEqual(["718-555-0142", "Tom Becker", "88 Bay Ridge Pkwy, Brooklyn"]);
    expect(screen.words()).toContain("3 past jobs, last $180");
    expect(labels(screen, "Lately")).toEqual([]);
    expect(row(screen, "Source")?.value).toBe("Came back");
    expect(button(screen)).toBe("Next: what is it?");
  });

  it("Given a known customer, when their number is emptied, then their name and address go and the next one can be picked", async () => {
    const screen = await open();
    await screen.press("Tom Becker");

    await screen.type("Phone", "");
    const empty = [fieldsOf(screen), labels(screen, "Lately")[0], row(screen, "Source")?.value];
    await screen.press("Ann Park");

    expect(empty).toEqual([["", "", ""], "Sarah Miller", ""]);
    expect(screen.value("Name")).toBe("Ann Park");
  });

  it("Given a note and an email about a known customer, when another number is typed over theirs, then neither goes with the new one", async () => {
    team = [];
    const screen = await usual();
    await screen.press("Add: Note and more");
    await screen.type("Note", "Gate code 4411");
    await screen.type("Email", "tom@example.com");
    await screen.press("Close");

    for (const typed of ["718-555-014", "718-555-01", "718-555-0199"]) {
      await screen.type("Phone", typed);
    }
    await screen.press("7 Pine St");
    await pressButton(screen);

    const [made] = fake.bodies("createJob");
    expect(made?.phone ?? made?.customerPhone).toContain("7185550199");
    expect(JSON.stringify(made)).not.toMatch(/4411|tom@example/);
  });

  it("Given a source picked by hand, then a customer who came back doesn't change it; picked off, it stays empty", async () => {
    const screen = await open();
    await screen.press("Add: Source");
    await screen.press("Google");
    await screen.press("Tom Becker");
    const kept = row(screen, "Source")?.value;

    await call(screen, row(screen, "Source")?.onPress);
    await screen.press("Google");

    expect(kept).toBe("Google");
    expect(row(screen, "Source")?.value).toBe("");
  });

  it("Given they have a job that is not over, then it says when before a second one is made", async () => {
    fake.answerWith((route, input) =>
      route === "searchJobs"
        ? ok({
            items: [{ start: "2026-12-25T18:45:00.000Z" }, { start: "2026-12-24T18:45:00.000Z" }],
          })
        : answers(route, input),
    );
    const screen = await open();

    await screen.press("Tom Becker");

    expect(screen.words()).toContain("Tom already has a job today at 1:45 PM.");
    expect(fake.bodies("searchJobs")[0]).toMatchObject({ customerId: tom.id });
  });

  it("Given a customer with several addresses, then none is filled in, and a pressed one is", async () => {
    const screen = await open();

    await screen.press("Ann Park");
    const street = [screen.value("Address"), row(screen, "Address")?.usual];
    await screen.press("Shop");

    expect(street).toEqual(["", "Which one?"]);
    expect(screen.value("Address")).toBe("7 Pine St");
  });

  it("Given 8 digits, when the next row is pressed, then they stay and 2 digits are missing; typing again takes the words away", async () => {
    const screen = await open();
    await blur(screen, "Phone", "onFocus");
    await screen.type("Phone", "512-201-99");
    const typing = row(screen, "Phone")?.error;
    const next = button(screen);

    await blur(screen, "Phone");
    const left = row(screen, "Phone")?.error;
    await blur(screen, "Phone", "onFocus");

    expect([typing, left]).toEqual([undefined, "2 digits missing"]);
    expect(next).toBe("Fix the phone");
    expect(screen.value("Phone")).toBe("512-201-99");
    expect(row(screen, "Phone")?.error).toBeUndefined();
  });

  it("Given a whole number that nobody has, then it is a new customer, and a corrected one finds who fits again", async () => {
    const screen = await open();
    await screen.type("Phone", "512-201-9999");
    await pause(screen);
    const fresh = screen.words();

    await screen.type("Phone", "718-555-01");
    await pause(screen);

    expect(fresh).toContain("new customer");
    expect(rows(screen).map(([title]) => title)).toContain("Tom Becker");
  });

  it("Given suggestions are open for a customer's address, when another one is picked, then nothing of the first is left", async () => {
    const screen = await open();
    await screen.press("Ann Park");
    await screen.type("Address", "9 m");
    await pause(screen);
    const during = rows(screen).map(([title]) => title);

    await screen.type("Phone", "");
    await screen.type("Address", "");
    await screen.press("Tom Becker");

    expect(during).toContain("9 Meisel Ave");
    expect(rows(screen)).toEqual([]);
    expect(screen.value("Address")).toBe("88 Bay Ridge Pkwy, Brooklyn");
  });

  it("Given New customer is pressed, then the list goes and doesn't come back while more is typed", async () => {
    const screen = await open();
    await screen.type("Name", "Tom");
    await pause(screen);

    await screen.press("New customer");
    await screen.type("Name", "Tom Reed");
    await pause(screen);

    expect(fieldsOf(screen)).toEqual(["", "Tom Reed", ""]);
    expect(rows(screen)).toEqual([]);
  });

  it("Given no right to see customers, then the rows show and nothing is asked", async () => {
    fake.signIn(OWNER, { [A]: OWNS.filter((action) => action !== "customer.view") });

    const screen = await open();

    expect(screen.value("Phone")).toBe("");
    expect(fake.calls("searchCustomers")).toEqual([]);
  });

  it("Given suggestions for somebody new, then the button says the address is next; a pressed one fills it in", async () => {
    const screen = await open();
    await screen.type("Phone", "512-201-9999");
    await pause(screen);
    await screen.type("Address", "9 m");
    await pause(screen);
    const during = { rows: rows(screen), button: button(screen) };

    await screen.press("9 Meisel Ave");

    expect(during.rows).toEqual([
      ["9 Meisel Ave", "Springfield, NJ"],
      ["Use it as I wrote it", "9 m"],
    ]);
    expect(during.button).toBe("Next: address");
    expect(rows(screen)).toEqual([]);
    expect(screen.value("Address")).toContain("9 Meisel Ave");
  });
});

describe("what is it", () => {
  it("Given seven job types, then five and More show; one picked from More stands first", async () => {
    const screen = await open();
    const before = labels(screen, "What is it?");

    await screen.press("More");
    await screen.press("Trunk");

    expect(before).toEqual(["Lockout", "Car key", "Rekey", "Safe", "Garage"]);
    expect(labels(screen, "What is it?")).toEqual(["Trunk", "Lockout", "Car key", "Rekey", "Safe"]);
  });

  it("Given a car key, then only the car is asked, in one row, and the price of the list is in", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("Car key");
    const next = button(screen);

    await screen.press("Add: Car");
    await screen.type("Make", "Honda");
    await screen.type("Model", "Civic");
    await screen.type("Year", "2019");

    expect(next).toBe("Next: about the job");
    expect(row(screen, "Car")?.value).toBe("Honda Civic 2019");
    expect(all(screen, "CountField")).toEqual([]);
    expect(row(screen, "Price")?.value).toBe("$200");
    expect(button(screen)).toBe("Choose who goes");
  });

  it("Given a car typed, when the type changes to Rekey and back, then the car is still there, and Rekey sends only its own", async () => {
    team = [];
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("Car key");
    await screen.press("Add: Car");
    await screen.type("Make", "Honda");

    await screen.press("Rekey");
    const asked = [all(screen, "CountField").map(({ label }) => label), row(screen, "Car")];
    await screen.press("One more: How many locks");
    await screen.press("One more: How many locks");
    await screen.press("Car key");
    const back = row(screen, "Car")?.value;
    await screen.press("Rekey");
    await pressButton(screen);

    expect(asked).toEqual([["How many locks"], undefined]);
    expect(back).toBe("Honda");
    // A switch nobody touched is No.
    expect(fake.bodies("createJob")[0]?.customFields).toEqual({ lock_count: 2, parts: false });
  });

  it("Given a typed price, when the job type changes, then it stays; without one it follows the type", async () => {
    const screen = await open();
    await screen.press("Car key");
    await screen.press("Lockout");
    const range = [row(screen, "Price")?.value, row(screen, "Price")?.usual];

    await screen.type("Price", "150");
    await blur(screen, "Price");
    await screen.press("Car key");

    expect(range).toEqual(["", "Usually $120 to $220"]);
    expect(row(screen, "Price")?.value).toBe("$150");
  });

  it("Given a price that is no amount, when the row is left, then it says so and keeps it", async () => {
    const screen = await open();
    await screen.type("Price", "abc");
    await blur(screen, "Price");

    expect(row(screen, "Price")?.error).toBeTruthy();
    expect(row(screen, "Price")?.value).toBe("abc");
  });
});

describe("when", () => {
  const turn = async (screen: Screen, id: string, to: string) => {
    const columns = all(screen, "TurnWheel")[0]?.columns as { id: string; onPick: unknown }[];
    await call(screen, columns.find((one) => one.id === id)?.onPick, to);
  };
  const pickDay = (screen: Screen, day: string) =>
    call(screen, all(screen, "MonthPick")[0]?.onPick, day);

  it("Given Other time, when it is opened and closed with no change, then it is still Now", async () => {
    const screen = await open();
    await screen.press("Other time");
    const isOpen = all(screen, "MonthPick").length;

    await screen.press("Close");

    expect(isOpen).toBe(1);
    expect(all(screen, "MonthPick")).toEqual([]);
    expect(labels(screen, "When?")).toEqual(["Now", "Other time"]);
    expect(chips(screen, "When?")?.picked).toBe("now");
  });

  it("Given a day, an hour and minutes, then the pill says them as they are turned, and the button closes", async () => {
    const screen = await open();
    await screen.press("Other time");
    await pickDay(screen, "2026-12-29");
    await turn(screen, "hour", "9");
    await turn(screen, "minute", "45");
    await turn(screen, "half", "AM");

    expect(labels(screen, "When?")).toEqual(["Now", "Tue 29, 9:45 AM"]);
    await screen.press("Close");
    expect(chips(screen, "When?")?.picked).toBe("other");
  });

  it("Given a 24-hour clock, then the hours go from 00 to 23 with no AM or PM, and the pill says it the same way", async () => {
    const clock = (saved: string) =>
      createClockStore({ getItem: () => saved, setItem: () => undefined });
    clock("24");
    const screen = await open();
    await screen.press("Other time");
    const columns = (all(screen, "TurnWheel")[0]?.columns ?? []) as {
      id: string;
      values: string[];
      onPick: (value: string) => void;
    }[];
    await call(screen, columns[0]?.onPick, "14");

    expect(columns.map(({ id }) => id)).toEqual(["hour", "minute"]);
    expect([columns[0]?.values[0], columns[0]?.values.at(-1)]).toEqual(["00", "23"]);
    expect(labels(screen, "When?")[1]).toContain("14:00");
    clock("12");
  });

  it("Given it opens, then it stands on the next whole hour, and the button picks that", async () => {
    const screen = await open();
    await screen.press("Other time");

    await screen.press("Today, 11:00 AM");

    expect(labels(screen, "When?")).toEqual(["Now", "Today, 11:00 AM"]);
    expect(all(screen, "MonthPick")).toEqual([]);
  });

  it("Given a time of today that has passed, then the next 5 minutes are picked", async () => {
    const screen = await open();
    await screen.press("Other time");

    await turn(screen, "hour", "8");

    expect(labels(screen, "When?")).toEqual(["Now", "Today, 10:05 AM"]);
  });
});

describe("the rest", () => {
  it("Given what most jobs don't need is filled in, then the row Note and more says it", async () => {
    const screen = await usual();
    await screen.press("Add: Note and more");
    await screen.type("Note", "Dog in the yard");
    await screen.type("Apartment or gate", "4B");
    await screen.press("How long");
    await screen.press("2 h");
    await call(screen, all(screen, "SwitchRow")[0]?.onValueChange, true);

    expect(row(screen, "Note and more")?.value).toBe("Dog in the yard, Urgent, 4B, 2 hours");
    await screen.type("Email", "tom@example.com");
    expect(row(screen, "Note and more")?.value).toContain("tom@example.com");
  });

  it("Given a wrong email behind the row and techs to choose, when Choose who goes is pressed, then the page stays and the row says it", async () => {
    const screen = await usual();
    await screen.press("Add: Note and more");
    await screen.type("Email", "tom@");
    await screen.press("Close");

    await screen.press("Choose who goes");

    expect(row(screen, "Note and more")?.error).toBe("Check this");
    await screen.press("Note and more");
    await screen.type("Email", "tom@example.com");
    await screen.press("Close");
    await screen.press("Choose who goes");
    expect(screen.words()).toContain("Who goes?");
  });

  it("Given a wrong email behind the row, when the job is sent, then the row says to check it", async () => {
    team = [];
    const screen = await usual();
    await screen.press("Add: Note and more");
    await screen.type("Email", "tom@");
    await screen.press("Close");

    await pressButton(screen);

    expect(row(screen, "Note and more")?.error).toBe("Check this");
    expect(fake.calls("createJob")).toEqual([]);
  });

  it("Given Cancel with something filled in, then it asks, and Save for later keeps the job", async () => {
    const screen = await open();
    await screen.press("Tom Becker");

    await screen.press("Cancel");
    const asked = screen.words();
    await screen.press("Save for later");

    expect(asked).toEqual(expect.arrayContaining(["Stop here?", "Throw it away"]));
    expect(fake.closes).toHaveLength(1);
    expect([...fake.storage.values.values()].join()).toContain("Tom Becker");
  });

  it("Given a job left half typed without Cancel, when New job opens again, then it is empty and the job waits in Not finished", async () => {
    const first = await open();
    await first.press("Tom Becker");
    await pause(first);

    const second = await open();

    expect(fieldsOf(second)).toEqual(["", "", ""]);
    expect([...fake.storage.values.values()].join()).toContain("Tom Becker");
  });

  it("Given that job can't be put aside, then it opens again and nothing writes over it", async () => {
    const first = await open();
    await first.press("Tom Becker");
    await pause(first);
    const { setItem } = fake.storage;
    fake.storage.setItem = async (key, value) => {
      if (!key.includes("draft") || !key.endsWith(A)) throw new Error("full");
      await setItem(key, value);
    };

    const second = await open();

    expect(second.value("Name")).toBe("Tom Becker");
  });
});

describe("who goes", () => {
  const toWho = async () => {
    const screen = await usual();
    await screen.press("Choose who goes");
    return screen;
  };

  it("Given a known customer and a job type, then two presses are all, and the next page says the job and each one's time, I'll take it last", async () => {
    const screen = await toWho();

    expect(screen.words()).toEqual(expect.arrayContaining(["Who goes?", "Lockout, now"]));
    expect(people(screen)).toEqual([
      ["Mike", "Free", false],
      ["Dana", "Free", false],
      ["Chris", "Busy until 11:45", false],
      ["I'll take it", "Free", undefined],
    ]);
    const day = all(screen, "TeamRow")[2]?.day as { parts: unknown[] };
    expect(day.parts).toHaveLength(1);
    expect(button(screen)).toBe("Ask everyone free");
  });

  it("Given nobody is picked, when the button is pressed, then the job is made once, everyone free is asked and the page waits", async () => {
    const screen = await toWho();

    await pressButton(screen);

    expect(fake.calls("createJob")).toHaveLength(1);
    expect(fake.bodies("sendOffers")).toHaveLength(1);
    expect(fake.calls("assignJob")).toEqual([]);
    expect(screen.words()).toEqual(
      expect.arrayContaining(["Tom Becker", "Waiting for the first yes"]),
    );
    expect(people(screen).map(([name]) => name)).toEqual(["Mike", "Dana"]);
    expect(fake.closes).toEqual([]);
  });

  it("Given techs are picked, then the button names them: one, two, or how many", async () => {
    const screen = await toWho();
    const said: unknown[] = [];
    for (const name of ["Chris", "Dana", "Mike"]) {
      await screen.press(name);
      said.push(button(screen));
    }

    expect(said).toEqual(["Send to Chris", "Ask Chris and Dana", "Ask all 3"]);
  });

  it("Given one tech is picked, then they get the job itself and New job closes", async () => {
    const screen = await toWho();
    await screen.press("Dana");

    await pressButton(screen);

    expect(fake.bodies("assignJob")[0]).toMatchObject({ techId: dana.id });
    expect(fake.calls("sendOffers")).toEqual([]);
    expect(fake.closes).toHaveLength(1);
  });

  it("Given Take is pressed, then the owner has the job and nobody was asked", async () => {
    const screen = await toWho();

    await screen.press("Take");

    expect(fake.bodies("assignJob")[0]).toMatchObject({ techId: OWNER });
    expect(fake.calls("sendOffers")).toEqual([]);
    expect(fake.closes).toHaveLength(1);
  });

  it("Given Decide later, then the job is made with nobody on it", async () => {
    const screen = await toWho();

    await screen.press("Decide later");

    expect(fake.calls("createJob")).toHaveLength(1);
    expect([...fake.calls("assignJob"), ...fake.calls("sendOffers")]).toEqual([]);
    expect(fake.closes).toHaveLength(1);
  });

  it("Given Decide later fails, then the ones picked before are picked again, and nothing is lost", async () => {
    const screen = await toWho();
    await screen.press("Dana");
    fake.queue("createJob", {
      ok: false,
      error: { code: "service_unavailable", message: "No connection" },
    });

    await screen.press("Decide later");

    expect(button(screen)).toBe("Send to Dana");
    expect(fake.closes).toEqual([]);
  });

  it("Given they have an open job, then it says so on this page, and the same press again makes the job anyway", async () => {
    const screen = await toWho();
    fake.queue("createJob", {
      ok: false,
      status: 409,
      error: { code: "open_job_exists", message: "open" },
    });

    await screen.press("Take");
    const words = screen.words();
    await screen.press("Take");

    expect(words.join()).toContain("Tom Becker");
    expect(fake.bodies("createJob").map(({ allowOpenJob }) => allowOpenJob)).toEqual([false, true]);
  });

  it("Given they have an open job, when techs are asked, then the button says the next press makes it anyway", async () => {
    const screen = await toWho();
    fake.queue("createJob", {
      ok: false,
      status: 409,
      error: { code: "open_job_exists", message: "open" },
    });

    await pressButton(screen);

    expect(button(screen)).toBe("Create anyway");
  });

  it("Given the server refuses a field, then New job shows again with the field", async () => {
    const screen = await toWho();
    fake.queue("createJob", {
      ok: false,
      status: 400,
      error: {
        code: "validation_failed",
        message: "no",
        details: [{ path: "address", message: "Too far" }],
      } as never,
    });

    await pressButton(screen);

    expect(pageOf(screen)).toEqual(PAGE);
  });

  it("Given Android's back, then it goes to New job; nobody else listens, and there is no WhatsApp and no Outside", async () => {
    const screen = await toWho();
    const words = screen.words().join();
    const before = backListeners();
    pressBack();
    await screen.settle();

    expect(words).not.toMatch(/WhatsApp|Outside/);
    expect(before).toBe(1);
    expect(pageOf(screen)).toEqual(PAGE);
  });

  it("Given back to New job, then all that was typed and picked is still there", async () => {
    const screen = await toWho();
    await screen.press("Dana");
    await screen.press("New job");
    const name = screen.value("Name");

    await screen.press("Choose who goes");

    expect(name).toBe("Tom Becker");
    expect(button(screen)).toBe("Send to Dana");
  });

  it("Given the only free one, then the button names them; given nobody is free, then someone has to be picked", async () => {
    team = [mike, chris];
    const one = await toWho();
    const named = button(one);
    resetPhone();
    fake.signIn(OWNER, { [A]: OWNS });
    fake.answerWith(answers);
    team = [chris, { ...chris, id: dana.id, name: "Dana Lee" }];
    const none = await toWho();

    expect(named).toBe("Ask Mike");
    expect(button(none)).toBe("Pick who goes");
    await none.press("Chris");
    expect(button(none)).toBe("Send to Chris");
  });

  it("Given the techs can't be read, then it says so with Try again, and everyone free can still be asked", async () => {
    const down = { ok: false, error: { code: "service_unavailable", message: "No connection" } };
    fake.answerWith((route, input) => (route === "getBoard" ? down : answers(route, input)));
    const screen = await toWho();

    expect(screen.words()).toEqual(
      expect.arrayContaining(["We couldn't load your techs.", "Try again"]),
    );
    expect(button(screen)).toBe("Ask everyone free");
  });

  it("Given a person alone, or one who can't give jobs, then there is no Who goes and the job is made at once", async () => {
    team = [];
    const alone = await usual();
    const taken = button(alone);
    resetPhone();
    fake.signIn(OWNER, { [A]: OWNS.filter((action) => action !== "job.assign") });
    fake.answerWith(answers);
    const screen = await usual();
    const create = button(screen);
    await pressButton(screen);

    expect([taken, create]).toEqual(["Take it myself", "Create job"]);
    expect(fake.calls("createJob")).toHaveLength(1);
    expect(fake.calls("assignJob")).toEqual([]);
  });

  it("Given no right to take jobs, then there is no I'll take it", async () => {
    fake.signIn(OWNER, { [A]: OWNS.filter((action) => action !== "job.accept") });

    expect(people(await toWho()).map(([name]) => name)).not.toContain("I'll take it");
  });
});

describe("the page that waits", () => {
  const ask = async () => {
    const screen = await usual();
    await screen.press("Choose who goes");
    await pressButton(screen);
    return screen;
  };

  it("Given one says no and one has it still, then each row says so", async () => {
    waiting = { ...waiting, openOffers: [{ techId: mike.id }], declinedTechIds: [dana.id] };

    expect(people(await ask()).map(([, word]) => word)).toEqual(["Asked", "Said no"]);
  });

  it("Given somebody took it, then it says who, and only Done is left", async () => {
    waiting = { ...waiting, status: "accepted", techId: mike.id, techName: "Mike Tan" };
    const screen = await ask();

    expect(screen.words()).toContain("Mike Tan took it");
    expect(button(screen)).toBe("Done");
    await pressButton(screen);
    expect(fake.closes).toHaveLength(1);
  });

  it("Given Ask more people, then the ones who have it can't be picked, and the next one gets the same job", async () => {
    const screen = await ask();

    await screen.press("Ask more people");
    const choices = people(screen);
    const before = button(screen);
    await screen.press("Chris");
    await pressButton(screen);

    expect(choices).toEqual([
      ["Mike", "Asked", undefined],
      ["Dana", "Asked", undefined],
      ["Chris", "Busy until 11:45", false],
    ]);
    expect(before).toBe("Pick who to ask");
    expect(fake.calls("createJob")).toHaveLength(1);
    expect(fake.bodies("sendOffers")[1]).toMatchObject({ techIds: [chris.id] });
    expect(people(screen)).toHaveLength(3);
  });

  it("Given one more person is asked, then they say Asked at once, before the next regular read", async () => {
    const screen = await ask();
    await screen.press("Ask more people");
    await screen.press("Chris");
    waiting = { ...waiting, openOffers: [mike, dana, chris].map(({ id }) => ({ techId: id })) };

    await pressButton(screen);

    expect(people(screen).map(([name, word]) => [name, word])).toEqual([
      ["Mike", "Asked"],
      ["Dana", "Asked"],
      ["Chris", "Asked"],
    ]);
  });

  it("Given one said no, when one more is asked and the next read fails, then the no still shows", async () => {
    waiting = { ...waiting, openOffers: [{ techId: mike.id }], declinedTechIds: [dana.id] };
    const screen = await ask();
    await screen.press("Ask more people");
    await screen.press("Chris");
    fake.queue("getJobDetail", {
      ok: false,
      error: { code: "service_unavailable", message: "No connection" },
    });

    await pressButton(screen);

    expect(people(screen).map(([, word]) => word)).toEqual(["Asked", "Said no", "Asked"]);
  });

  it("Given Ask more people is open, when Android's back is pressed, then it is the page that waits again", async () => {
    const screen = await ask();
    await screen.press("Ask more people");
    const before = backListeners();

    pressBack();
    await screen.settle();

    expect(before).toBe(1);
    expect(screen.words()).toContain("Waiting for the first yes");
    expect(fake.closes).toEqual([]);
  });

  it("Given asking more fails, then Try again asks the same ones", async () => {
    const screen = await ask();
    await screen.press("Ask more people");
    await screen.press("Chris");
    fake.queue("sendOffers", {
      ok: false,
      error: { code: "service_unavailable", message: "No connection" },
    });
    await pressButton(screen);

    await screen.press("Try again");

    expect(fake.bodies("sendOffers").at(-1)).toMatchObject({ techIds: [chris.id] });
    expect(people(screen)).toHaveLength(3);
  });

  it("Given no right to see all jobs, then there is no page that waits: New job closes", async () => {
    fake.signIn(OWNER, { [A]: OWNS.filter((action) => action !== "job.view_all") });
    await ask();

    expect(fake.closes).toHaveLength(1);
    expect(fake.calls("getJobDetail")).toEqual([]);
  });

  it("Given I'll take it, then the same job is the owner's and New job closes", async () => {
    const screen = await ask();

    await screen.press("I'll take it");

    expect(fake.calls("createJob")).toHaveLength(1);
    expect(fake.bodies("assignJob")[0]).toMatchObject({ techId: OWNER });
    expect(fake.closes).toHaveLength(1);
  });

  it("Given the owner is busy then, when I'll take it is pressed, then it asks, and no keeps the job with the others", async () => {
    const screen = await ask();
    fake.queue("assignJob", {
      ok: false,
      status: 409,
      error: { code: "tech_busy", message: "busy", busyJobIds: [] } as never,
    });
    await screen.press("I'll take it");
    const dialog = all(screen, "Dialog").find(({ title }) => title)?.main as {
      onPress: () => void;
    };
    dialog.onPress();
    await screen.settle();

    expect(screen.words()).toContain("Waiting for the first yes");
    expect(fake.closes).toEqual([]);
  });

  it("Given Done while it waits, then New job closes and the toast says it was sent", async () => {
    const { sentToast } = await import("./sent-toast");
    const screen = await ask();

    await screen.press("Done");

    expect(fake.closes).toHaveLength(1);
    expect(sentToast.read()?.undo).toBe("ready");
    sentToast.clear();
  });
});
