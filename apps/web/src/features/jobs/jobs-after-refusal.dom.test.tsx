// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): Jobs after a refusal. The whole page on the
// app's query client, every draw looked at (test/after-refusal.fake.tsx); the API and the signed in
// person are fakes (test/jobs-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askInto500,
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  startAppClient,
  typeInPanel,
} from "../../../test/after-refusal.fake";
import {
  A,
  api,
  auth,
  B,
  button,
  detailsOf,
  dialog,
  doneJob,
  filterBy,
  inDialog,
  job,
  kevin,
  manyJobs,
  moneyPreview,
  OWNER,
  ok,
  open,
  openButton,
  page,
  press,
  renderAgain,
  rowOf,
  rows,
  setUp,
  shown,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const Page = () => (
  <OnAppClient>
    <JobsPage />
  </OnAppClient>
);
const ERROR = "Jobs couldn't load";
const title = () => words(dialog()?.querySelector("h2"));
const openRow = (name: string) => press(openButton(rowOf(name)));

const setTable = (answer: () => unknown) => {
  api.table = answer;
};
/** The jobs of the list, with their details. */
function listOf(...jobs: JobsTableRow[]) {
  api.table = () => page(jobs);
  api.answers.getJobDetail = detailsOf(jobs);
}

beforeEach(() => {
  setUp();
  startAppClient();
});
afterEach(tearDown);

describe("Jobs: a refusal, then a 500", () => {
  it.each(REFUSALS)(
    "Given Jobs is refused (%s), when the next read gets a 500, then no row and no open job show at any moment, also while it is asked",
    async (code) => {
      listOf(doneJob());
      await open(<Page />);
      await openRow("James Carter");
      const held = title();

      const refused = await refuse(setTable, code);
      await askInto500(setTable);

      expect(held).toBe("James Carter");
      expect(refused.page).toContain(ERROR);
      expect(seenSince(["James Carter", "23 Pine Rd", "Rekey, 4 locks"])).toEqual([]);
      expect(rows()).toEqual([]);
      expect(dialog()).toBeNull();
    },
  );

  it.each(REFUSALS)(
    "Given Jobs is refused after a filter changed (%s), when it or another filter is asked, then the rows of the filter before don't show",
    async (code) => {
      listOf(doneJob());
      await open(<Page />);
      const held = shown().includes("James Carter");

      const refused = await refuse(setTable, code, () => filterBy("Dani"));
      await askInto500(setTable);
      const same = seenSince(["James Carter"]);
      await filterBy("Mike Tan");

      expect(held).toBe(true);
      expect(refused.page).toContain(ERROR);
      expect(same).toEqual([]);
      expect(seenSince(["James Carter"])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given older jobs past Last 7 days are refused (%s), when the next read gets a 500, then the held rows don't show",
    async (code) => {
      listOf(...manyJobs(8));
      await open(<Page />);
      await filterBy("Last 7 days");
      const held = rows().length;

      const refused = await refuse(setTable, code, () => press(button("Show older jobs")));
      await askInto500(setTable);

      expect(held).toBe(8);
      expect(refused.page).toContain(ERROR);
      expect(seenSince(["Customer 1"])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the business day is refused (%s) with a job open, when it is asked again, then no row and no open job show until Jobs is read again",
    async (code) => {
      const usual = api.answers.getCalendar;
      listOf(doneJob());
      await open(<Page />);
      await openRow("James Carter");
      const held = title();
      const setDay = (answer: () => unknown) => {
        api.answers.getCalendar = answer;
      };

      const refused = await refuse(setDay, code);
      await askInto500(setDay);
      Object.assign(api.answers, { getCalendar: usual });
      await askInto500(setTable);

      expect(held).toBe("James Carter");
      expect(refused.page).toContain(ERROR);
      expect(seenSince(["James Carter", "23 Pine Rd", "Rekey, 4 locks"])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the open job's detail is refused (%s), when its next read gets a 500, then the customer's name doesn't come back; another job opened next shows its name",
    async (code) => {
      const james = doneJob();
      const all = [james, kevin()];
      listOf(...all);
      const setDetail = (answer: () => unknown) => {
        api.answers.getJobDetail = (input) =>
          input.params?.jobId === james.id ? answer() : detailsOf(all)(input);
      };
      await open(<Page />);
      await openRow("James Carter");
      const held = title();

      await refuse(setDetail, code);
      await askInto500(setDetail);
      const back = seenSince(["James Carter"], "panel");
      await openRow("Kevin Brooks");

      expect(held).toBe("James Carter");
      expect(back).toEqual([]);
      expect(title()).toBe("Kevin Brooks");
    },
  );

  it.each(REFUSALS)(
    "Given the split for a typed amount is refused (%s), when it is asked again, then no older split shows, in the job panel",
    async (code) => {
      auth.businesses = { [A]: [...OWNER, "job.change_amount_after_close"] };
      listOf(doneJob());
      const { now } = moneyPreview();
      const setSplit = (answer: () => unknown) => {
        api.answers.previewJobCorrection = answer;
      };
      setSplit(() => ok({ preview: moneyPreview({ after: { ...now, techShareCents: 6_030 } }) }));
      await open(<Page />);
      await openRow("James Carter");
      await press(inDialog("Correct the amount"));
      await typeInPanel("New amount", "150");
      const held = words(dialog()).includes("$60.30");

      await refuse(setSplit, code, () => typeInPanel("New amount", "160"));
      await askInto500(setSplit);
      const same = seenSince(["$60.30"]);
      await press(inDialog("Try again"));

      expect(held).toBe(true);
      expect(same).toEqual([]);
      expect(seenSince(["$60.30"])).toEqual([]);
    },
  );
});

describe("Jobs: `no_business` is a refusal", () => {
  it('Given Jobs gets `no_business`, then the page shows its error, not the held rows under "Couldn\'t refresh"', async () => {
    listOf(doneJob());
    await open(<Page />);
    const held = shown().includes("James Carter");

    const refused = await refuse(setTable, "no_business");

    expect(held).toBe(true);
    expect(refused.page).toContain(ERROR);
    expect(refused.page).not.toContain("Couldn't refresh");
    expect(refused.page).not.toContain("James Carter");
  });
});

describe("Jobs: permissions", () => {
  it.each(REFUSALS)(
    "Given business A is refused (%s) and the person picks business B, then B shows and nothing of A does",
    async (code) => {
      listOf(doneJob());
      await open(<Page />);
      await openRow("James Carter");
      const refused = await refuse(setTable, code);
      listOf(job({ businessId: B, customerName: "Linda Park" }));
      auth.businesses = { [B]: OWNER };

      await renderAgain();

      expect(refused.page).toContain(ERROR);
      expect(rows().map(words).join(" ")).toContain("Linda Park");
      expect(seenSince(["James Carter", "23 Pine Rd"])).toEqual([]);
      expect(dialog()).toBeNull();
    },
  );

  // A guard: it holds today.
  it.each(REFUSALS)(
    "Given one job is refused (%s), then the list keeps its other jobs",
    async (code) => {
      listOf(doneJob(), kevin(), job());
      await open(<Page />);
      await openRow("James Carter");

      await refuse((answer) => {
        api.answers.getJobDetail = answer;
      }, code);

      expect(rows()).toHaveLength(3);
      expect(words(rowOf("Kevin Brooks"))).toContain("88 Elm St");
      expect(words(rowOf("Omar Haddad"))).toContain("5 Hill Dr");
      expect(shown()).not.toContain(ERROR);
    },
  );
});
