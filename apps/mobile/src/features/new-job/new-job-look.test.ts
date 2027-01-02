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
const fieldsOf = (screen: Screen) => ["Phone", "Name", "Address"].map((one) => screen.value(one));
/** One of the Change links, by what it changes. */
async function change(screen: Screen, what: string) {
  const link = screen.nodes().find(({ props }) => props["aria-label"] === `Change ${what}`)?.props;
  (link?.onPress as (() => void) | undefined)?.();
  await screen.settle();
}
const REST = ["What is it?", "When?", "Who goes?"];
const latest = (screen: Screen) => {
  const row = screen.nodes().find(({ props }) => props.label === "Lately")?.props;
  return ((row?.choices ?? []) as { label: string }[]).map(({ label }) => label);
};
/** Who can go: a name, its line, and if it is picked. */
const tiles = (screen: Screen) => {
  const all = screen.nodes().find(({ type }) => type === "PersonTiles")?.props.tiles ?? [];
  return (all as { title: string; line: string; picked: boolean }[]).map(
    ({ title, line, picked }) => [title, line, picked],
  );
};
const button = (screen: Screen) =>
  screen
    .nodes()
    .filter(({ type, props }) => type === "Button" && props.size !== "sm")
    .at(-1)?.children[0];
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
  it("Given New job opens, then phone, name and address are fields of their own over the latest customers, and the whole job shows (B1000)", async () => {
    const screen = await open();

    expect(fieldsOf(screen)).toEqual(["", "", ""]);
    expect(latest(screen)).toContain("Tom Becker");
    expect(rows(screen)).toEqual([]);
    expect(restOf(screen)).toEqual(REST);
    expect(button(screen)).toBe("Next: phone");
    const lit = screen.nodes().filter(({ props }) => props.isStart === true);
    expect(lit.map(({ props }) => props.label)).toEqual(["Phone"]);
  });

  it("Given the digits of a phone, then who fits shows by number, the typed part is known, and New customer is first", async () => {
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
    const typed = screen.nodes().find(({ props }) => props.title === "Tom Becker")?.props.typed;
    expect(typed).toBe("718-555-01");
    // Nothing under the list moves while it is open.
    expect(restOf(screen)).toEqual(REST);
    expect(latest(screen)).toContain("Tom Becker");
  });

  it("Given one letter of a name, then nothing is asked and the latest ones that fit stay", async () => {
    const screen = await open();
    const before = fake.calls("searchCustomers").length;

    await screen.type("Name", "B");
    await pause(screen);

    expect(fake.calls("searchCustomers")).toHaveLength(before);
    expect(rows(screen).map(([title]) => title)).toEqual(["New customer", "Tom Becker"]);
  });

  it("Given a name nobody has, then no list is in the way and the rest shows; the keyboard stays", async () => {
    const screen = await open();
    found = [];

    await screen.type("Name", "Dan Moss");
    await pause(screen);

    expect(rows(screen).map(([title]) => title)).not.toContain("New customer");
    expect(restOf(screen)).toEqual(REST);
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
    expect(latest(screen)).not.toEqual([]);
  });

  it("Given a pressed customer, then a card says name, number and address, what they had before, and the rest shows in order", async () => {
    const screen = await open();

    await screen.press("Tom Becker");

    const words = screen.words();
    expect(words).toEqual(
      expect.arrayContaining([
        "Tom Becker",
        "718-555-0142\n88 Bay Ridge Pkwy, Brooklyn\n3 past jobs, last $180",
      ]),
    );
    expect(latest(screen)).toEqual([]);
    expect(restOf(screen)).toEqual(REST);
    expect(screen.value("Phone")).toBeUndefined();
  });

  it("Given the one Change, then the address is a field and stays one; given Someone else, then the three fields are back and empty", async () => {
    const screen = await open();
    await screen.press("Tom Becker");

    await change(screen, "the address");
    const field = screen.value("Address");
    await screen.type("Address", "88 Bay Ridge Pkwy, Apt 2");
    const typed = screen.value("Address");
    await screen.press("Someone else");

    expect([field, typed]).toEqual(["88 Bay Ridge Pkwy, Brooklyn", "88 Bay Ridge Pkwy, Apt 2"]);
    expect(fieldsOf(screen)).toEqual(["", "", ""]);
    expect(restOf(screen)).toEqual(REST);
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
    const street = screen.value("Address");
    await screen.press("Shop");

    expect(street).toBe("");
    expect(screen.value("Address")).toBe("7 Pine St");
  });

  it("Given a whole number that nobody has, then it stays in its field and the rest shows", async () => {
    const screen = await open();

    await screen.type("Phone", "512-201-9999");
    await pause(screen);

    expect(fieldsOf(screen)).toEqual(["512-201-9999", "", ""]);
    expect(restOf(screen)).toEqual(REST);
  });

  it("Given a number nobody has, when it is corrected, then who fits shows again", async () => {
    const screen = await open();
    await screen.type("Phone", "512-201-9999");
    await pause(screen);

    await screen.type("Phone", "718-555-01");
    await pause(screen);

    expect(rows(screen).map(([title]) => title)).toContain("Tom Becker");
  });

  it("Given a name typed before a new number, then the fields stay while the number is read", async () => {
    fake.answerWith((route, input) =>
      route === "lookupCustomer" ? Promise.race([]) : answers(route, input),
    );
    const screen = await open();

    await screen.type("Name", "Dan Moss");
    await screen.type("Phone", "512-201-9999");

    expect(fieldsOf(screen)).toEqual(["512-201-9999", "Dan Moss", ""]);
  });

  it("Given a street typed first, then it stays as typed and who lives there can be picked", async () => {
    const screen = await open();
    found = [tom];

    for (const letter of "88 Bay") {
      await screen.type("Address", `${screen.value("Address")}${letter}`);
    }
    await pause(screen);

    expect(screen.value("Address")).toBe("88 Bay");
    await screen.press("Tom Becker");
    expect(rows(screen)).toContainEqual([
      "Tom Becker",
      "718-555-0142\n88 Bay Ridge Pkwy, Brooklyn\n3 past jobs, last $180",
    ]);
  });

  it("Given suggestions are open for a customer's address, when another customer is picked, then nothing of the first is left", async () => {
    const screen = await open();
    await screen.press("Ann Park");
    await screen.type("Address", "9 m");
    await pause(screen);
    const during = rows(screen).map(([title]) => title);

    await screen.press("Someone else");
    await screen.press("Tom Becker");

    expect(during).toContain("9 Meisel Ave");
    expect(rows(screen).map(([title]) => title)).not.toContain("9 Meisel Ave");
    expect(restOf(screen)).toEqual(REST);
  });

  it("Given New customer is pressed, then the list goes and doesn't come back while more is typed", async () => {
    const screen = await open();
    await screen.type("Name", "Tom");
    await pause(screen);

    await screen.press("New customer");
    await screen.type("Name", "Tom Reed");
    await pause(screen);

    expect(fieldsOf(screen)).toEqual(["", "Tom Reed", ""]);
    expect(rows(screen).map(([title]) => title)).not.toContain("Tom Becker");
    expect(restOf(screen)).toEqual(REST);
  });

  it("Given no right to see customers, then the three fields show at once and nothing is asked", async () => {
    fake.signIn(OWNER, { [A]: OWNS.filter((action) => action !== "customer.view") });

    const screen = await open();

    expect(screen.value("Phone")).toBe("");
    expect(screen.words()).not.toContain("Someone else");
    expect(fake.calls("searchCustomers")).toEqual([]);
  });
});

describe("the address of someone new", () => {
  const typeAddress = async () => {
    const screen = await open();
    await screen.type("Phone", "512-201-9999");
    await pause(screen);
    await screen.type("Address", "9 m");
    await pause(screen);
    return screen;
  };

  it("Given suggestions, then they show under the field, and the button says the address is next; a pressed one fills it in", async () => {
    const screen = await typeAddress();
    const during = { rows: rows(screen), button: button(screen) };

    await screen.press("9 Meisel Ave");

    expect(during.rows).toEqual([
      ["9 Meisel Ave", "Springfield, NJ"],
      ["Use it as I wrote it", "9 m"],
    ]);
    expect(during.button).toBe("Next: address");
    expect(rows(screen)).toEqual([]);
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

  it("Given a job type, when Price is pressed, then its field opens with no length, as nobody set one, and what is typed stays there (B1024)", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("Lockout");
    expect(screen.value("Price to say")).toBeUndefined();
    await screen.press("Price");
    const note = screen.nodes().find(({ props }) => props.label === "Price to say")
      ?.props.labelNote;

    await screen.type("Price to say", "150");

    expect(note).toBeUndefined();
    expect(screen.value("Price to say")).toBe("150");
    expect(screen.words()).not.toContain("Price");
    await screen.press("Note");
    expect(screen.value("Before you go in")).toBe("");
  });

  it("Given a length the owner set, then it stands beside the price (B1024)", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("Lockout");
    await screen.press("Price");
    await screen.press("More");
    await screen.press("2 h");

    const note = screen.nodes().find(({ props }) => props.label === "Price to say")
      ?.props.labelNote;

    expect(note).toBe("about 2 hours");
  });

  it("Given who goes, then each tech says if they are free, and You and Later are there too; a press picks (B1000)", async () => {
    const dana = { ...mike, id: "0193b6a0-7c00-7000-8000-000000000202", name: "Dana Lee" };
    const busy = { ...dana, id: "0193b6a0-7c00-7000-8000-000000000203", name: "Chris Ortiz" };
    const techs = [mike, dana, { ...busy, now: { jobId: "x" } }];
    const board = ok({ timeZone: "America/New_York", techs, columns: [] });
    fake.answerWith((route, input) => (route === "getBoard" ? board : answers(route, input)));
    const screen = await open();
    const picked = () =>
      tiles(screen)
        .filter(([, , on]) => on)
        .map(([title]) => title);
    expect(tiles(screen)).toEqual([
      ["Everyone free", "Mike and Dana", true],
      ["Mike", "Free now", false],
      ["Dana", "Free now", false],
      ["Chris", "On a job now", false],
      ["You", "Goes to your jobs", false],
      ["Later", "No tech yet", false],
    ]);

    await screen.press("Mike");
    await screen.press("Dana");
    expect(picked()).toEqual(["Mike", "Dana"]);
    await screen.press("Later");
    expect(picked()).toEqual(["Later"]);
    await screen.press("Chris");
    expect(picked()).toEqual(["Chris"]);
    expect(screen.words()).toContain("Chris is busy now");
  });

  it("Given the only other tech is busy, then it says nobody is free, and the button asks who goes", async () => {
    const busy = { ...mike, now: { jobId: "x" } };
    const board = ok({ timeZone: "America/New_York", techs: [busy], columns: [] });
    fake.answerWith((route, input) => (route === "getBoard" ? board : answers(route, input)));
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("Lockout");
    expect(screen.words()).toContain("Nobody is free now");
    expect(button(screen)).toBe("Next: who goes?");
    await screen.press("Mike");
    expect(button(screen)).toBe("Send to Mike");
  });

  it("Given what is said so far, then a line over the button says the job back", async () => {
    const screen = await open();
    const line = () => {
      const note = screen.nodes().find(({ props }) => props.align === "center");
      return `${note?.props.lead ?? ""}${note?.children.join("") ?? ""}`;
    };
    expect(line()).toBe("A job for now. Fill it in any order.");
    await screen.press("Tom Becker");
    expect(line()).toBe("Tom Becker, now");
    await screen.press("Lockout");
    expect(line()).toBe("Lockout, Tom Becker, now");
    await screen.press("Tomorrow, 8:00 AM");
    expect(line()).toBe("Lockout, Tom Becker, tomorrow, 8:00 AM");
  });

  it("Given the techs can't be read, then it says so, with Try again", async () => {
    const down = { ok: false, error: { code: "service_unavailable", message: "No connection" } };
    fake.answerWith((route, input) => (route === "getBoard" ? down : answers(route, input)));
    const failed = await open();
    await failed.press("Tom Becker");
    expect(failed.words()).toEqual(
      expect.arrayContaining(["We couldn't load your techs.", "Try again"]),
    );
  });

  it("Given More, then Urgent is first and the rest is in one card", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("More");

    const words = screen.words();
    const at = [
      "Urgent",
      "Apartment or gate",
      "Email, for the receipt",
      "Tax, on top of the price",
      "Where did they find you?",
    ].map((one) => words.indexOf(one));
    expect(at.every((one) => one > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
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

    expect(second.words()).toContain("Tom Becker");
  });

  it("Given a part is missing, then the one button says which; at the end it sends the job for the picked time", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    const first = button(screen);

    await screen.press("Lockout");
    await screen.press("Tomorrow, 8:00 AM");
    await pause(screen);
    const last = String(button(screen));
    await screen.press(last);

    expect(first).toBe("Next: what is it?");
    expect(last).toBe("Send to Mike");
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
