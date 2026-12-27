// The customers on New job (B859): the latest as chips, and the ones who fit what is typed.
// Spec: agent-os/specs/2026-12-27-1120-new-job-any-order (Customer)
import type { CustomerListItem } from "@jovi/shared";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  asked,
  bodyOf,
  choices,
  clean,
  errorOf,
  field,
  fields,
  input,
  maria,
  OWNER,
  ok,
  onAppClient,
  open,
  openMore,
  panel,
  pick,
  picked,
  press,
  pressMain,
  settle,
  setUp,
  shownIn,
  tearDown,
  text,
  type,
} from "../../../test/new-job.fake";
import { loadNewJob } from "./index";

vi.mock("../../api", async () => (await import("../../../test/new-job-api.fake")).apiModule);
vi.mock("../auth", async () => (await import("../../../test/new-job-api.fake")).authModule);

const HOME = "412 7th Ave, Brooklyn 11215";
const customer = (n: number, name: string, parts: Partial<CustomerListItem> = {}) => ({
  id: `0193b6a0-7c00-7000-8000-0000000004${String(n).padStart(2, "0")}`,
  businessId: A,
  name,
  company: null,
  phone: `+1718555${String(2000 + n)}`,
  pastJobCount: 1,
  spentCents: 0,
  lastAddress: `${n} Elm St, Brooklyn`,
  lastJob: null,
  ...parts,
});
const mariaRow = customer(1, "Maria Lopez", { phone: maria.phone, lastAddress: HOME });
const sam = customer(2, "Sam Reed");
const list = (...items: CustomerListItem[]) => ok({ items, nextCursor: null, total: items.length });
const NOBODY = { phone: "", customerName: "", address: "" };

/** `latest` for the chips, `found` for a search. */
function customers(latest: CustomerListItem[], found: CustomerListItem[] = []) {
  api.answers.searchCustomers = (({ body }: { body: { q?: string } }) =>
    list(...(body.q ? found : latest))) as never;
  api.answers.lookupCustomer = (({ body }: { body: { phone: string } }) => {
    const row = [...latest, ...found].find(({ phone }) => phone === body.phone);
    if (!row) return ok({ customer: null });
    const { id, name, phone, lastAddress } = row;
    return ok({ customer: { ...maria, id, name, phone, lastAddress, ...more[id] } });
  }) as never;
}
let more: Record<string, Partial<typeof maria>> = {};
/** What was searched for, in order. */
const searched = () =>
  asked("searchCustomers").flatMap((one) => (one.input as { body: { q?: string } }).body.q ?? []);
const who = () => ({
  phone: shownIn("phone"),
  customerName: shownIn("customerName"),
  address: shownIn("address"),
});
/** Past the pause after the last key, and its answer. */
const afterTyping = async () => {
  await settle(1000);
  await settle();
};
const matches = () => [...(field("matches")?.querySelectorAll<HTMLElement>("li button") ?? [])];

beforeAll(loadNewJob);
beforeEach(() => {
  setUp();
  onAppClient();
  more = {};
});
afterEach(tearDown);

describe("Latest customers", () => {
  it("Given customers, when New job opens, then the last five are asked for and show as chips first", async () => {
    customers([mariaRow, sam]);

    await open();

    expect(fields()[0]).toBe("latest");
    expect(choices("latest").map(clean)).toEqual(["Maria Lopez", "Sam Reed"]);
    expect(bodyOf("searchCustomers")).toEqual({ businessId: A, limit: 5, order: "last_job" });
  });

  it("Given no customers, then there is no such row; given no `customer.view`, then nothing is asked", async () => {
    await open();
    const none = field("latest");
    const before = asked("searchCustomers").length;
    tearDown();
    setUp();
    customers([mariaRow]);

    await open({ [A]: OWNER.filter((one) => one !== "customer.view") });
    await type("customerName", "Maria");
    await afterTyping();

    expect([none, field("latest")]).toEqual([null, null]);
    expect(before).toBe(1);
    expect(asked("searchCustomers")).toHaveLength(0);
  });

  it("Given a pressed chip, then phone, name and address are filled in; pressed again, then all three are empty", async () => {
    customers([mariaRow, sam]);
    await open();

    await pick("latest", "Maria");
    const filled = [who(), picked("latest")];
    await pick("latest", "Maria");

    expect(filled).toEqual([
      { phone: "718-555-0142", customerName: "Maria Lopez", address: HOME },
      ["Maria Lopez"],
    ]);
    expect([who(), picked("latest")]).toEqual([NOBODY, []]);
  });

  it("Given another chip, then the first one's name, address and note go; an address typed by hand stays", async () => {
    customers([mariaRow, sam]);
    await open();
    await pick("latest", "Maria");
    await type("notes", "Gate code 1234");
    await pick("latest", "Sam");
    const second = [who(), shownIn("notes")];

    await type("address", "77 Pine St");
    await pick("latest", "Maria");

    expect(second).toEqual([
      { phone: "718-555-2002", customerName: "Sam Reed", address: "2 Elm St, Brooklyn" },
      "",
    ]);
    expect(who()).toEqual({
      phone: "718-555-0142",
      customerName: "Maria Lopez",
      address: "77 Pine St",
    });
  });

  it("Given a note and an email said before the customer is picked, then they stay", async () => {
    customers([mariaRow]);
    await open();
    await type("notes", "Broken key inside");
    await openMore();
    await type("customerEmail", "new@example.com");

    await pick("latest", "Maria");

    expect([shownIn("notes"), shownIn("customerEmail")]).toEqual([
      "Broken key inside",
      "new@example.com",
    ]);
  });
});

describe("Another customer", () => {
  it("Given a chip pressed on, off and on, then the address is filled in again", async () => {
    customers([mariaRow]);
    await open();

    for (const _ of [1, 2, 3]) await pick("latest", "Maria");

    expect(who()).toEqual({ phone: "718-555-0142", customerName: "Maria Lopez", address: HOME });
  });

  it.each(["", "718-555-01"])(
    "Given a customer, a note, and their number cut to '%s', when another is pressed, then nothing of the first is left",
    async (half) => {
      customers([mariaRow, sam]);
      await open();
      await pick("latest", "Maria");
      await type("notes", "Gate code 1234");
      await type("phone", half);

      await pick("latest", "Sam");

      expect([who(), shownIn("notes")]).toEqual([
        { phone: "718-555-2002", customerName: "Sam Reed", address: "2 Elm St, Brooklyn" },
        "",
      ]);
    },
  );
});

describe("Customers who fit", () => {
  it("Given 4 digits, then who fits shows under the phone, and a press fills them in; given 3, then nothing is asked", async () => {
    customers([], [mariaRow]);
    await open();
    await type("phone", "014");
    await afterTyping();
    const early = searched();

    await type("phone", "0142");
    await afterTyping();
    const shown = matches().map(clean);
    await press(matches()[0]);

    expect(early).toEqual([]);
    expect(searched()).toEqual(["0142"]);
    expect(shown).toEqual(["Maria Lopez 718-555-0142 · 412 7th Ave"]);
    expect(who()).toEqual({ phone: "718-555-0142", customerName: "Maria Lopez", address: HOME });
    expect(matches()).toEqual([]);
  });

  it('Given six who fit a name, then four show and "2 more. Keep typing to find them."; given one letter, then nothing is asked', async () => {
    customers(
      [],
      [1, 2, 3, 4, 5, 6].map((n) => customer(n, `Maria ${n}`)),
    );
    await open();
    await type("customerName", "M");
    await afterTyping();
    const early = searched();

    await type("customerName", "Mari");
    await afterTyping();

    expect(early).toEqual([]);
    expect(matches()).toHaveLength(4);
    expect(text()).toContain("2 more. Keep typing to find them.");
  });

  it("Given a name nobody has, then it says so and asks for their phone", async () => {
    customers([]);
    await open();

    await type("customerName", "Zed");
    await afterTyping();

    expect(text()).toContain("Nobody by that name yet. Add their phone.");
  });

  it("Given an address with a number, then who lives there shows; a press picks them and keeps it", async () => {
    customers([], [mariaRow]);
    await open();

    await type("address", "412 7th");
    await afterTyping();
    await press(matches()[0]);

    expect(who()).toEqual({ phone: "718-555-0142", customerName: "Maria Lopez", address: HOME });
  });

  it("Given a customer found by an address that is not their last, then both show and none is filled in", async () => {
    more[mariaRow.id] = {
      properties: [{ label: "Cabin", address: "9 Lake Rd, Austin" }] as never,
    };
    customers([], [mariaRow]);
    await open();

    await type("address", "9 Lake");
    await afterTyping();
    await press(matches()[0]);

    expect(shownIn("address")).toBe("");
    expect(clean(field("address"))).toContain("9 Lake Rd, Austin");
  });

  it("Given a customer with two addresses, then none is filled in, both show, and a press takes one", async () => {
    more[mariaRow.id] = {
      properties: [
        { label: "Home", address: HOME },
        { label: "Cabin", address: "9 Lake Rd, Austin" },
      ] as never,
    };
    customers([mariaRow]);
    await open();

    await pick("latest", "Maria");
    const before = shownIn("address");
    const asksWhich = input("address")?.placeholder;
    const cabin = [...(field("address")?.querySelectorAll<HTMLElement>("li button") ?? [])];
    await press(cabin.find((one) => clean(one).includes("9 Lake Rd")));

    expect([before, asksWhich]).toEqual(["", "Which one?"]);
    expect(cabin).toHaveLength(2);
    expect(shownIn("address")).toBe("9 Lake Rd, Austin");
  });
});

describe("The button", () => {
  it("Given an address marked Required, when a customer brings theirs, then the mark goes", async () => {
    customers([mariaRow]);
    await open();
    await pressMain();
    const before = [errorOf("phone"), errorOf("address")];

    await pick("latest", "Maria");

    expect(before).toEqual(["Required", "Required"]);
    expect([errorOf("phone"), errorOf("address")]).toEqual(["", ""]);
    expect(errorOf("jobTypeId")).toBe("Required");
  });

  it("Given an empty form, then it names what is missing, in order, and a press goes there and marks it", async () => {
    await open();
    const label = () =>
      clean(
        [...(panel()?.querySelectorAll("button") ?? [])].find((one) => /^Next/.test(clean(one))),
      );
    const first = label();
    await pressMain();
    const at = document.activeElement?.getAttribute("name");
    await type("phone", "718-555-0142");
    const second = label();
    await type("address", "412 7th Ave");

    expect([first, second, label()]).toEqual([
      "Next: who is it?",
      "Next: address",
      "Next: which job?",
    ]);
    expect(at).toBe("phone");
    expect(asked("createJob")).toHaveLength(0);
  });
});
