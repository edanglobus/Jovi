// Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties (B620)
import { describe, expect, it, vi } from "vitest";
import {
  type CustomerCard,
  type CustomerEditField,
  customerEditAsk,
  customerEditForm,
  customerListName,
  EMPTY_PROPERTY,
  propertyChoices,
  sendCustomerEdit,
} from "./index";

const ID = "0193b6a0-7c00-7000-8000-0000000000f1";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const OAK = { label: "Oak building", address: "12 Oak St, Austin" };
const ELM = { label: null, address: "9 Elm St, Austin" };
const customer = (parts: Partial<CustomerCard> = {}): CustomerCard => ({
  id: ID,
  businessId: BUSINESS,
  name: "Maria Lopez",
  company: "Lopez Homes",
  phone: "+15551234567",
  email: "maria@example.com",
  lastAddress: "2100 Ross Ave",
  properties: [OAK, ELM],
  pastJobCount: 4,
  spentCents: 0,
  lastJob: null,
  createdAt: "2026-03-10T16:00:00.000Z",
  ...parts,
});
const SURE: ReadonlySet<CustomerEditField> = new Set();
const ask = (
  parts: Partial<ReturnType<typeof customerEditForm>>,
  saved = customer(),
  unsure = SURE,
) => customerEditAsk(saved, { ...customerEditForm(saved), ...parts }, unsure);

describe("customerEditAsk", () => {
  it("Given a new company, then only it is sent; given it emptied, then null", () => {
    expect(ask({ company: " Oak Management " })).toEqual({
      kind: "send",
      body: { businessId: BUSINESS, company: "Oak Management" },
    });
    expect(ask({ company: "" })).toEqual({
      kind: "send",
      body: { businessId: BUSINESS, company: null },
    });
  });

  it("Given an added, a changed or a removed property, then the whole list is sent, with no label as null and empty rows left out", () => {
    const rows = customerEditForm(customer()).properties;

    expect(
      ask({ properties: [...rows, { label: " ", address: "1 Main St" }, EMPTY_PROPERTY] }),
    ).toEqual({
      kind: "send",
      body: { businessId: BUSINESS, properties: [OAK, ELM, { label: null, address: "1 Main St" }] },
    });
    expect(ask({ properties: rows.slice(1) })).toEqual({
      kind: "send",
      body: { businessId: BUSINESS, properties: [ELM] },
    });
  });

  it("Given only an empty row was added, then nothing is sent", () => {
    const rows = customerEditForm(customer()).properties;

    expect(ask({ properties: [...rows, EMPTY_PROPERTY] })).toEqual({ kind: "none" });
  });

  it("Given a label with no address, then the problem is on that row's address, also after an empty row", () => {
    expect(ask({ properties: [EMPTY_PROPERTY, { label: "Building B", address: "" }] })).toEqual({
      kind: "problems",
      problems: { "properties.1.address": "addressMissing" },
    });
  });

  it("Given more properties than a customer can have, then the problem is on the list", () => {
    const many = Array.from({ length: 101 }, (_, at) => ({ label: "", address: `${at} Main St` }));

    expect(ask({ properties: many })).toEqual({
      kind: "problems",
      problems: { properties: "invalid" },
    });
  });

  it("Given properties sent with no clear answer, then they go again, also as before", () => {
    expect(ask({}, customer(), new Set(["properties"] as const))).toEqual({
      kind: "send",
      body: { businessId: BUSINESS, properties: [OAK, ELM] },
    });
  });
});

describe("sendCustomerEdit", () => {
  const send = (answer: object, body = { businessId: BUSINESS, properties: [OAK] }) =>
    sendCustomerEdit(vi.fn(async () => answer) as never, ID, body);

  it("Given no clear answer, then the sent fields are unsure", async () => {
    expect(await send({ ok: false, error: { code: "service_unavailable" } })).toEqual({
      kind: "failed",
      isOffline: true,
      unsure: ["properties"],
    });
  });

  it("Given the phone of another customer, or a customer that is gone, then it says so", async () => {
    expect(await send({ ok: false, status: 409, error: { code: "customer_phone_taken" } })).toEqual(
      { kind: "phone_taken" },
    );
    expect(await send({ ok: false, status: 404, error: { code: "not_found" } })).toEqual({
      kind: "refused",
    });
  });
});

describe("propertyChoices", () => {
  it("Given no address or their last one, then their properties show, 5 at most", () => {
    const many = Array.from({ length: 7 }, (_, at) => ({ label: null, address: `${at} Main St` }));

    expect(propertyChoices("", customer())).toEqual([OAK, ELM]);
    expect(propertyChoices("2100 Ross Ave", customer())).toEqual([OAK, ELM]);
    expect(propertyChoices("", customer({ properties: many }))).toHaveLength(5);
    expect(propertyChoices("", null)).toEqual([]);
  });

  it("Given typed words, then only the properties with them in the label or address show", () => {
    expect(propertyChoices("oak b", customer())).toEqual([OAK]);
    expect(propertyChoices("9 elm", customer())).toEqual([ELM]);
    expect(propertyChoices("77 Pine", customer())).toEqual([]);
  });

  it("Given one is picked, then none show; given their last address is one, then the others do", () => {
    expect(propertyChoices(OAK.address, customer())).toEqual([]);
    expect(propertyChoices(OAK.address, customer({ lastAddress: OAK.address }))).toEqual([ELM]);
  });
});

describe("customerListName", () => {
  it.each([
    ["Maria Lopez", "Lopez Homes", "Maria Lopez · Lopez Homes"],
    ["Maria Lopez", null, "Maria Lopez"],
    [null, "Lopez Homes", "Lopez Homes"],
    [null, null, null],
  ])("Given the name %s and the company %s, then it is %s", (name, company, shown) => {
    expect(customerListName({ name, company })).toBe(shown);
  });
});
