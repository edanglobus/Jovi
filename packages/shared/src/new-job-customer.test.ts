// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order (B858, B859), "Customer".
import { describe, expect, it } from "vitest";
import {
  type CustomerListItem,
  customerAddresses,
  customerAsk,
  customerMatches,
  fillFromCustomer,
  foundAddress,
} from "./index";

const typed = { phone: "", name: "", address: "" };
const item = (name: string | null, company: string | null = null) =>
  ({ id: name ?? company, name, company }) as unknown as CustomerListItem;
const lopez = ["Maria", "Ana", "Daniel", "Sofia", "Luis", "Carla"].map((first) =>
  item(`${first} Lopez`),
);

describe("Customer", () => {
  it("Given 4 digits or 2 letters, then they are looked for; given 3 digits or 1 letter, then nothing is asked", () => {
    expect(customerAsk({ ...typed, phone: "202-5" })).toEqual({ q: "2025", by: "phone" });
    expect(customerAsk({ ...typed, name: " Lo " })).toEqual({ q: "Lo", by: "name" });
    expect(customerAsk({ ...typed, phone: "202" })).toBeNull();
    expect(customerAsk({ ...typed, name: "L" })).toBeNull();
    expect(customerAsk(typed)).toBeNull();
  });

  it("Given a full number, then no customers are looked for, also with a name", () => {
    expect(customerAsk({ ...typed, phone: "202-555-0140", name: "Lopez" })).toBeNull();
    expect(customerAsk({ ...typed, phone: "+1 (202) 555-0140" })).toBeNull();
  });

  it("Given an address with a number and nobody typed, then who lives there is looked for, without the town", () => {
    const address = "64 Elm Street, Springfield, NJ 07081";

    expect(customerAsk({ ...typed, address })).toEqual({ q: "64 Elm Street", by: "address" });
    expect(customerAsk({ ...typed, address: "Elm Street" })).toBeNull();
    expect(customerAsk({ ...typed, address: "64 El" })).toBeNull();
    expect(customerAsk({ ...typed, address, phone: "202" })).toBeNull();
    expect(customerAsk({ ...typed, address, name: "M" })).toBeNull();
  });

  it("Given 6 found, then 4 show and 2 more are counted; given 30, then 26", () => {
    const six = customerMatches({ items: lopez, total: 6 }, { ...typed, name: "Lopez" }, "name");
    const many = customerMatches({ items: lopez, total: 30 }, { ...typed, name: "Lopez" }, "name");

    expect([six.shown.length, six.more]).toEqual([4, 2]);
    expect(many.more).toBe(26);
  });

  it("Given digits and a name, then only customers that fit both show", () => {
    const answer = { items: [...lopez, item(null, "Lopez Bakery")], total: 7 };

    const maria = customerMatches(answer, { ...typed, phone: "2025", name: "maria" }, "phone");
    const bakery = customerMatches(answer, { ...typed, phone: "2025", name: "baker" }, "phone");

    expect([maria.shown.map((one) => one.name), maria.more]).toEqual([["Maria Lopez"], 0]);
    expect(bakery.shown).toHaveLength(1);
  });

  it("Given a customer with several addresses, then none is filled in and they all show, the last one first", () => {
    const customer = {
      name: "Oak Hill Realty",
      lastAddress: "412 Lake Ave",
      properties: [
        { id: "1", label: "Building A", address: "410 Lake Ave" },
        { id: "2", label: "Building B", address: "412 lake ave" },
      ],
    } as unknown as Parameters<typeof customerAddresses>[0] & { name: string };

    expect(fillFromCustomer({ name: "", address: "" }, customer)).toEqual({
      name: "Oak Hill Realty",
      address: "",
    });
    expect(customerAddresses(customer)).toEqual([
      { label: "Building B", address: "412 Lake Ave", isLast: true },
      { label: "Building A", address: "410 Lake Ave", isLast: false },
    ]);
    expect(customerAddresses(null)).toEqual([]);
  });
});

describe("A customer found by an address", () => {
  const lastAddress = "412 7th Ave, Brooklyn 11215";

  it("Given what was typed is in their last address, then that one is filled in whole", () => {
    expect(foundAddress("412 7th", { lastAddress })).toBe(lastAddress);
    expect(foundAddress("412 7TH ave, New York", { lastAddress })).toBe(lastAddress);
  });

  it("Given it is another of theirs, or none is saved, then nothing is, so they pick", () => {
    expect(foundAddress("9 Lake Rd", { lastAddress })).toBe("");
    expect(foundAddress("9 Lake Rd", { lastAddress: null })).toBe("");
  });
});
