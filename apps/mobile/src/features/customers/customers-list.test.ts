// Spec: agent-os/specs/2026-12-24-0400-phone-customers-v4 (B507): the way in, the list and its states.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backToFront, leave, open, seen, settle, start } from "../../../test/screen.fake";
import JobsRoute from "../../app/(tabs)/jobs";
import MeRoute from "../../app/(tabs)/me";
import ListRoute from "../../app/customers/index";
import { A, B, bad, fakeApi, good, item, MARIA, NOW, never, OWNER, TOM } from "./fake-customers";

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
vi.mock("../calendar", () => ({ CalendarButton: () => null, calendarRoute: "/calendar" }));
vi.mock("../business-settings", () => ({ BusinessRows: () => null }));
vi.mock("../me", () => ({ MeLinks: () => null }));
vi.mock("../tech-job", () => ({ TakingSwitches: () => null, useTakingSwitches: () => [] }));
vi.mock("../team", () => ({ JoinTeamCard: () => null }));

const { readFileSync } = (
  globalThis as unknown as {
    process: {
      getBuiltinModule(name: "node:fs"): { readFileSync(path: URL, encoding: "utf8"): string };
    };
  }
).process.getBuiltinModule("node:fs");

let api: ReturnType<typeof fakeApi>;
const REFUSED = "You can't see customers here.";
const SEARCH = "Name, phone or address";
const many = (items: unknown[], total: number, nextCursor: string | null = null) =>
  good({ items, total, nextCursor });
const reload = async () => {
  void (seen.client as { refetchQueries(): Promise<void> }).refetchQueries();
  await settle();
};
const held = () =>
  JSON.stringify(
    (seen.client as { getQueryCache(): { getAll(): { state: { data: unknown } }[] } })
      .getQueryCache()
      .getAll()
      .map((query) => query.state.data),
  );

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the way in", () => {
  it("Given `customer.view` in any business, when Me shows, then it has a Customers row that opens the list; without it there is no row", async () => {
    seen.businesses = { [B]: ["job.accept"], [A]: ["customer.view"] };
    const me = await open(MeRoute);

    const rows = me.rows().map((row) => row.title);
    await me.press("Customers");

    expect(rows).toEqual(["Customers"]);
    expect(seen.router.push.mock.calls).toEqual([["/customers"]]);

    await leave();
    seen.businesses = { [A]: ["job.accept"] };
    const tech = await open(MeRoute);
    expect(tech.words()).not.toContain("Customers");
  });

  it("Given Jobs, then it has no Customers button any more", async () => {
    const jobs = await open(JobsRoute);

    const words = jobs.words();

    expect(words).not.toContain("Customers");
  });
});

describe("the list", () => {
  it('Given 214 customers, then the line under the title reads "214 people and businesses"; given 1, "1 customer"', async () => {
    api.routes.searchCustomers = () => many([item()], 214);
    const list = await open(ListRoute);

    const words = list.words();

    expect(words).toContain("214 people and businesses");

    await leave();
    api.routes.searchCustomers = () => many([item()], 1);
    const one = await open(ListRoute);
    expect(one.words()).toContain("1 customer");
  });

  it("Given many customers, then each is its own item of the list, in one card with one title", async () => {
    api.world.customers = [...Array(60).keys()].map((i) =>
      item({ id: `${MARIA.slice(0, -2)}${i + 10}` }),
    );

    const list = await open(ListRoute);

    expect(list.rows()).toHaveLength(60);
    expect(list.listItems()).toBe(60);
    expect(list.words().filter((word) => word === "Today and coming up")).toHaveLength(1);
  });

  // Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354)
  it("Given Customers and Business settings, then they look and work as before on `CardPart`, `PageSection` and the shared `EditPage` (Customers)", async () => {
    api.world.customers = [item(), item({ id: TOM, name: "Tom Becker" })];

    const list = await open(ListRoute);

    const parts = list.parts("CardPart").map(({ title, isFirst, isLast }) => ({
      title,
      isFirst,
      isLast,
    }));
    expect(parts).toEqual([
      { title: "Today and coming up", isFirst: true, isLast: false },
      { title: undefined, isFirst: false, isLast: true },
    ]);
    expect(list.rows().map((row) => row.title)).toEqual(["Maria Lopez", "Tom Becker"]);
  });

  it('Given a last job today, yesterday, on Dec 14 and on Dec 14 of last year, then the lines read "Lockout, today", "Lockout, yesterday", "Lockout, Dec 14" and "Lockout, Dec 14, 2025", in the business time zone', async () => {
    const starts = [
      "2026-12-24T02:00:00.000Z",
      "2026-12-23T03:00:00.000Z",
      "2026-12-15T03:00:00.000Z",
      "2025-12-15T03:00:00.000Z",
    ];
    api.world.customers = starts.map((at, i) =>
      item({ id: `${MARIA.slice(0, -1)}${i}`, lastJob: { start: at, jobType: "Lockout" } }),
    );

    const list = await open(ListRoute);

    expect(list.rows().map((row) => row.line)).toEqual([
      "Lockout, today",
      "Lockout, yesterday",
      "Lockout, Dec 14",
      "Lockout, Dec 14, 2025",
    ]);
  });

  it("Given the business time zone is not read yet, then the line is only the job type; given no last job, then there is no line", async () => {
    api.routes.getBusinessTimeZone = never;
    api.world.customers = [item(), item({ id: TOM, name: "Tom Becker", lastJob: null })];

    const list = await open(ListRoute);

    expect(list.rows().map((row) => row.line)).toEqual(["Lockout", undefined]);
  });

  it('Given a customer with no name, then the title is the phone; the end reads "4 jobs", and nothing for one job', async () => {
    api.world.customers = [item({ name: null }), item({ id: TOM, pastJobCount: 1 })];

    const list = await open(ListRoute);

    expect(list.rows().map(({ title, end }) => [title, end])).toEqual([
      ["555-123-4567", "4 jobs"],
      ["Maria Lopez", undefined],
    ]);
  });

  it("Given a search, then it is asked 250 ms after the last key, with `q` only from 2 characters, in the body and never in a route", async () => {
    const list = await open(ListRoute);
    const before = api.asked("searchCustomers").length;

    await list.type(SEARCH, "r");
    await settle(100);
    await list.type(SEARCH, "ro");
    await settle(249);
    const early = api.asked("searchCustomers").length - before;
    await settle(1);

    expect(early).toBe(0);
    expect(api.asked("searchCustomers").at(-1)).toEqual({
      body: { limit: 25, order: "last_job", q: "ro" },
    });

    await list.type(SEARCH, "r");
    await settle(250);
    const sent = api.asked("searchCustomers").map((input) => input.body?.q);
    expect(sent.filter((q) => q !== undefined)).toEqual(["ro"]);
    expect(seen.router.push).not.toHaveBeenCalled();
    expect(seen.router.navigate).not.toHaveBeenCalled();
    expect(seen.router.replace).not.toHaveBeenCalled();
  });

  it("Given a next page, when the end of the list is reached, then it is asked once with the cursor; a customer on both pages shows once", async () => {
    const tom = item({ id: TOM, name: "Tom Becker" });
    let answer: (value: unknown) => void = () => undefined;
    api.routes.searchCustomers = (input) =>
      input.body?.cursor
        ? new Promise((resolve) => {
            answer = resolve;
          })
        : many([item()], 2, "page-2");
    const list = await open(ListRoute);

    list.scrollToEnd();
    list.scrollToEnd();
    await settle();
    list.scrollToEnd();
    answer(many([item(), tom], 2));
    await settle();

    const cursors = api.asked("searchCustomers").map((input) => input.body?.cursor);
    expect(cursors).toEqual([undefined, "page-2"]);
    expect(list.rows().map((row) => row.title)).toEqual(["Maria Lopez", "Tom Becker"]);
  });

  it("Given a person who sees customers in two businesses, then the list is asked with no `businessId` and shows both, each row's day in its own business's time zone, and a row opens the customer in its own business", async () => {
    seen.businesses = { [A]: OWNER, [B]: OWNER };
    // Dec 23 in both at this moment's start, but "now" is already Dec 24 in Tokyo.
    const lastJob = { start: "2026-12-23T14:00:00.000Z", jobType: "Lockout" };
    api.world.customers = [
      item({ lastJob }),
      item({ id: TOM, businessId: B, name: "Tom Becker", lastJob }),
    ];
    const list = await open(ListRoute);

    const rows = list.rows().map(({ title, line }) => [title, line]);
    await list.press("Tom Becker");

    expect(api.asked("searchCustomers")[0]?.body).toEqual({ limit: 25, order: "last_job" });
    expect(rows).toEqual([
      ["Maria Lopez", "Lockout, today"],
      ["Tom Becker", "Lockout, yesterday"],
    ]);
    expect(seen.router.push).toHaveBeenLastCalledWith({
      pathname: "/customers/[customerId]",
      params: { customerId: TOM, businessId: B },
    });
  });
});

// Spec: agent-os/specs/2026-12-24-0910-customers-last-served (B580, B600)
describe("by who was served last", () => {
  it('Given the customers list, when it is read or searched, then it is asked with `order: "last_job"` on every page, and the card is titled once', async () => {
    const tom = item({ id: TOM, name: "Tom Becker" });
    api.routes.searchCustomers = (input) =>
      input.body?.cursor ? many([tom], 2) : many([item()], 2, "page-2");
    const list = await open(ListRoute);

    list.scrollToEnd();
    await settle();
    const titles = list.parts("CardPart").map((part) => part.title);
    await list.type(SEARCH, "ma");
    await settle(250);
    list.scrollToEnd();
    await settle();

    expect(api.asked("searchCustomers").map((input) => input.body)).toEqual([
      { limit: 25, order: "last_job" },
      { limit: 25, order: "last_job", cursor: "page-2" },
      { limit: 25, order: "last_job", q: "ma" },
      { limit: 25, order: "last_job", q: "ma", cursor: "page-2" },
    ]);
    expect(titles).toEqual(["Today and coming up", undefined]);
  });

  it("Given a refused read of the list, the customer or the jobs, then it is the shared `Refused`, `customers-read.ts` has no copy, and no name stays in memory", () => {
    const source = readFileSync(new URL("./customers-read.ts", import.meta.url), "utf8");

    const fromShared = source.match(/import \{([^}]*)\} from "@jovi\/shared"/)?.[1] ?? "";
    const names = fromShared.split(",").map((name) => name.trim().replace(/^type /, ""));

    expect(names).toEqual(expect.arrayContaining(["Refused", "isRefused", "orRefused"]));
    // The import itself may say `type Refused`.
    expect(source.replace(/import \{[^}]*\} from/g, "")).not.toMatch(
      /(interface|type) Refused\b|(const|function) (isRefused|orRefused)\b/,
    );
  });
});

describe("states of the list", () => {
  it('Given no customer at all, then the page reads "None yet" with no search, and the card has "Your first customer shows here", New job and outline rows; without `job.create` there is no New job', async () => {
    api.world.customers = [];
    const list = await open(ListRoute);

    const words = list.words();

    expect(words).toContain("None yet");
    expect(words).toContain("Your first customer shows here");
    expect(list.field(SEARCH)).toBeUndefined();
    expect(list.has("OutlineRows")).toBe(true);
    await list.press("New job");
    expect(seen.router.navigate).toHaveBeenCalledWith("/new-job");

    await leave();
    seen.businesses = { [A]: ["customer.view"] };
    const viewer = await open(ListRoute);
    expect(viewer.words()).toContain("Your first customer shows here");
    expect(viewer.words()).not.toContain("New job");
  });

  it('Given a search with no match, then "No customers match" shows and the search stays', async () => {
    api.routes.searchCustomers = (input) => (input.body?.q ? many([], 0) : many([item()], 1));
    const list = await open(ListRoute);

    await list.type(SEARCH, "zz");
    await settle(250);

    expect(list.words()).toContain("No customers match");
    expect(list.field(SEARCH)?.value).toBe("zz");
    expect(list.words()).not.toContain("Your first customer shows here");
  });

  it("Given a failed reload of the list or the customer, then the last answer stays with a line", async () => {
    const list = await open(ListRoute);
    const before = list.words();

    api.routes.searchCustomers = () => bad("service_unavailable");
    await reload();

    expect(list.rows().map((row) => row.title)).toEqual(["Maria Lopez"]);
    expect(list.words().filter((word) => !before.includes(word))).not.toEqual([]);
  });

  it.each(["permission_denied", "not_found", "no_business"])(
    "Given the list or the customer is read again and refused (403, 404 or `no_business`), then nothing that was read stays, also when the next read gets no answer (the list, %s)",
    async (code) => {
      const list = await open(ListRoute);

      api.routes.searchCustomers = () => bad(code);
      await reload();
      const refused = list.text();
      api.routes.searchCustomers = () => bad("service_unavailable");
      await reload();

      expect(refused).toContain(REFUSED);
      expect(refused).not.toContain("Maria Lopez");
      expect(list.text()).not.toContain("Maria Lopez");
    },
  );

  it("Given a later page of customers or jobs is refused, then the pages before it go too (customers)", async () => {
    api.routes.searchCustomers = (input) =>
      input.body?.cursor ? bad("permission_denied") : many([item()], 2, "page-2");
    const list = await open(ListRoute);

    list.scrollToEnd();
    await settle();

    expect(list.text()).not.toContain("Maria Lopez");
    expect(list.words()).toContain(REFUSED);
    expect(held()).not.toContain("Maria Lopez");
  });

  it.each(["screen", "app"] as const)(
    "Given the screen or the app comes back to the front, then it is read again; answers leave memory with the screen (the list, %s)",
    async (what) => {
      await open(ListRoute);
      const before = api.asked("searchCustomers").length;

      await backToFront(what);
      const again = api.asked("searchCustomers").length - before;
      await leave();

      expect(again).toBe(1);
      expect(held()).not.toContain("Maria Lopez");
    },
  );
});

describe("permissions of the list", () => {
  it("Given no `customer.view` anywhere, when the list's address is opened, then nothing is asked and it says \"You can't see customers here.\"; the same for a customer of a business without it", async () => {
    seen.businesses = { [A]: ["job.create"] };

    const list = await open(ListRoute);

    expect(api.calls).toEqual([]);
    expect(list.words()).toContain(REFUSED);
  });
});
