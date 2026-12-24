// Spec: agent-os/specs/2026-12-24-0733-web-late-refusals (B598, web): what Mark paid said goes with the search
// and with the × of the chip from Insights. The other ways: jobs-mark-paid.dom.test.tsx. The Jobs page on
// a small router, as the chip comes from the URL.
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  button,
  doneJob,
  failed,
  OWNER,
  ok,
  open,
  page,
  press,
  setUp,
  shown,
  tearDown,
  type as typeInSearch,
  unpaidGrace,
} from "../../../test/jobs-page.fake";
import { markPaidBy, news, paidInvoiceOf } from "../../../test/mark-paid.fake";
import { JobsPage, jobsSearch } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const CHIP = "Cash · November 2026";
const REFUSED = "A newer version was already sent in place of this one";
let row: ReturnType<typeof unpaidGrace>;
let paidLine: string;

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: [...OWNER, "job.close"] };
  row = unpaidGrace();
  paidLine = `Invoice ${row.unpaidInvoice?.number} is marked paid`;
  api.table = () => page([row, doneJob()]);
  api.answers.payInvoice = () => ok({ invoice: paidInvoiceOf(row) });
});
afterEach(tearDown);

/** The jobs behind a bar of Insights, with Grace's marked paid or refused. */
async function markFromInsights() {
  const top = createRootRoute();
  const jobs = createRoute({
    getParentRoute: () => top,
    path: "/jobs",
    validateSearch: jobsSearch,
    component: JobsPage,
  });
  const router = createRouter({
    routeTree: top.addChildren([jobs]),
    history: createMemoryHistory({ initialEntries: ["/jobs?month=2026-11&payment=cash"] }),
  });
  await open(<RouterProvider router={router} />);
  await markPaidBy("Grace Kim");
}
const dropChip = () => press(button(`Remove ${CHIP}`));

it("Given the line that says it is paid, when the × of the chip from Insights is pressed, then the line goes", async () => {
  await markFromInsights();
  const before = news();

  await dropChip();

  expect(before).toContain(paidLine);
  expect(shown()).not.toContain(CHIP);
  expect(shown()).not.toContain(paidLine);
});

it("Given the line that says it is paid, when a search is typed, then the line goes at the first key", async () => {
  await markFromInsights();
  const before = news();
  const asked = api.asked.length;

  typeInSearch("G");

  expect(before).toContain(paidLine);
  expect(shown()).not.toContain(paidLine);
  // Not when the list answers: it was not even asked yet.
  expect(api.asked).toHaveLength(asked);
});

it.each([
  ["that × is pressed", dropChip],
  ["a search is typed", async () => typeInSearch("G")],
])(
  "Given the line that says why it was refused, when %s, then the line goes too",
  async (_how, change) => {
    api.answers.payInvoice = () => failed("invoice_replaced");
    await markFromInsights();
    const before = news();

    await change();

    expect(before).toContain(REFUSED);
    expect(shown()).not.toContain(REFUSED);
  },
);
