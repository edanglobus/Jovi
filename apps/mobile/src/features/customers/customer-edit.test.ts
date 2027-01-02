// Spec: agent-os/specs/2026-12-24-0400-phone-customers-v4 (B507): the Edit sheet, at its own route.
import type { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, seen, settle, start } from "../../../test/screen.fake";
import CustomerRoute from "../../app/customers/[customerId]";
import ListRoute from "../../app/customers/index";
import { A, B, bad, card, fakeApi, good, MARIA, NOW, never, OWNER } from "./fake-customers";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
// Its doors bring screens, which don't load in node.
vi.mock("./components/NewCustomer", () => ({ NewCustomer: () => null }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../search", async () => (await import("../../../test/screen.fake")).search());
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../brand", () => ({ Mascot: "Mascot" }));

// The app has no @types/node, so type just the fs call we use.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as { existsSync(path: URL): boolean };

let api: ReturnType<typeof fakeApi>;
const ids = { customerId: MARIA, businessId: A };
const openPage = () => open(CustomerRoute, ids);
const openSheet = async (businessId = A) => {
  const path = "../../app/customers/edit/[customerId].tsx";
  if (!fs.existsSync(new URL(path, import.meta.url))) {
    throw new Error("there is no route app/customers/edit/[customerId] yet");
  }
  const route = (await import(/* @vite-ignore */ path)) as { default: unknown };
  return open(route.default, { customerId: MARIA, businessId });
};
type Sheet = Awaited<ReturnType<typeof openSheet>>;
const sent = () => api.asked("editCustomer");
const closed = () => seen.router.back.mock.calls.length + seen.router.dismiss.mock.calls.length;
const errors = (sheet: Sheet) =>
  ["Name", "Phone", "Email", "Address"].filter((label) => sheet.field(label)?.error);
/** Every word and field value of the sheet. */
const everything = (sheet: Sheet) =>
  [
    ...sheet.words(),
    ...["Name", "Phone", "Email", "Address"].map((label) => sheet.field(label)?.value ?? ""),
  ].join(" | ");

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("edit", () => {
  it("Given one changed field, when Save is pressed, then only that field and the business are sent; given none, then nothing is sent and the sheet closes", async () => {
    const sheet = await openSheet();

    await sheet.type("Name", "Maria Diaz");
    await sheet.press("Save");

    expect(sent()).toEqual([
      { params: { customerId: MARIA }, body: { businessId: A, name: "Maria Diaz" } },
    ]);

    await leave();
    seen.router.back.mockClear();
    seen.router.dismiss.mockClear();
    api.calls.length = 0;
    const untouched = await openSheet();
    await untouched.press("Save");
    expect(sent()).toEqual([]);
    expect(closed()).toBe(1);
  });

  it("Given the phone typed another way or the email in capitals, then it counts as not changed", async () => {
    const sheet = await openSheet();

    await sheet.type("Phone", "555.123.4567");
    await sheet.type("Email", "  MARIA@Example.COM ");
    await sheet.press("Save");

    expect(sent()).toEqual([]);
    expect(closed()).toBe(1);
  });

  it("Given an emptied name, email or address, then `null` is sent; given an emptied or wrong phone or a wrong email, then nothing is sent and the problem is beside its field", async () => {
    const sheet = await openSheet();

    await sheet.type("Name", "");
    await sheet.type("Email", "");
    await sheet.type("Address", "  ");
    await sheet.press("Save");

    expect(sent().map((input) => input.body)).toEqual([
      { businessId: A, name: null, email: null, lastAddress: null },
    ]);

    for (const [label, typed] of [
      ["Phone", ""],
      ["Phone", "123"],
      ["Email", "maria@"],
    ] as const) {
      await leave();
      api = fakeApi();
      const wrong = await openSheet();
      await wrong.type(label, typed);
      await wrong.press("Save");
      expect(sent()).toEqual([]);
      expect(errors(wrong)).toEqual([label]);
    }
  });

  it("Given Edit, when a change is saved, then the page shows it, and the list and the other screens read again", async () => {
    await open(ListRoute);
    const page = await openPage();
    const sheet = await openSheet();
    const client = seen.client as {
      setQueryData(key: unknown[], data: unknown): void;
      getQueryState(key: unknown[]): { isInvalidated: boolean } | undefined;
    };
    const others = [["jobsSearch"], ["calendar"], ["board", A]];
    for (const key of others) client.setQueryData(key, {});
    const listAsks = api.asked("searchCustomers").length;
    // The next read of the customer never answers: the page has the edit's own answer.
    api.routes.getCustomer = never;

    await sheet.type("Name", "Maria Diaz");
    await sheet.press("Save");

    expect(closed()).toBe(1);
    expect(page.words()).toContain("Maria Diaz");
    expect(api.asked("searchCustomers").length).toBeGreaterThan(listAsks);
    expect(others.map((key) => client.getQueryState(key)?.isInvalidated ?? true)).toEqual([
      true,
      true,
      true,
    ]);
  });

  it('Given `customer_phone_taken`, then "Another customer has this phone" shows beside Phone, the sheet stays with what was typed, and changing the phone clears it', async () => {
    api.routes.editCustomer = () => bad("customer_phone_taken");
    const sheet = await openSheet();

    await sheet.type("Name", "Maria Diaz");
    await sheet.type("Phone", "555-999-0000");
    await sheet.press("Save");

    expect(sheet.field("Phone")?.error).toBe("Another customer has this phone");
    expect(sheet.field("Name")?.value).toBe("Maria Diaz");
    expect(sheet.field("Phone")?.value).toBe("555-999-0000");
    expect(closed()).toBe(0);
    await sheet.type("Phone", "555-999-0001");
    expect(sheet.field("Phone")?.error).toBeFalsy();
  });

  it.each(["service_unavailable", "internal_error"])(
    "Given no connection or another failure, then a line says so, what was typed stays, and Save sends again (%s)",
    async (code) => {
      api.routes.editCustomer = () => bad(code);
      const sheet = await openSheet();
      await sheet.type("Name", "Maria Diaz");
      const before = sheet.words();

      await sheet.press("Save");
      const added = sheet.words().filter((word) => !before.includes(word) && word !== "Maria Diaz");
      await sheet.press("Save");

      expect(added).not.toEqual([]);
      expect(sheet.field("Name")?.value).toBe("Maria Diaz");
      expect(sent()).toHaveLength(2);
      expect(closed()).toBe(0);
    },
  );

  it("Given a save with no clear answer, when the old value is put back and Save is pressed, then it is sent, as the first may have been saved", async () => {
    const saveChange = api.routes.editCustomer as (input: object) => unknown;
    api.routes.editCustomer = () => bad("service_unavailable");
    const sheet = await openSheet();
    await sheet.type("Name", "Maria Diaz");
    await sheet.press("Save");
    api.routes.editCustomer = saveChange;

    await sheet.type("Name", "Maria Lopez");
    await sheet.press("Save");

    expect(sent().map((input) => input.body)).toEqual([
      { businessId: A, name: "Maria Diaz" },
      { businessId: A, name: "Maria Lopez" },
    ]);
    expect(closed()).toBe(1);
  });

  it("Given a save the API surely refused, when the old value is put back and Save is pressed, then nothing more is sent and the sheet closes", async () => {
    api.routes.editCustomer = () => ({ ...bad("rate_limited"), status: 429 });
    const sheet = await openSheet();
    await sheet.type("Name", "Maria Diaz");
    await sheet.press("Save");

    await sheet.type("Name", "Maria Lopez");
    await sheet.press("Save");

    expect(sent()).toHaveLength(1);
    expect(closed()).toBe(1);
  });

  it.each(["closed", "signed out"])(
    "Given the sheet is %s before the answer of a save, then the customer is not put back into memory",
    async (how) => {
      let answer: (value: unknown) => void = () => undefined;
      api.routes.editCustomer = () =>
        new Promise((resolve) => {
          answer = resolve;
        });
      const sheet = await openSheet();
      await sheet.type("Name", "Maria Diaz");
      await sheet.press("Save");

      if (how === "closed") await leave();
      else {
        seen.signedIn = false;
        await settle(1);
      }
      // Every change is seen: an answer nobody watches leaves memory a moment later.
      const held: unknown[] = [];
      const cache = (seen.client as QueryClient).getQueryCache();
      const stop = cache.subscribe(({ query }) => held.push(query.state.data));
      answer(good({ customer: card({ name: "Maria Diaz" }) }));
      await settle();
      stop();

      expect(sent()).toHaveLength(1);
      expect(JSON.stringify(held)).not.toContain("Maria");
    },
  );

  it("Given Save is pressed twice, then one edit is sent", async () => {
    api.routes.editCustomer = never;
    const sheet = await openSheet();
    await sheet.type("Name", "Maria Diaz");

    await sheet.press("Save");
    await sheet.press("Save");

    expect(sent()).toHaveLength(1);
  });

  it("Given the sheet is open, when the customer is read again behind it, then what was typed stays", async () => {
    const sheet = await openSheet();
    await sheet.type("Name", "Maria Diaz");
    const reads = api.asked("getCustomer").length;
    api.world.customer = card({ name: "Someone Else", lastAddress: "9 Elm St" });

    void (seen.client as { refetchQueries(): Promise<void> }).refetchQueries();
    await settle();

    expect(api.asked("getCustomer").length).toBeGreaterThan(reads);
    expect(sheet.field("Name")?.value).toBe("Maria Diaz");
  });

  it("Given the edit route, then it has only the two ids, and no name, phone or email is put in a route, storage or a log", async () => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => undefined),
    );
    const page = await openPage();

    await page.press("Edit");
    const pushed = seen.router.push.mock.calls.at(-1);
    const sheet = await openSheet();
    await sheet.type("Name", "Maria Diaz");
    await sheet.press("Save");

    expect(pushed).toEqual([{ pathname: "/customers/edit/[customerId]", params: ids }]);
    const out = JSON.stringify([
      ...[seen.router.push, seen.router.navigate, seen.router.replace].map((spy) => spy.mock.calls),
      ...Object.values(seen.storage).map((spy) => spy.mock.calls),
      ...logs.map((spy) => spy.mock.calls),
    ]);
    expect(out).not.toMatch(/Maria|5551234567|123-4567|example\.com/);
  });
});

// Spec: agent-os/specs/2026-12-25-2300-clients-companies-properties (B620)
describe("company and properties", () => {
  const OAK = { label: "Oak building", address: "12 Oak St" };

  it("Given a company and a new property, when Save is pressed, then both are sent", async () => {
    const sheet = await openSheet();

    await sheet.type("Company", "Lopez Homes");
    await sheet.press("Add a property");
    await sheet.type("Property 1 name", "Oak building");
    await sheet.type("Property 1 address", "12 Oak St");
    await sheet.press("Save");

    expect(sent().map((input) => input.body)).toEqual([
      { businessId: A, company: "Lopez Homes", properties: [OAK] },
    ]);
    expect(closed()).toBe(1);
  });

  it("Given a property with a name and no address, then nothing is sent and its address says so", async () => {
    const sheet = await openSheet();

    await sheet.press("Add a property");
    await sheet.type("Property 1 name", "Oak building");
    await sheet.press("Save");

    expect(sent()).toEqual([]);
    expect(sheet.field("Property 1 address")?.error).toBe("Enter this property's address.");
  });

  it("Given a saved property, when it is removed, then the list is sent without it; the customer page shows the company and each property", async () => {
    api.world.customer = card({ company: "Lopez Homes", properties: [OAK] });
    const page = await openPage();
    expect(page.words()).toEqual(
      expect.arrayContaining(["Company", "Lopez Homes", "Oak building", "12 Oak St"]),
    );
    const sheet = await openSheet();

    await sheet.press("Remove property 1");
    await sheet.press("Save");

    expect(sent().map((input) => input.body)).toEqual([{ businessId: A, properties: [] }]);
  });
});

describe("permissions of Edit", () => {
  it("Given `customer.edit` in business A only, then a customer of A has Edit and one of B has none, and B's edit address asks nothing", async () => {
    seen.businesses = { [A]: OWNER, [B]: ["customer.view"] };
    const ofA = await openPage();

    expect(ofA.canPress("Edit")).toBe(true);

    await leave();
    api.world.customer = card({ businessId: B });
    const ofB = await open(CustomerRoute, { customerId: MARIA, businessId: B });
    expect(ofB.words()).toContain("Maria Lopez");
    expect(ofB.canPress("Edit")).toBe(false);

    await leave();
    api.calls.length = 0;
    const sheet = await openSheet(B);
    expect(api.asked("getCustomer", "editCustomer")).toEqual([]);
    expect(sheet.field("Name")).toBeUndefined();
  });

  it.each(["permission_denied", "not_found"])(
    "Given an edit is refused (403 or 404), then the sheet says so with no name, phone or email, and the page behind is read again (%s)",
    async (code) => {
      await openPage();
      const sheet = await openSheet();
      api.routes.editCustomer = () => bad(code);
      await sheet.type("Name", "Maria Diaz");
      const reads = api.asked("getCustomer").length;

      const before = sheet.words();
      await sheet.press("Save");
      const added = sheet.words().filter((word) => !before.includes(word));

      expect(added).not.toEqual([]);
      expect(everything(sheet)).not.toMatch(/Maria|123-4567|5551234567|example\.com/);
      expect(api.asked("getCustomer").length).toBeGreaterThan(reads);
    },
  );
});
