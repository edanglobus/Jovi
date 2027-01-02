// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order (B858): the real New job screen and hooks over the
// stand-in React and a fake API: customers, job types, who gets it, the button, Finish later.
import type { CustomerListItem, CustomerLookup, JobType, TodayTech } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Screen } from "../../testing/fake-screen";
import { mount } from "../../testing/fake-screen";
import { A, fake, OWNS, resetPhone } from "./fake-add-job";
import { lockout, OWNER, offline, sarah } from "./fake-new-job";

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
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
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

const TYPES: JobType[] = ["Lockout", "Rekey", "Car key", "Safe", "Gate", "Mailbox"].map(
  (name, i) => ({ ...lockout, id: `0193b6a0-7c00-7000-8000-0000000001e${i}`, name, fields: [] }),
);
const asItem = (one: CustomerLookup) =>
  ({
    id: one.id,
    name: one.name,
    phone: one.phone,
    company: null,
    lastAddress: one.lastAddress,
    lastJob: null,
  }) as unknown as CustomerListItem;
const tom: CustomerLookup = {
  ...sarah,
  id: "0193b6a0-7c00-7000-8000-0000000000f2",
  phone: "+17185550142",
  name: "Tom Becker",
  lastAddress: "88 Bay Ridge Pkwy, Brooklyn",
};
const two: CustomerLookup = {
  ...tom,
  id: "0193b6a0-7c00-7000-8000-0000000000f3",
  phone: "+17185550199",
  name: "Ann Park",
  lastAddress: "1 Elm St",
  properties: [
    { id: "0193b6a0-7c00-7000-8000-0000000000d1", label: "Shop", address: "7 Pine St", note: null },
  ] as unknown as CustomerLookup["properties"],
};
const CUSTOMERS = [sarah, tom, two];

const tech = (n: number, name: string, parts: Partial<TodayTech> = {}) => ({
  id: `0193b6a0-7c00-7000-8000-0000000002${String(n).padStart(2, "0")}`,
  name,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
  ...parts,
});
const onAJob = { start: "2026-12-24T14:00:00.000Z" } as unknown as TodayTech["now"];
let techs: ReturnType<typeof tech>[];
let found: CustomerLookup[];

const answers = (route: string, input: unknown): unknown => {
  const { body = {} } = input as {
    body?: Record<string, unknown>;
  };
  switch (route) {
    case "listJobTypes":
      return ok({ jobTypes: TYPES });
    case "getBoard":
      return ok({ timeZone: "America/New_York", techs, columns: [] });
    case "getBusinessTaxRate":
      return ok({ taxBasisPoints: null });
    case "searchCustomers":
      return ok({ items: found.map(asItem), total: found.length, nextCursor: null });
    case "lookupCustomer":
      return ok({ customer: CUSTOMERS.find(({ phone }) => phone === body.phone) ?? null });
    case "suggestAddresses":
      return ok({ suggestions: [] });
    case "createJob":
      return ok({ job: { id: body.id }, customer: null });
    case "assignJob":
      return ok({ job: { id: "x" } });
    case "sendOffers":
      return ok({ job: { id: "x" }, offers: [{ id: "o1" }, { id: "o2" }] });
    default:
      return undefined;
  }
};

async function open(props: { resume?: string } = {}): Promise<Screen> {
  const { NewJobScreen } = await import("./screens/NewJobScreen");
  const screen = mount(() => jsx(NewJobScreen, props), tick);
  await screen.settle();
  return screen;
}
async function openToday(): Promise<Screen> {
  const { UnfinishedJobs } = await import("./components/UnfinishedJobs");
  const screen = mount(() => jsx(UnfinishedJobs, {}), tick);
  await screen.settle();
  return screen;
}
const asked = () => fake.calls("searchCustomers").map(({ input }) => input.body?.q);
const fields = (screen: Screen) => ["Phone", "Name", "Address"].map((label) => screen.value(label));

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-24T15:00:00.000Z") });
  resetPhone();
  fake.signIn(OWNER, { [A]: OWNS });
  fake.answerWith(answers);
  techs = [tech(1, "Mike Tan"), tech(2, "Dani Reyes"), tech(3, "Bo Lind", { now: onAJob })];
  found = CUSTOMERS;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("customer", () => {
  it("Given a latest customer, when their chip is pressed, then phone, name and address fill in; pressed again, then all are empty", async () => {
    const screen = await open();

    await screen.press("Tom Becker");
    const filled = fields(screen);
    const text = screen.text();
    const note = () => screen.nodes().find(({ props }) => props.label === "Name")?.props.labelNote;
    const known = note();
    await screen.press("Tom Becker");

    expect(filled).toEqual(["718-555-0142", "Tom Becker", "88 Bay Ridge Pkwy, Brooklyn"]);
    expect(text).toContain("Same as last time");
    expect([known, note()]).toEqual(["3 past jobs, last $180", undefined]);
    expect(fields(screen)).toEqual(["", "", ""]);
  });

  it("Given another chip, then the first customer's name and address go, and an address typed by hand stays", async () => {
    const screen = await open();

    await screen.press("Tom Becker");
    await screen.press("Sarah Miller");
    const second = fields(screen);
    await screen.type("Address", "5 New St");
    await screen.press("Tom Becker");

    expect(second.slice(1)).toEqual(["Sarah Miller", "12 Oak St, Austin, TX 78701"]);
    expect(fields(screen).slice(1)).toEqual(["Tom Becker", "5 New St"]);
  });

  it("Given a note typed for one customer, when another is picked, then it goes; a note typed before either stays", async () => {
    const screen = await open();

    await screen.type("Note for the tech", "Dog in the yard");
    await screen.press("Tom Becker");
    await screen.type("Note for the tech", "Gate code 4411");
    await screen.press("Sarah Miller");
    const second = screen.value("Note for the tech");
    await screen.press("Sarah Miller");

    expect(second).toBe("Dog in the yard");
    expect(screen.value("Note for the tech")).toBe("Dog in the yard");
  });

  it("Given 1 letter, then nothing is asked; given 2, then who fits shows, and a press picks them", async () => {
    const screen = await open();
    const before = asked().length;

    await screen.type("Name", "T");
    await pause(screen);
    const afterOne = asked().length;
    found = [tom];
    await screen.type("Name", "To");
    await pause(screen);
    await screen.press("718-555-0142, 88 Bay Ridge Pkwy");

    expect(afterOne).toBe(before);
    expect(asked().at(-1)).toBe("To");
    expect(screen.value("Phone")).toBe("718-555-0142");
  });

  it("Given a customer with several addresses, then none is filled in and a pressed one is", async () => {
    const screen = await open();

    await screen.press("Ann Park");
    const street = screen.value("Address");
    await screen.press("Shop");

    expect(street).toBe("");
    expect(screen.value("Address")).toBe("7 Pine St");
  });

  it("Given no `customer.view`, then there are no chips and nothing is asked", async () => {
    fake.signIn(OWNER, { [A]: OWNS.filter((action) => action !== "customer.view") });

    const screen = await open();
    await screen.type("Name", "Tom");
    await pause(screen);

    expect(asked()).toEqual([]);
    expect(screen.words()).not.toContain("Latest customers");
  });
});

describe("job type", () => {
  it("Given a picked type, when it is pressed again, then none is picked; given More, then every type shows and a press picks it", async () => {
    const screen = await open();
    const picked = () =>
      screen.nodes().find(({ type, props }) => type === "ChoiceChips" && props.label === "Job type")
        ?.props.picked;

    await screen.press("Lockout");
    const first = picked();
    const chips = screen
      .nodes()
      .find(({ type, props }) => type === "ChoiceChips" && props.label === "Job type");
    await screen.press("Lockout");
    const none = picked();
    (chips?.props.more as { onMore: () => void } | undefined)?.onMore();
    await screen.settle();
    const list = screen.words();
    await screen.press("Mailbox");

    expect([first, none]).toEqual([TYPES[0]?.id, null]);
    expect(list).toEqual(expect.arrayContaining(["All job types", "Mailbox", "$120 to $220"]));
    expect(picked()).toBe(TYPES[5]?.id);
    expect(screen.words()).not.toContain("All job types");
  });
});

describe("who gets it", () => {
  it("Given 25 techs, then 3 show and the rest are in the list, where the search finds one and the pick shows on the page", async () => {
    techs = Array.from({ length: 25 }, (_, i) => tech(i + 1, `Tech ${String(i + 1)}`));
    const screen = await open();
    const rows = () =>
      screen.nodes().filter(({ type, props }) => type === "ListRow" && "checked" in props);
    const onPage = rows().length;

    await screen.press("All 25 techs");
    await screen.type("Find a tech", "tech 19");
    const listed = rows().map(({ props }) => props.title);
    await screen.press("Tech 19");
    await screen.press("Done");

    expect(onPage).toBe(4);
    expect(listed).toContain("Tech 19");
    expect(rows().some(({ props }) => props.title === "Tech 19" && props.checked)).toBe(true);
  });
});

describe("the button", () => {
  it("Given an empty form, then it says what is missing, one part after the other, and at the end what it does; two quick presses make one job", async () => {
    const screen = await open();
    const main = () =>
      screen
        .nodes()
        .filter(({ type }) => type === "Button")
        .at(-1);
    const says = () => String(main()?.children[0]);
    const said = [says()];

    await screen.type("Phone", "512-201-9999");
    said.push(says());
    await screen.type("Address", "12 Oak St");
    said.push(says());
    await screen.press("Lockout");
    said.push(says());
    screen.tap("Send to 2 free techs");
    screen.tap("Send to 2 free techs");
    await screen.settle();

    expect(said).toEqual([
      "Next: who is it?",
      "Next: address",
      "Next: which job?",
      "Send to 2 free techs",
    ]);
    expect(fake.calls("createJob")).toHaveLength(1);
    expect(fake.bodies("sendOffers")[0]?.techIds).toEqual([techs[0]?.id, techs[1]?.id]);
    expect(fake.closes).toHaveLength(1);
  });

  it("Given nobody free, then it asks who gets it and no job is made; given Decide later, then one is", async () => {
    techs = [tech(1, "Mike Tan", { now: onAJob }), tech(2, "Bo Lind", { now: onAJob })];
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("Lockout");

    await screen.press("Next: who gets it?");
    const before = fake.calls("createJob").length;
    await screen.press("Decide later");
    await screen.press("Create job");

    expect(before).toBe(0);
    expect(fake.calls("createJob")).toHaveLength(1);
    expect(fake.calls("sendOffers")).toEqual([]);
  });

  it("Given the send had no answer, then everything typed is still there and it can be sent again", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("Lockout");
    await screen.type("Price", "150");
    fake.queue("createJob", offline);

    await screen.press("Send to 2 free techs");
    const kept = [...fields(screen), screen.value("Price")];
    await screen.press("Send to 2 free techs");

    expect(kept).toEqual(["718-555-0142", "Tom Becker", "88 Bay Ridge Pkwy, Brooklyn", "150"]);
    const [first, second] = fake.bodies("createJob");
    expect(second).toEqual(first);
    expect(second).toMatchObject({ quotedPriceCents: 15000 });
  });
});

describe("Finish later", () => {
  it("Given something typed, when Finish later is pressed, then Today shows it with what it needs, New job opens empty, and it comes back as it was", async () => {
    const screen = await open();
    await screen.press("Tom Becker");
    await screen.press("Finish later");
    await screen.unmount();

    const today = await openToday();
    const text = today.text();
    const next = await open();
    const empty = fields(next);
    await next.unmount();
    const id = /"id":"([^"]+)"/.exec([...fake.storage.values.values()].join())?.[1] ?? "";
    const back = await open({ resume: id });

    expect(fake.closes).toHaveLength(1);
    expect(text).toContain("Not finished");
    expect(text).toContain("Tom Becker");
    expect(text).toContain("Still needs a job type");
    expect(empty).toEqual(["", "", ""]);
    expect(fields(back)).toEqual(["718-555-0142", "Tom Becker", "88 Bay Ridge Pkwy, Brooklyn"]);
  });

  it("Given Close with something typed, then it asks, and Throw it away leaves nothing; given an empty form, then it just closes", async () => {
    const screen = await open();
    await screen.type("Phone", "512-201-9999");
    await pause(screen);

    await screen.press("Close");
    const words = screen.words();
    const closesBefore = fake.closes.length;
    await screen.press("Throw it away");
    await screen.unmount();
    await tick();
    const empty = await open();
    await empty.press("Close");

    expect(words).toContain("Leave this job?");
    expect(closesBefore).toBe(0);
    expect(fake.storage.values.size).toBe(0);
    expect(fields(empty)).toEqual(["", "", ""]);
    expect(fake.closes).toHaveLength(2);
  });

  // Spec: agent-os/specs/2027-01-02-0230-addresses-both-countries (B1005)
  it("Given a draft with an address typed by hand, when the field is pressed, then it is searched; one of the customer's own is not", async () => {
    const texts = () => fake.bodies("suggestAddresses").map(({ text }) => text);
    const press = async (screen: Screen) => {
      const field = screen.nodes().find(({ props }) => props.label === "Address" && props.onFocus);
      (field?.props.onFocus as (() => void) | undefined)?.();
      await pause(screen);
    };
    const reopen = async (phone: string, address: string) => {
      const screen = await open();
      await screen.type("Phone", phone);
      await pause(screen);
      await screen.type("Address", address);
      await pause(screen);
      await screen.press("Finish later");
      await screen.unmount();
      const id = /"id":"([^"]+)"/.exec([...fake.storage.values.values()].at(-1) ?? "")?.[1] ?? "";
      const back = await open({ resume: id });
      await pause(back);
      expect(back.value("Address")).toBe(address);
      const before = texts().length;
      await press(back);
      await back.unmount();
      fake.storage.values.clear();
      return texts().slice(before);
    };

    expect(await reopen("512-201-9999", "110 Covina Ave")).toEqual(["110 Covina Ave"]);
    // Their second address, not the last one.
    expect(await reopen("718-555-0199", "7 Pine St")).toEqual([]);
  });
});
