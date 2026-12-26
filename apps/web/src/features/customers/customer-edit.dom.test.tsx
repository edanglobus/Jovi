// Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties (B620): company and properties in the
// panel and the list, and Edit customer. The API is a fake (test/people-api.fake.ts).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fill } from "../../../test/close-job.fake";
import {
  A,
  api,
  dialog,
  failed,
  footerButtons,
  host,
  inDialog,
  ok,
  section,
  sentTo,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { panel as newJob } from "../../../test/new-job.fake";
import {
  customer,
  EVERY,
  openPage,
  panelText,
  press,
  pressRow,
  setBusinesses,
  setUp,
  tearDown,
  title,
  without,
  world,
} from "../../../test/people-panel.fake";
import { loadNewJob } from "../new-job";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

const OAK = { label: "Oak building", address: "12 Oak St" };
const PINE = { label: null, address: "8 Pine Rd" };

beforeAll(loadNewJob);
beforeEach(() => {
  setUp();
  world.customers = [
    customer({ company: "Miller Homes", email: "sarah@example.com", properties: [OAK, PINE] }),
  ];
});
afterEach(tearDown);

async function openSarah() {
  await openPage("/customers");
  await pressRow("Sarah Miller");
}
async function openEdit() {
  await openSarah();
  await press(inDialog("Edit"));
}
const field = (name: string) =>
  dialog()?.querySelector<HTMLInputElement>(`input[name="${name}"]`) ?? null;
const errorOf = (path: string) => words(dialog()?.querySelector(`[data-error="${path}"]`));
const bodies = () => sentTo("editCustomer").map((one) => (one.input as { body: object }).body);
const save = () => press(inDialog("Save changes"));

describe("company and properties of a customer", () => {
  it("Given a company, an email and properties, then the list names the company, and the panel shows all three", async () => {
    await openSarah();

    expect(words(host.querySelector("tbody tr"))).toContain("Sarah Miller · Miller Homes");
    expect(title()).toBe("Sarah Miller");
    expect(words(section("Details"))).toContain("Company Miller Homes");
    expect(words(section("Details"))).toContain("Email sarah@example.com");
    expect(words(section("Properties"))).toMatch(/Oak building ?12 Oak St ?Property 2 ?8 Pine Rd/);
  });

  it("Given no name, then the company names them", async () => {
    world.customers = [customer({ name: null, company: "Miller Homes" })];

    await openPage("/customers");
    await pressRow("Miller Homes");

    expect(title()).toBe("Miller Homes");
    expect(footerButtons()).toContain("New job for Miller Homes");
    expect(section("Properties")).toBeFalsy();
  });
});

describe("Edit customer", () => {
  it("Given Edit, then the form holds what is saved; given changes are saved, then only they are sent and the panel shows them", async () => {
    await openEdit();
    expect(title()).toBe("Edit customer");
    expect(
      ["name", "company", "phone", "email", "lastAddress"].map((name) => field(name)?.value),
    ).toEqual([
      "Sarah Miller",
      "Miller Homes",
      "512-201-4410",
      "sarah@example.com",
      "12 Oak St, Austin, TX 78701",
    ]);

    await fill("Company", "Miller Management");
    await press(inDialog("Add a property"));
    await fill("Property 3 name", "Garage");
    await fill("Property 3 address", "1 Main St");
    await save();

    expect(bodies()).toEqual([
      {
        businessId: A,
        company: "Miller Management",
        properties: [OAK, PINE, { label: "Garage", address: "1 Main St" }],
      },
    ]);
    expect(title()).toBe("Sarah Miller");
    expect(panelText()).toContain("Miller Management");
    expect(words(section("Properties"))).toContain("Garage");
  });

  it("Given another edit right after a save, then it starts from what was saved, also when the read after it fails", async () => {
    await openEdit();
    await press(inDialog("Add a property"));
    await fill("Property 3 address", "1 Main St");
    api.answers.getCustomer = () => failed("internal_error");
    await save();

    await press(inDialog("Edit"));

    expect(field("properties.2.address")?.value).toBe("1 Main St");
  });

  it("Given the email and properties can't be read, then the panel says so, and Try again reads them", async () => {
    const answer = api.answers.getCustomer;
    api.answers.getCustomer = () => failed("internal_error");
    await openSarah();
    expect(panelText()).toContain("Email and properties couldn't load");

    api.answers.getCustomer = answer as never;
    await press(inDialog("Try again"));

    expect(panelText()).not.toContain("couldn't load");
    expect(section("Properties")).toBeTruthy();
  });

  it("Given a property is removed, then the list is sent without it", async () => {
    await openEdit();

    await press(inDialog("Remove property 1"));
    await save();

    expect(bodies()).toEqual([{ businessId: A, properties: [PINE] }]);
  });

  it("Given nothing changed, or Cancel, then nothing is sent and the customer shows", async () => {
    await openEdit();
    await save();
    expect(title()).toBe("Sarah Miller");

    await press(inDialog("Edit"));
    await fill("Name", "Someone Else");
    await press(inDialog("Cancel"));

    expect(title()).toBe("Sarah Miller");
    expect(bodies()).toEqual([]);
  });

  it("Given a wrong phone, a wrong email and a property with no address, then nothing is sent and each field says so", async () => {
    await openEdit();

    await fill("Phone", "123");
    await fill("Email", "sarah@");
    await fill("Property 1 address", "");
    await save();

    expect(bodies()).toEqual([]);
    expect(errorOf("phone")).toBe("Enter a valid US phone number.");
    expect(errorOf("email")).toBe("Enter a valid email.");
    expect(errorOf("properties.0.address")).toBe("Enter this property's address.");
  });

  it("Given the phone of another customer, then Phone says so and what was typed stays", async () => {
    api.answers.editCustomer = () => failed("customer_phone_taken");
    await openEdit();

    await fill("Phone", "5125550123");
    await save();

    expect(errorOf("phone")).toBe("Another customer has this phone");
    expect(field("phone")?.value).toBe("512-555-0123");
  });

  it("Given a save fails, then the form says so, what was typed stays, and it can be sent again", async () => {
    api.answers.editCustomer = () => failed("internal_error");
    await openEdit();

    await fill("Company", "Miller Management");
    await save();

    expect(panelText()).toContain("Not saved. Try again.");
    expect(field("company")?.value).toBe("Miller Management");
    await save();
    expect(bodies()).toHaveLength(2);
  });

  it("Given an address is typed, then suggestions show and a picked one fills it; none are asked for the saved one", async () => {
    await openEdit();
    await wait(300);
    expect(sentTo("suggestAddresses")).toEqual([]);

    await fill("Address", "12 Oa");
    await wait(300);
    await wait(50);
    const first = dialog()?.querySelector<HTMLElement>("button[data-place]");
    const picked = words(first);
    await press(first);
    await save();

    expect(picked).not.toBe("");
    expect(bodies()).toEqual([{ businessId: A, lastAddress: picked }]);
  });

  it("Given no `customer.edit`, then there is no Edit", async () => {
    await openPage("/customers");
    await setBusinesses({ [A]: without("customer.edit") });
    await pressRow("Sarah Miller");

    expect(EVERY).toContain("customer.edit");
    expect(footerButtons()).not.toContain("Edit");
    expect(footerButtons()).toContain("New job for Sarah");
  });
});

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (What people see)
describe("address search is off in Edit customer (B678)", () => {
  const OFF_HINT = "Suggestions are off right now. Type the street, city and ZIP.";
  const line = (name: string) => {
    const id = field(name)?.getAttribute("aria-describedby");
    return id ? words(document.getElementById(id)) : "";
  };
  const typeAddress = async (label: string, address: string) => {
    await fill(label, address);
    await wait(300);
    await wait(50);
  };

  it("Given no address searches left, when an address is typed, then the hint shows under that field only, and the customer saves", async () => {
    api.answers.suggestAddresses = () => failed("address_search_off");
    await openEdit();

    await typeAddress("Property 1 address", "14 Oak St");
    const said = ["lastAddress", "properties.0.address", "properties.1.address"].map(line);
    await save();

    expect(said).toEqual(["", OFF_HINT, ""]);
    expect(bodies()).toEqual([
      { businessId: A, properties: [{ ...OAK, address: "14 Oak St" }, PINE] },
    ]);
  });

  it("Given the field has an error, when suggestions are off, then the error shows and not the hint", async () => {
    api.answers.suggestAddresses = () => failed("address_search_off");
    await openEdit();
    await typeAddress("Property 1 address", "14 Oak St");
    const before = line("properties.0.address");

    await fill("Property 1 address", "");
    await save();

    expect(before).toBe(OFF_HINT);
    expect(line("properties.0.address")).toBe("Enter this property's address.");
  });
});

describe("New job for a customer with properties", () => {
  it("Given New job from their panel, then their properties show under Address, a picked one fills it, and none show after", async () => {
    api.answers.lookupCustomer = () =>
      ok({
        customer: {
          ...customer({ company: null, email: null, properties: [OAK, PINE] }),
          pastJobCount: 4,
          lastJobAmountCents: null,
        },
      });
    await openSarah();
    await press(inDialog("New job for Sarah"));
    await wait(300);
    const choices = () => [
      ...(newJob()?.querySelectorAll<HTMLElement>('ul[aria-label="Their properties"] button') ??
        []),
    ];

    expect(choices().map(words)).toEqual(["Oak building · 12 Oak St", "8 Pine Rd"]);
    await press(choices()[0]);

    expect(newJob()?.querySelector<HTMLInputElement>('input[name="address"]')?.value).toBe(
      "12 Oak St",
    );
    expect(choices()).toEqual([]);
  });
});
