// Filters of Customers in the new look (B1002): the whole page in the shell; the API is a fake
// (test/people-api.fake.ts). 2:10 PM on Tuesday 2026-12-22 in Chicago.
// Spec: agent-os/specs/2027-01-02-0010-customer-filters
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { api, DANI, host, words } from "../../../test/jobs-page.fake";
import {
  calm,
  designJobs,
  drift,
  LOCKOUT_TYPE,
  openPage,
  press,
  sarahJob,
  setUp,
  tearDown,
  world,
} from "../../../test/people-panel.fake";
import { loadNewJob } from "../new-job";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: "on" }) }));

beforeAll(loadNewJob);
beforeEach(setUp);
afterEach(tearDown);

const body = () => document.body;
const named = (selector: string, name: string) =>
  [...body().querySelectorAll<HTMLElement>(selector)].find(
    (one) => (one.getAttribute("aria-label") ?? words(one)) === name,
  );
const button = (name: string) => named("button", name);
/** Filters come after the page. */
const inPanel = (name: string) =>
  [...body().querySelectorAll<HTMLElement>("button")].filter((one) => words(one) === name).at(-1);
const pill = (name: string) => named('[role="radio"]', name);
const names = () => [...host.querySelectorAll("tbody tr")].map((row) => words(row));
const heads = () => [...host.querySelectorAll("thead th")].map((one) => words(one));
const headOf = (name: string) =>
  [...host.querySelectorAll("thead th")].find((one) => words(one).startsWith(name));
/** What the list was asked last. */
const asked = () => {
  const last = api.sent.filter(({ id }) => id === "searchCustomers").at(-1);
  return { filters: last?.input.body?.filters, order: last?.input.body?.order };
};
async function type(name: string, text: string, ms = 600) {
  const field = body().querySelector<HTMLInputElement>(
    `input[aria-label="${name}"], input[placeholder="${name}"]`,
  );
  if (!field) throw new Error(`No field "${name}"`);
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
}
const openFilters = async () => {
  await openPage("/customers");
  await press(button("Filters"));
};

describe("the pills", () => {
  it("Given Customers, then All, Coming up and Not paid are in its top, and Filters beside the search", async () => {
    await openPage("/customers");
    const top = host.querySelector("h1")?.closest("header");
    const pills = [...(top?.querySelectorAll('[role="radio"]') ?? [])].map(words);
    expect(pills).toEqual(["All", "Coming up", "Not paid"]);
    expect(pill("All")?.getAttribute("aria-checked")).toBe("true");
    expect(top?.contains(button("Filters") ?? null)).toBe(true);
    expect(asked()).toEqual({ filters: undefined, order: "last_job" });
  });

  it("Given Not paid, then only who owes shows, and the last column says how much", async () => {
    world.jobs = [
      ...designJobs(),
      sarahJob({ id: LOCKOUT_TYPE, number: 1077, paymentMethod: null, amountCents: 18_000 }),
    ];
    await openPage("/customers");
    expect(heads()).not.toContain("Owes you");
    await press(pill("Not paid"));
    expect(asked().filters).toEqual({ standing: ["not_paid"] });
    expect(heads().slice(-2)).toEqual(["Owes you", "New job"]);
    expect(names()).toHaveLength(1);
    expect(names()[0]).toContain("$180");
  });

  it("Given a job closed with no price, then what they owe says so", async () => {
    world.jobs = [sarahJob({ paymentMethod: null, amountCents: null })];
    await openPage("/customers");
    await press(pill("Not paid"));
    expect(names()[0]).toContain("No price yet");
  });
});

describe("Filters", () => {
  it("Given something is picked, then the list changes at once, the button says how many, and each pick is a chip", async () => {
    await openFilters();
    expect(button("Show 2 customers")).toBeDefined();
    await press(button("Austin"));
    await press(button("House lockout"));
    await press(button("Dani Reyes"));
    expect(asked().filters).toEqual({
      cities: ["Austin"],
      jobTypeIds: [LOCKOUT_TYPE],
      techIds: [DANI],
    });
    const fits = names().length;
    expect(button(fits === 1 ? "Show 1 customer" : `Show ${fits} customers`)).toBeDefined();
    await press(button("Remove House lockout"));
    expect(asked().filters).toEqual({ cities: ["Austin"], techIds: [DANI] });
  });

  it("Given Clear all over the list, then everything picked is dropped and the sort stays", async () => {
    await openFilters();
    await press(button("Over a year ago"));
    await press(button("Show 2 customers"));
    await press(headOf("Jobs")?.querySelector("button"));
    await press(button("Clear all"));
    expect(asked()).toEqual({ filters: undefined, order: "jobs" });
    expect(button("Clear all")).toBeUndefined();
  });

  it("Given two numbers are typed, then they filter; the wrong way round, they say so and the list stays", async () => {
    await openFilters();
    await type("Paid you, From", "300");
    await type("Paid you, To", "$3,000");
    expect(asked().filters).toEqual({ paidCents: { from: 30_000, to: 300_000 } });
    expect(button("Remove $300 to $3,000 paid")).toBeDefined();
    await type("Paid you, To", "20");
    expect(words(body())).toContain("From is more than To");
    expect(asked().filters).toEqual({ paidCents: { from: 30_000, to: 300_000 } });
    await press(button("Remove $300 to $3,000 paid"));
    await press(button("Filters"));
    expect(body().querySelector<HTMLInputElement>('[aria-label="Paid you, From"]')?.value).toBe("");
  });

  it("Given Pick days and a first day, then the list asks from that day with no end", async () => {
    await openFilters();
    await press(button("Pick days"));
    expect(asked().filters).toBeUndefined();
    await press(
      [...body().querySelectorAll<HTMLElement>("button")].find((one) =>
        words(one.closest("label, div")).startsWith("From"),
      ),
    );
    await press(body().querySelector<HTMLElement>('[data-day="2026-12-01"]'));
    expect(asked().filters).toEqual({ lastJob: { from: "2026-12-01" } });
    expect(button("Remove Since Dec 1")).toBeDefined();
  });

  it("Given Keep these filters and a name, then it is under Your filters, and one press brings the mix back", async () => {
    await openFilters();
    expect(button("Keep these filters")).toBeUndefined();
    await type("How many jobs, From", "1");
    await press(button("Keep these filters"));
    await type("Like Good customers", "Good customers");
    await press(button("Keep"));
    await calm();
    expect(pill("Good customers")?.getAttribute("aria-checked")).toBe("true");
    expect(button("Keep these filters")).toBeUndefined();
    await press(inPanel("Clear all"));
    expect(asked().filters).toBeUndefined();
    await press(pill("Good customers"));
    expect(asked().filters).toEqual({ jobCount: { from: 1 } });
    expect(drift).toEqual([]);
  });

  it("Given the name could not be kept, then it says so and the name stays", async () => {
    await openFilters();
    await type("How many jobs, From", "1");
    await press(button("Keep these filters"));
    world.fails = { saveCustomerFilters: "too_many_saved_filters" };
    await type("Like Good customers", "One more");
    await press(button("Keep"));
    expect(words(body())).toContain("You keep 20 filters already");
  });

  it("Given a mix nobody fits, then the page says so and offers to clear it", async () => {
    await openFilters();
    await type("How many jobs, From", "900");
    await calm();
    await press(button("No customer fits"));
    expect(words(host)).toContain("No customer fits these filters");
    expect(words(host)).not.toContain("Your first customer shows here");
    await press(button("Clear all"));
    expect(names()).toHaveLength(2);
  });
});

describe("the heads", () => {
  it("Given a head is pressed, then the list is by it; pressed again, the other way round", async () => {
    await openPage("/customers");
    expect(headOf("Last job")?.getAttribute("aria-sort")).toBe("descending");
    await press(headOf("Paid you")?.querySelector("button"));
    expect(asked().order).toBe("paid");
    expect(headOf("Paid you")?.getAttribute("aria-sort")).toBe("descending");
    expect(headOf("Last job")?.hasAttribute("aria-sort")).toBe(false);
    await press(headOf("Paid you")?.querySelector("button"));
    expect(asked().order).toBe("paid_least");
    expect(headOf("Paid you")?.getAttribute("aria-sort")).toBe("ascending");
    await press(headOf("Customer")?.querySelector("button"));
    expect(asked().order).toBe("name");
  });
});

it("Given the choices can't load, then Filters says so, and Try again brings them", async () => {
  world.fails = { listCustomerFilterChoices: "internal_error" };
  await openPage("/customers");
  // The read is tried a few times by itself first.
  await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));
  await press(button("Filters"));
  expect(words(body())).toContain("Job types, cities and techs couldn't load");

  world.fails = {};
  await press(inPanel("Try again"));
  await act(async () => void (await vi.advanceTimersByTimeAsync(100)));
  expect(words(body())).not.toContain("couldn't load");
});
