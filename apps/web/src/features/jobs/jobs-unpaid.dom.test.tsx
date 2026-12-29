// Spec: agent-os/specs/2026-12-24-0141-unpaid-in-job-lists (B373), "Web: the table". The order of the
// views and the strip of the design's jobs are in jobs-filters.dom.test.tsx and jobs-table.dom.test.tsx.
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago. Design: design/v4/jobs-table.png.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  button,
  CARLOS_PHONE,
  canceledJob,
  cell,
  doneJob,
  filterBy,
  host,
  job,
  lastAsk,
  linda,
  lines,
  named,
  open,
  openFresh,
  openOnce,
  page,
  pickedView,
  press,
  rowOf,
  rows,
  search,
  setUp,
  setWindowWidth,
  shown,
  tearDown,
  unpaidGrace,
  unpaidInvoice,
  view,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

type Row = ReturnType<typeof job>;

const PLAIN = { businessId: A, limit: 25, withUnpaid: true };
/** The smallest element that says exactly this. */
const leaf = (scope: Element, text: string) =>
  [...scope.querySelectorAll<HTMLElement>("*")].filter((one) => words(one) === text).at(-1);
const isAmber = (one: Element | undefined) =>
  one?.closest('[class*="text-status-warning"]') != null;
const actionOf = (row: Element) => row.querySelector("td:last-child")?.querySelector("button, a");

/** Opens the page with only this job and gives its table row. */
async function showRow(one: Row) {
  api.table = () => page([one]);
  await openFresh(<JobsPage />);
  const [row] = rows();
  if (!row) throw new Error("No job row");
  return row;
}

beforeAll(() => openOnce(<JobsPage />));
beforeEach(setUp);
afterEach(tearDown);

describe("web Jobs unpaid: asks and views", () => {
  it("Given the Jobs page, when it reads the table, then every ask has `withUnpaid: true`", async () => {
    api.table = (body) => page([job()], { nextCursor: body.cursor ? null : "c2" });
    await open(<JobsPage />);

    for (const name of ["Needs you", "In progress", "Canceled", "All jobs"]) {
      await press(view(name));
    }
    await press(button("Show older jobs"));
    await search("Belmont");
    await filterBy("Done", "Cash");

    expect(api.asked.length).toBeGreaterThan(7);
    expect(api.asked.some((body) => body.cursor === "c2")).toBe(true);
    expect(api.asked.filter((body) => body.withUnpaid !== true)).toEqual([]);
  });

  it("Given Unpaid is picked, then the ask has `unpaid: true` and no `statuses`; a Status choice drops the view", async () => {
    await open(<JobsPage />);

    await press(view("Not paid"));
    const unpaid = { ask: lastAsk(), picked: pickedView() };
    await filterBy("Done");

    expect(unpaid).toEqual({ ask: { ...PLAIN, unpaid: true }, picked: ["Not paid"] });
    expect(lastAsk()).toEqual({ ...PLAIN, statuses: ["done"] });
    expect(pickedView()).toEqual([]);
  });

  it('Given the Unpaid view with no job, then it says "Everyone has paid" and offers Clear filters', async () => {
    api.table = (body) => (body.unpaid ? page([], { allJobs: 8 }) : page([job()]));
    await open(<JobsPage />);

    await press(view("Not paid"));
    const empty = shown();
    await press(button("Clear filters"));

    expect(empty).toContain("Everyone has paid");
    expect(empty).toContain("Jobs a customer still has to pay for show here.");
    expect(pickedView()).toEqual(["All jobs"]);
    expect(lastAsk()).toEqual(PLAIN);
    expect(shown()).not.toContain("Everyone has paid");
  });

  it("Given the Unpaid view with a search that finds nothing, then it says that no job matches, not that nobody owes", async () => {
    api.table = (body) => (body.q ? page([], { allJobs: 8 }) : page([unpaidGrace()]));
    await open(<JobsPage />);
    await press(view("Not paid"));

    await search("Belmont");

    expect(shown()).toContain("No jobs match these filters");
    expect(shown()).not.toContain("Everyone has paid");
  });
});

describe("web Jobs unpaid: strip and rows", () => {
  it("Given the strip, then Unpaid is amber, and plain at $0.00", async () => {
    const unpaidCell = () =>
      [...host.querySelectorAll("dl > div")].find((one) => lines(one)[0] === "Not paid");
    const look = async (row: Row) => {
      await showRow(row);
      const amount = unpaidCell()?.querySelector("dd") ?? undefined;
      return { said: words(amount), amber: isAmber(amount) };
    };

    const owed = await look(unpaidGrace());
    const nothing = await look(doneJob());

    expect(owed).toEqual({ said: "$95.00", amber: true });
    expect(nothing).toEqual({ said: "$0.00", amber: false });
  });

  it('Given a window under 900 px with nothing unpaid, then the line is "8 jobs · $835 paid"', async () => {
    const totals = { jobs: 8, totalCents: 83_500, paidCents: 83_500, unpaidCents: 0 };
    setWindowWidth(899);
    api.table = () => page([doneJob()], { totals });

    await open(<JobsPage />);

    expect(lines(host)).toContain("8 jobs · $835 paid");
    // The control: with some unpaid the same line goes on.
    api.table = () => page([unpaidGrace()], { totals: { ...totals, unpaidCents: 9_500 } });
    await openFresh(<JobsPage />);
    expect(lines(host)).toContain("8 jobs · $835 paid · $95 not paid");
  });

  it('Given a row with an unpaid invoice, then its amount is the invoice\'s total over an amber "Not paid"; also on an open and a canceled job', async () => {
    // $102.84 with tax: neither the job's amount nor its quote.
    const owes = { unpaidInvoice: unpaidInvoice(10_284) };

    for (const one of [unpaidGrace(owes), job(owes), canceledJob(owes)]) {
      const row = await showRow(one);

      expect(cell(row, "amount"), one.status).toEqual(["$102.84", "Not paid"]);
      expect(isAmber(leaf(row, "Not paid")), one.status).toBe(true);
    }
    setWindowWidth(899);
    await openFresh(<JobsPage />);
    expect(lines(rowOf("Tom Becker"))).toEqual(expect.arrayContaining(["$102.84", "Not paid"]));
  });

  it('Given a done job that is not unpaid, then it says "Paid" as today', async () => {
    const paid = cell(await showRow(doneJob()), "amount");
    const unpaid = cell(await showRow(doneJob({ unpaidInvoice: unpaidInvoice() })), "amount");

    expect(paid).toEqual(["$240.00", "Paid"]);
    expect(unpaid).toEqual(["$95.00", "Not paid"]);
  });
});

describe("web Jobs unpaid: the row's button", () => {
  it('Given an unpaid done job, then its button is "Mark paid", named "Mark paid for Grace Kim", in the table and on the card', async () => {
    const inTable = named(await showRow(unpaidGrace()), "Mark paid for Grace Kim");
    const said = words(inTable);
    setWindowWidth(899);
    await openFresh(<JobsPage />);

    const onCard = named(rowOf("Grace Kim"), "Mark paid for Grace Kim");

    expect(said).toBe("Mark paid");
    expect(host.querySelector("table")).toBeNull();
    expect(words(onCard)).toBe("Mark paid");
  });

  it("Given a late unpaid job with the tech's phone, then its button is Call; given an unpaid open job that needs nothing, then Mark paid", async () => {
    const owes = { unpaidInvoice: unpaidInvoice() };

    const late = actionOf(await showRow(linda(owes)));
    const waiting = actionOf(await showRow(job(owes)));

    expect(words(late)).toBe("Call Carlos");
    expect(late?.getAttribute("href")).toBe(`tel:${CARLOS_PHONE}`);
    expect(words(waiting)).toBe("Mark paid");
  });
});
