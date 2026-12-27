// Spec: agent-os/specs/2026-12-23-1931-web-customers-team-v4 (B348): Customers, and its line of
// Permissions. The whole page in the shell; the API is a fake (test/people-api.fake.ts). Now is
// 2:10 PM, Tuesday Dec 22 2026, Chicago. Design: design/v4/side-panel/web-customer.png.
// Assumed markup: `DataTable` of @jovi/ui/web, a row's open button has `data-row-open`.
// The words of the empty, error, offline and gone states: pages/customers-page.dom.test.tsx.
import type { CustomerListItem } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  B,
  button,
  failed,
  host,
  inDialog,
  lines,
  ok,
  sentTo,
  setWindowWidth,
  shown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import {
  calm,
  cardOf,
  cellsOf,
  EVERY,
  headersOf,
  isMarked,
  openerOf,
  openPage,
  pageRow,
  panels,
  press,
  pressFocused,
  pressRow,
  searchFor,
  setBusinesses,
  setUp,
  tableOf,
  tearDown,
  title,
  url,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(setUp);
afterEach(tearDown);

const SEARCH = "Search name, company, phone or address";
const MORE = "Show more customers";

let next = 0;
const maria = (parts: Partial<CustomerListItem> = {}): CustomerListItem => {
  next += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`,
    businessId: A,
    name: "Maria Gonzalez-Whitfield",
    company: null,
    phone: "+17185550142",
    pastJobCount: 6,
    spentCents: 124_000,
    lastAddress: "412 7th Ave",
    lastJob: { start: "2026-12-11T16:00:00.000Z", jobType: "Lockout" },
    ...parts,
  };
};
const people = (count: number, from = 1) =>
  Array.from({ length: count }, (_, i) => maria({ name: `Person ${from + i}.` }));

/** The list answers these, all on one page. */
const answerWith = (...items: CustomerListItem[]) => {
  api.answers.searchCustomers = () => ok({ items, nextCursor: null, total: items.length });
};
/** 40 people: 25 with cursor "c2", then `more` (the last 15 unless given). */
function answerForty(more?: () => unknown) {
  const [first, last] = [people(25), people(15, 26)];
  api.answers.searchCustomers = ({ body }) =>
    body?.cursor === "c2"
      ? (more?.() ?? ok({ items: last, nextCursor: null, total: 40 }))
      : ok({ items: first, nextCursor: "c2", total: 40 });
}
/** The body of every ask for customers, in order. */
const asks = () => sentTo("searchCustomers").map(({ input }) => input.body ?? {});
const names = () => [...host.querySelectorAll("tbody tr")].map((row) => cellsOf(row)[0]?.[0] ?? "");
const leaf = (row: Element, text: string) =>
  [...row.querySelectorAll<HTMLElement>("*")].filter((one) => words(one) === text).at(-1);

describe("web Customers v4 rows", () => {
  it('Given the page, then the title is "Customers" and the line under it "Everyone you have worked for."', async () => {
    await openPage("/customers");

    expect(words(host.querySelector("h1"))).toBe("Customers");
    expect(lines(host)).toContain("Everyone you have worked for.");
  });

  // Spec: agent-os/specs/2026-12-27-0140-web-getting-around.
  it("Given a customer open beside the table, then Jobs and Spent leave a narrow table; with none open every column stays", async () => {
    answerWith(maria());
    await openPage("/customers");
    const leaving = () =>
      [...(tableOf("Customer")?.querySelectorAll("th") ?? [])]
        .filter((one) => /@max-\S*:hidden/.test(one.className))
        .map(words);
    const alone = leaving();

    await pressRow("Maria");

    expect(alone).toEqual([]);
    expect(leaving()).toEqual(["Jobs", "Spent"]);
  });

  it('Given Maria Gonzalez-Whitfield (412 7th Ave, last job Dec 11 Lockout, 6 jobs, 124000 cents), then her row reads the name over the address, "Dec 11" over "Lockout", "6" and "$1,240.00"', async () => {
    answerWith(maria());

    await openPage("/customers");

    expect(headersOf(tableOf("Customer"))).toEqual(["Customer", "Last job", "Jobs", "Spent"]);
    expect(cellsOf(pageRow("Maria"))).toEqual([
      ["Maria Gonzalez-Whitfield", "412 7th Ave"],
      ["Dec 11", "Lockout"],
      ["6"],
      ["$1,240.00"],
    ]);
  });

  it('Given a last job that starts today in the business time zone, then the row reads "Today" over the job type, also when it is another day in the browser or in UTC', async () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    // 9:30 PM in Chicago is Dec 23 in UTC and Tokyo; 11:30 PM on Dec 21 is Dec 22 there.
    answerWith(
      maria({ name: "Tonight", lastJob: { start: "2026-12-23T03:30:00.000Z", jobType: "Rekey" } }),
      maria({ name: "Before", lastJob: { start: "2026-12-22T05:30:00.000Z", jobType: "Rekey" } }),
    );

    await openPage("/customers");

    expect(cellsOf(pageRow("Tonight"))[1]).toEqual(["Today", "Rekey"]);
    expect(cellsOf(pageRow("Before"))[1]).toEqual(["Dec 21", "Rekey"]);
  });

  it('Given a customer with no name, then the phone stands in the name\'s place; with no address, then there is one line; with no last job, then Last job reads "—"', async () => {
    answerWith(
      maria({ name: null }),
      maria({
        name: "New Caller",
        lastAddress: null,
        lastJob: null,
        pastJobCount: 0,
        spentCents: 0,
      }),
    );

    await openPage("/customers");

    expect(cellsOf(pageRow("718-555-0142"))[0]).toEqual(["718-555-0142", "412 7th Ave"]);
    expect(cellsOf(pageRow("New Caller"))).toEqual([["New Caller"], ["—"], ["0"], ["$0.00"]]);
  });

  it('Given a long name or address, then it stays on one line cut with "…" and the whole text is in its title', async () => {
    const name = "Lakeshore Property Management Group of Greater Chicago LLC";
    const lastAddress = "2100 North Lake Shore Drive, Building 4, Chicago, IL 60614";
    answerWith(maria({ name, lastAddress }));

    await openPage("/customers");

    const row = pageRow("Lakeshore");
    const cut = [name, lastAddress].map((text) => leaf(row, text));
    expect(cellsOf(row)[0]).toEqual([name, lastAddress]);
    expect(cut.map((one) => one?.title)).toEqual([name, lastAddress]);
    expect(cut.map((one) => one?.classList.contains("truncate"))).toEqual([true, true]);
  });

  it('Given 899 px, then each customer is a card with name, address, spent, "Dec 11 · Lockout · 6 jobs", and opens the same panel', async () => {
    setWindowWidth(899);
    answerWith(maria(), maria({ name: "New Caller", lastJob: null, pastJobCount: 1 }));
    await openPage("/customers");
    const table = host.querySelector("table");
    const card = lines(cardOf("Maria"));
    const noJob = lines(cardOf("New Caller"));

    await press(openerOf(cardOf("Maria")));

    expect(table).toBeNull();
    expect(card).toEqual([
      "Maria Gonzalez-Whitfield",
      "412 7th Ave",
      "$1,240.00",
      "Dec 11 · Lockout · 6 jobs",
    ]);
    expect(noJob.at(-1)).toBe("1 job");
    expect(title()).toBe("Maria Gonzalez-Whitfield");
  });
});

describe("web Customers v4 search and pages", () => {
  it('Given the search box, then it reads "Search name, company, phone or address", and asks as before: `q` from 2 characters, 250 ms after the last key, in the POST body and never in the URL', async () => {
    const withText = () => asks().filter((body) => "q" in body);
    await openPage("/customers");
    await searchFor(SEARCH, "M");
    const one = withText().length;
    await searchFor(SEARCH, "Ma", 200);
    await searchFor(SEARCH, "Mar", 240);
    const early = withText().length;

    await wait(20);

    expect(one).toBe(0);
    expect(early).toBe(0);
    expect(withText().map((body) => body.q)).toEqual(["Mar"]);
    expect(sentTo("searchCustomers").at(-1)?.method).toBe("post");
    expect(url()).toBe("/customers");
  });

  it("Given customers of an import, whose last job was years ago, when the page opens, then it asks for the last served first, on every page and in a search", async () => {
    answerForty();
    await openPage("/customers");
    await press(button(MORE));
    await searchFor(SEARCH, "Mar", 260);

    expect(asks().length).toBeGreaterThan(2);
    expect(asks().map((body) => body.order)).toEqual(asks().map(() => "last_job"));
  });

  it('Given 25 customers of 40, then the footer reads "25 of 40 customers" with Show more customers; when pressed, then it asks once with `nextCursor`, the rows join under the held ones, and it reads "40 of 40 customers" with no button', async () => {
    answerForty();
    await openPage("/customers");
    const footer = lines(host).includes("25 of 40 customers");
    const before = asks().length;

    await press(button(MORE));

    expect(footer).toBe(true);
    expect(
      asks()
        .slice(before)
        .map((body) => body.cursor),
    ).toEqual(["c2"]);
    expect(names()).toEqual(Array.from({ length: 40 }, (_, i) => `Person ${i + 1}.`));
    expect(lines(host)).toContain("40 of 40 customers");
    expect(button(MORE)).toBeUndefined();
  });

  it("Given a customer is open, when more customers load, then the panel stays open", async () => {
    answerForty();
    await openPage("/customers");
    await pressRow("Person 3.");

    await press(button(MORE));

    expect(names()).toHaveLength(40);
    expect(title()).toBe("Person 3.");
    expect(isMarked(pageRow("Person 3."))).toBe(true);
  });

  it('Given more customers fail to load, then the held rows stay under "Couldn\'t refresh", and Try again asks for the same page', async () => {
    let isDown = true;
    answerForty(() => (isDown ? failed("internal") : undefined));
    await openPage("/customers");
    await press(button(MORE));
    const held = names().length;
    const text = shown();
    isDown = false;

    await press(button("Try again"));

    expect(held).toBe(25);
    expect(text.indexOf("Couldn't refresh")).toBeGreaterThan(-1);
    expect(text.indexOf("Couldn't refresh")).toBeLessThan(text.indexOf("Person 1."));
    expect(asks().at(-1)?.cursor).toBe("c2");
    expect(names()).toHaveLength(40);
    expect(shown()).not.toContain("Couldn't refresh");
  });

  it.each(["permission_denied", "not_found"])(
    "Given more customers fail to load with 403 or 404, then no held customer shows: %s",
    async (code) => {
      answerForty(() => failed(code));
      await openPage("/customers");
      await pressRow("Person 3.");

      await press(button(MORE));

      expect(asks().at(-1)?.cursor).toBe("c2");
      expect(shown()).not.toContain("Person");
      expect(shown()).not.toContain("$1,240.00");
      expect(panels()).toEqual([]);
    },
  );

  it("Given more were loaded, when the search text changes, then page one is asked with no cursor and the panel closes", async () => {
    answerForty();
    await openPage("/customers");
    await press(button(MORE));
    await pressRow("Person 30.");
    const before = { open: title(), asked: asks().length };

    await searchFor(SEARCH, "Person");
    await calm();

    expect(before.open).toBe("Person 30.");
    const after = asks().slice(before.asked);
    expect(after.map(({ q, cursor }) => ({ q, cursor }))).toEqual([
      { q: "Person", cursor: undefined },
    ]);
    expect(panels()).toEqual([]);
    expect(names()).toHaveLength(25);
  });

  it("Given a customer is on two loaded pages, then they show once", async () => {
    // A new job moved Ana down a page between the two asks.
    const [ana, bo, cy] = [maria({ name: "Ana" }), maria({ name: "Bo" }), maria({ name: "Cy" })];
    api.answers.searchCustomers = ({ body }) =>
      body?.cursor === "c2"
        ? ok({ items: [ana, cy], nextCursor: null, total: 3 })
        : ok({ items: [bo, ana], nextCursor: "c2", total: 3 });
    await openPage("/customers");

    await press(button(MORE));

    expect(names()).toEqual(["Bo", "Ana", "Cy"]);
  });

  it('Given a customer on two loaded pages left 3 of 4 with no next page, then the footer reads "3 of 3 customers"', async () => {
    const [ana, bo, cy] = [maria({ name: "Ana" }), maria({ name: "Bo" }), maria({ name: "Cy" })];
    api.answers.searchCustomers = ({ body }) =>
      body?.cursor === "c2"
        ? ok({ items: [ana, cy], nextCursor: null, total: 4 })
        : ok({ items: [bo, ana], nextCursor: "c2", total: 4 });
    await openPage("/customers");
    const before = lines(host).includes("2 of 4 customers");

    await press(button(MORE));

    expect(before).toBe(true);
    expect(lines(host)).toContain("3 of 3 customers");
  });

  it("Given a click on a row, or Enter on its open button, then the customer's panel opens and the row is marked; when it closes, then the focus is back on that row's open button", async () => {
    answerWith(maria(), maria({ name: "Tom Becker" }));
    const seen = [];
    for (const openIt of [
      () => pressRow("Tom Becker"),
      () => pressFocused(openerOf(pageRow("Tom Becker"))),
    ]) {
      await openPage("/customers");
      await openIt();
      const opened = {
        title: title(),
        marked: isMarked(pageRow("Tom Becker")),
        other: isMarked(pageRow("Maria")),
      };
      await press(inDialog("Close"));
      const opener = openerOf(pageRow("Tom Becker"));
      seen.push({
        ...opened,
        closed: panels().length === 0,
        focused: opener !== null && document.activeElement === opener,
      });
    }

    const right = { title: "Tom Becker", marked: true, other: false, closed: true, focused: true };
    expect(seen).toEqual([right, right]);
  });
});

describe("web Customers v4 permissions", () => {
  it("Given the page changes from business A to B, then no customer, search text, cursor or amount of A shows or is asked for B", async () => {
    answerForty();
    const ofA = api.answers.searchCustomers;
    api.answers.searchCustomers = (input) =>
      input.body?.businessId === A
        ? ofA?.(input)
        : ok({
            items: [maria({ businessId: B, name: "Paula", spentCents: 0 })],
            nextCursor: null,
            total: 1,
          });
    await openPage("/customers");
    await searchFor(SEARCH, "Person");
    await calm();
    await press(button(MORE));
    await pressRow("Person 30.");

    await setBusinesses({ [B]: EVERY });

    const ofB = asks().filter((body) => body.businessId === B);
    expect(ofB.length).toBeGreaterThan(0);
    expect(ofB.filter((body) => "q" in body || "cursor" in body)).toEqual([]);
    expect(names()).toEqual(["Paula"]);
    expect(shown()).not.toContain("Person");
    expect(shown()).not.toContain("$1,240.00");
    expect(host.querySelector<HTMLInputElement>("input[placeholder^='Search']")?.value).toBe("");
    expect(panels()).toEqual([]);
  });
});
