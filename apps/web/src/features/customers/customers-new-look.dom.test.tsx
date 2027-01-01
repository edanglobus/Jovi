// The web Customers page in the new look (B915): the whole page in the shell; the API is a fake
// (test/people-api.fake.ts). 2:10 PM on Tuesday 2026-12-22 in Chicago.
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (Customers and Team on the web)
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { auth, dialog, host, inDialog, section, words } from "../../../test/jobs-page.fake";
import { input } from "../../../test/new-job.fake";
import { pictureOf } from "../../../test/object-picture";
import {
  calm,
  customer,
  designJobs,
  jobRows,
  openPage,
  openSarahJob,
  panelText,
  press,
  pressJob,
  pressRow,
  SARAH,
  sarahJob,
  searchFor,
  setUp,
  shownPart,
  shownTab,
  stepWord,
  tab,
  tabNames,
  tearDown,
  world,
} from "../../../test/people-panel.fake";
import { loadNewJob } from "../new-job";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);
const look = vi.hoisted(() => ({ setting: "on" }));
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: look.setting }) }));

beforeAll(loadNewJob);
beforeEach(() => {
  look.setting = "on";
  setUp();
});
afterEach(tearDown);

const rowOf = (name: string) =>
  [...host.querySelectorAll("tbody tr")].find((row) => words(row).includes(name));

const omar = sarahJob({
  number: 1050,
  status: "accepted",
  jobType: { name: "Safe opening", icon: "safe" },
  start: "2026-12-28T16:00:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
});

describe("the list", () => {
  it("Given the page opens, then its search is in its top (B952)", async () => {
    await openPage("/customers");
    const top = host.querySelector("h1")?.closest("header");
    expect(top?.querySelector('input[type="search"]')).not.toBeNull();
  });

  it("Given Customers opens, then each row has the phone to call, the last job, the jobs and what they paid, $0 too (B958)", async () => {
    await openPage("/customers");
    const heads = [...host.querySelectorAll("thead th")].map((one) => words(one));
    expect(heads).toEqual(["Customer", "Phone", "Last job", "Jobs", "Paid you", "New job"]);
    const row = rowOf("Sarah Miller");
    expect(row?.querySelector('a[href^="tel:"]')?.textContent).toBe("512-201-4410");
    expect(words(rowOf("James Carter"))).toContain("$0");
    expect(words(host)).not.toContain("Latest");
  });

  it("Given New job on a row, then it starts with that customer and their panel stays closed", async () => {
    await openPage("/customers");
    await press(rowOf("Sarah Miller")?.querySelector('button[aria-label="New job for Sarah"]'));
    expect(input("phone")?.value).toBe("512-201-4410");
    expect(input("customerName")?.value).toBe("Sarah Miller");
    expect(words(document.body)).not.toContain("Good to know");
  });

  it("Given no customer yet, then a card with a picture says so, with no title and no table", async () => {
    world.customers = [];
    world.jobs = [];
    await openPage("/customers");
    expect(words(host)).toContain("Your first customer shows here");
    expect(words(host)).not.toContain("Latest");
    expect(pictureOf(host)).toBe("customers");
    expect(host.querySelector("table")).toBeNull();
  });
});

it("Given no match, a failed read or no access, then each shows as today's page does", async () => {
  world.jobs = [];
  await openPage("/customers");
  world.customers = [];
  await searchFor("Search name, company, phone or address", "zzz", 400);
  await calm();
  expect(words(host)).toContain("No customer matches");
  expect(pictureOf(host)).toBe("search");
  world.fails.searchCustomers = "internal";
  await openPage("/customers");
  expect(words(host)).toContain("Customers couldn't load");
  auth.businesses = {};
  await openPage("/customers");
  expect(words(host)).toContain("No access to customers");
});

describe("a customer", () => {
  it("Given one is opened, then the numbers come first, then Jobs with how many and Good to know", async () => {
    await openPage("/customers");
    await pressRow("Sarah Miller");
    expect(tabNames()).toEqual(["Jobs 4", "Good to know"]);
    expect(shownTab()).toBe("Jobs 4");
    const text = panelText();
    expect(text.indexOf("Paid you")).toBeGreaterThan(-1);
    expect(text.indexOf("Paid you")).toBeLessThan(text.indexOf("Good to know"));
    await press(tab("Good to know"));
    expect(words(section("Details"))).toContain("512-201-4410");
  });

  it("Given a job not paid, then the panel says what they owe in red, and Mark paid is on the job (B958)", async () => {
    world.jobs = [
      sarahJob({
        number: 1018,
        notPaid: { amountCents: 18000, taxBasisPoints: null, taxCents: null, totalCents: 18000 },
        amountCents: null,
        paymentMethod: null,
      }),
    ];
    await openPage("/customers");
    await pressRow("Sarah Miller");
    expect(panelText()).toMatch(/Owes you ?\$180\.00/);
    expect(jobRows("Before")[0]).toMatch(/1018, .*\$180\.00 ?Not paid/);
    await press(dialog()?.querySelector('button[aria-label="Mark paid for Sarah Miller"]'));
    expect(words(document.body)).toContain("How did Sarah pay $180?");
  });

  it("Given the panel, then the phone and the address are under the name, and nothing owed is $0", async () => {
    await openPage("/customers");
    await pressRow("Sarah Miller");
    expect(words(dialog())).toContain("512-201-4410");
    expect(panelText()).toMatch(/Owes you ?\$0/);
  });

  it("Given open and old jobs, then Coming up is blue with the soonest first, and Before is green", async () => {
    world.jobs = [omar, openSarahJob(), ...designJobs()];
    await openPage("/customers");
    await pressRow("Sarah Miller");
    expect(jobRows("Coming up").map((row) => row.split(" ")[0])).toEqual(["Rekey", "Safe"]);
    expect(jobRows("Before")).toHaveLength(4);
    expect(section("Coming up")?.querySelector("h3")?.className).toContain("step-accepted-text");
    expect(section("Before")?.querySelector("h3")?.className).toContain("step-done-text");
    expect(stepWord("Arrived")?.className).toContain("step-arrived-text");
    expect(stepWord("Accepted")?.className).toContain("step-accepted-text");
    expect(jobRows("Before")[0]).toContain("$185.00");
  });

  it("Given only old jobs, then there is no Coming up; given none, then it says so", async () => {
    await openPage("/customers");
    await pressRow("Sarah Miller");
    expect(section("Coming up")).toBeFalsy();
    await pressRow("James Carter");
    expect(tabNames()).toEqual(["Jobs 0", "Good to know"]);
    expect(panelText()).toContain("No jobs yet");
  });

  it("Given a job is pressed, then it opens in the panel", async () => {
    await openPage("/customers");
    await pressRow("Sarah Miller");
    await pressJob("Before", "Rekey");
    expect(panelText()).toContain("Sarah Miller");
    expect(tabNames()).toContain("History");
  });

  it("Given another customer is opened, then their panel starts on Jobs", async () => {
    await openPage("/customers");
    await pressRow("Sarah Miller");
    await press(tab("Good to know"));
    await pressRow("James Carter");
    expect(shownTab()).toBe("Jobs 0");
    await pressRow("Sarah Miller");
    expect(shownTab()).toBe("Jobs 4");
  });

  it("Given only an open job, then there is no Before; given a card that couldn't load, then Good to know says so", async () => {
    world.jobs = [omar];
    world.fails.getCustomer = "internal";
    await openPage("/customers");
    await pressRow("Sarah Miller");
    expect(jobRows("Coming up")).toHaveLength(1);
    expect(section("Before")).toBeFalsy();
    await press(tab("Good to know"));
    expect(words(shownPart())).toContain("Email and properties couldn't load");
  });

  it("Given their jobs can't be read, then Jobs says so with Try again, and Good to know still has the phone", async () => {
    world.fails.searchJobs = "internal";
    await openPage("/customers");
    await pressRow("Sarah Miller");
    expect(tabNames()).toEqual(["Jobs", "Good to know"]);
    expect(panelText()).toContain("Jobs couldn't load");
    world.fails = {};
    await press(inDialog("Try again"));
    expect(jobRows("Before")).toHaveLength(4);
  });

  it("Given properties, then they are in Good to know, and Edit and New job stay in the footer", async () => {
    world.customers = [
      customer({ id: SARAH, properties: [{ label: "Beach house", address: "1 Shore Rd" }] }),
    ];
    await openPage("/customers");
    await pressRow("Sarah Miller");
    await press(tab("Good to know"));
    expect(words(section("Properties"))).toContain("Beach house");
    const footer = words(dialog()?.querySelector("footer"));
    expect(footer).toContain("Edit");
    expect(footer).toContain("New job for Sarah");
  });
});

it("Given the new look is off, then the panel has no tabs", async () => {
  look.setting = "off";
  await openPage("/customers");
  expect(words(host)).not.toContain("Latest");
  await pressRow("Sarah Miller");
  expect(tabNames()).toEqual([]);
  expect(jobRows("Jobs")).toHaveLength(4);
});
