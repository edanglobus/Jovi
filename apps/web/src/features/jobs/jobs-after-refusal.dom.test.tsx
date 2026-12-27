// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): Jobs after a refusal. The whole page on the
// app's query client, every draw looked at (test/after-refusal.fake.tsx); the API and the signed in
// person are fakes (test/jobs-page.fake.tsx). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import type { JobsTableRow } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askAgain,
  askInto500,
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  startAppClient,
  typeInPanel,
} from "../../../test/after-refusal.fake";
import {
  CLOSER,
  closeAnswers,
  closeButton,
  field,
  fill,
  isOff,
  omar,
  openJob,
  panel,
  pick,
  startClose,
} from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  B,
  button,
  detailsOf,
  dialog,
  doneJob,
  failed,
  filterBy,
  inDialog,
  job,
  kevin,
  later,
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
  sentTo,
  settle,
  setUp,
  shown,
  tearDown,
  unpaidGrace,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { check, markPaidBy, news, pressMarkPaid, setOnline } from "../../../test/mark-paid.fake";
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
afterEach(() => {
  setOnline(true);
  tearDown();
});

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
      await press(button("Show jobs done today"));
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
      await typeInPanel("New price", "150");
      const held = words(dialog()).includes("$60.30");

      await refuse(setSplit, code, () => typeInPanel("New price", "160"));
      await askInto500(setSplit);
      const same = seenSince(["$60.30"]);
      await press(inDialog("Try again"));

      expect(held).toBe(true);
      expect(same).toEqual([]);
      expect(seenSince(["$60.30"])).toEqual([]);
    },
  );
});

/** A 500 and no answer: the payment may have been saved. */
const UNSURE = ["internal_error", "service_unavailable"];
const UNSURE_LINE = "Couldn't tell if it was marked paid. Check the invoice.";

describe("Jobs: a form or a check open when it is refused", () => {
  it.each(REFUSALS)(
    "Given Jobs is refused with the Mark paid check open (%s), then the check closes, and its number and total don't show after a 500, offline or once the list is back",
    async (code) => {
      auth.businesses = { [A]: [...OWNER, "job.close"] };
      const grace = unpaidGrace();
      const number = String(grace.unpaidInvoice?.number);
      listOf(grace);
      await open(<Page />);
      await pressMarkPaid("Grace Kim");
      const held = words(check());

      await refuse(setTable, code);
      const closed = check();
      await askInto500(setTable);
      setOnline(false);
      const seen = seenSince([number, "$95.00"]);
      setOnline(true);
      listOf(grace);
      await askAgain();

      expect(held).toContain(number);
      expect(held).toContain("$95.00");
      expect(closed).toBeNull();
      expect(seen).toEqual([]);
      expect(rows()).toHaveLength(1);
      expect(check()).toBeNull();
    },
  );

  it.each(REFUSALS.flatMap((code) => UNSURE.map((answer) => [code, answer] as const)))(
    "Given Jobs is refused while Mark paid is being sent (%s), when it gets a 500 or no answer (%s), then a line says to check the invoice, with no number or total",
    async (code, late) => {
      auth.businesses = { [A]: [...OWNER, "job.close"] };
      const grace = unpaidGrace();
      const answer = later();
      api.answers.payInvoice = () => answer.promise;
      listOf(grace);
      await open(<Page />);
      await markPaidBy("Grace Kim");

      await refuse(setTable, code);
      const closed = check();
      const before = news();
      answer.answer(failed(late));
      await settle();

      expect(sentTo("payInvoice")).toHaveLength(1);
      expect(closed).toBeNull();
      expect(before).not.toContain(UNSURE_LINE);
      expect(news()).toContain(UNSURE_LINE);
      expect(check()).toBeNull();
      expect(seenSince([String(grace.unpaidInvoice?.number), "$95.00"])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the open job's detail is refused with Close the job open (%s), then the tech's name, the job's amount and the split don't show, also after a 500, and nothing can be sent",
    async (code) => {
      auth.businesses = { [A]: CLOSER };
      closeAnswers();
      await openJob(<Page />, omar());
      await startClose();
      await pick("Cash");
      await wait(400);
      const texts = ["Dani", "$130.00", "$53.31", "$76.11"];
      const held = texts.filter((text) => panel().includes(text));
      const setDetail = (answer: () => unknown) => {
        api.answers.getJobDetail = answer;
      };

      const refused = await refuse(setDetail, code);
      const amount = field("Price")?.value;
      await askInto500(setDetail);

      expect(held).toEqual(texts);
      expect(refused.panel).toContain("This job changed. Nothing was saved from here.");
      expect(amount).toBe("");
      expect(seenSince(texts, "panel")).toEqual([]);
      expect(sentTo("closeJob")).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the open job's detail is refused with a typed amount in Close the job (%s), then the typed amount stays and the button is off, also while the job is asked again",
    async (code) => {
      auth.businesses = { [A]: CLOSER };
      closeAnswers();
      await openJob(<Page />, omar());
      await startClose();
      await pick("Cash");
      await fill("Price", "150.25");
      const setDetail = (answer: () => unknown) => {
        api.answers.getJobDetail = answer;
      };

      await refuse(setDetail, code);
      setDetail(() => later().promise);
      await askAgain();

      expect(field("Price")?.value).toBe("150.25");
      expect(isOff(closeButton())).toBe(true);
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
      await press(button("Show jobs done today"));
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
