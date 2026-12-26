// Spec: agent-os/specs/2026-12-22-2006-web-jobs-v4 (B345): Row buttons, the Choose a tech list that
// belongs to one job. The whole page with its hooks in happy-dom; the API and the signed in person
// are fakes (test/jobs-page.fake.tsx).
// Spec: agent-os/specs/2026-12-22-2302-web-assign-follow-ups (B443): late failed answers, two waiting
// jobs, an erased tech.
// Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job (B374): the techs show in the job's panel,
// each with Assign, which sends at once; there is no list to open, no pick and no Back. Titles use `${}`: a hash and four digits in a source file reads as a color.
import type { FreeTechs } from "@jovi/shared";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  assignTo,
  auth,
  B,
  DANI,
  detailsOf,
  dialog,
  failed,
  freeTechs,
  inDialog,
  kevin,
  lines,
  MIKE,
  named,
  OWNER,
  ok,
  open,
  openFresh,
  openOnce,
  PANEL,
  page,
  press,
  readAgain,
  renderAgain,
  rowOf,
  sentTo,
  settle,
  setUp,
  shown,
  tearDown,
  techRows,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const first = kevin({ customerName: "Job A" });
const second = kevin({ customerName: "Job B" });
const busy = () => document.querySelector('[role="alertdialog"]');
const title = () => words(dialog()?.querySelector("h2"));
/** Assign tech in the row opens the job's panel, with its techs. */
const openList = (name: string) => press(named(rowOf(name), `Assign tech to ${name}`));

/** `assignJob` waits; the answers are given by hand, in the order of the calls. */
function holdAnswers() {
  const answers: ((value: unknown) => void)[] = [];
  api.answers.assignJob = () => new Promise((resolve) => answers.push(resolve));
  return async (call: number, value: unknown) => {
    answers[call]?.(value);
    await settle();
  };
}

beforeAll(() => openOnce(<JobsPage />));
beforeEach(() => {
  setUp();
  api.answers.getFreeTechs = freeTechs;
  api.answers.getJobDetail = detailsOf([first, second]);
  api.table = () => page([first, second]);
});
afterEach(tearDown);

describe("web Jobs v4 an assign belongs to one job", () => {
  it.each([
    ["done", ok({ job: {}, techNotified: true })],
    ["busy", failed("tech_busy")],
    ["failed", failed("x")],
  ])(
    "Given an assign on job A is waiting and the panel is open on job B, when A's answer comes (%s), then B's panel, its techs and its words stay",
    async (_name, answer) => {
      const reply = holdAnswers();
      await open(<JobsPage />);
      await openList("Job A");
      await press(assignTo("Dani"));
      await openList("Job B");

      await reply(0, answer);

      expect(busy()).toBeNull();
      expect(title()).toBe("Job B");
      expect(assignTo("Mike")?.disabled).toBe(false);
      expect(shown()).not.toContain("Couldn't assign the job");
    },
  );

  it("Given an assign on job A is waiting, when a tech is assigned to job B, then B's call is sent once and its own answer counts", async () => {
    const reply = holdAnswers();
    await open(<JobsPage />);
    await openList("Job A");
    await press(assignTo("Dani"));
    api.sent.length = 0;
    await openList("Job B");

    await press(assignTo("Mike"));
    await press(assignTo("Mike"));
    await reply(0, failed("tech_busy"));
    const early = busy();
    await reply(1, failed("tech_busy"));

    expect(sentTo("assignJob").map(({ input }) => input)).toEqual([
      { params: { jobId: second.id }, body: { businessId: A, techId: MIKE } },
    ]);
    expect(early).toBeNull();
    expect(words(busy())).toContain("Mike");
  });

  it("Given Assign on another tech is pressed while an assign is waiting, when the answer is busy, then only the first was sent and the check is about that tech", async () => {
    const reply = holdAnswers();
    await open(<JobsPage />);
    await openList("Job A");
    await press(assignTo("Dani"));
    await press(assignTo("Mike"));

    await reply(0, failed("tech_busy"));
    const check = words(busy());
    await press(named(busy() as Element, "Assign anyway"));

    expect(check).toContain("Dani is busy then");
    expect(sentTo("assignJob").map(({ input }) => input.body)).toEqual([
      { businessId: A, techId: DANI },
      { businessId: A, techId: DANI, allowOverlap: true },
    ]);
  });

  it.each<[string, () => Promise<unknown>]>([
    ["the panel closes", () => press(inDialog("Close"))],
    ["another row is clicked", () => press(rowOf("Job B"))],
    [
      "the job leaves the table",
      async () => {
        api.table = () => page([second]);
        await readAgain();
        // The panel stays without its row (B321), so it is closed by hand.
        await press(inDialog("Close"));
        api.table = () => page([first, second]);
        await readAgain();
      },
    ],
  ])(
    "Given a job's Tech busy check, when %s, then a later click on the row shows the job without it",
    async (_way, leave) => {
      api.answers.assignJob = () => failed("tech_busy");
      await open(<JobsPage />);
      await openList("Job A");
      await press(assignTo("Dani"));
      const asked = busy() !== null;

      await leave();
      await press(rowOf("Job A"));

      expect(asked).toBe(true);
      expect(busy()).toBeNull();
      expect(title()).toBe("Job A");
      expect(words(dialog())).toContain(String(first.number));
      expect(assignTo("Dani")?.disabled).toBe(false);
    },
  );
});

// B443. Two jobs with the numbers of the spec's words.
const jobA = kevin({ number: 1042, customerName: "Job A" });
const jobB = kevin({ number: 1043, customerName: "Job B" });
const failedTitle = (job: { number: number }) => `Couldn't assign Car key · #${job.number}`;
const CHANGED = "The job just changed. Check the calendar and pick a tech again.";

/** The late failure banners of the page: not the ones inside a drawer. */
const banners = () =>
  [...document.querySelectorAll<HTMLElement>('[role="alert"]')].filter(
    (one) => one.closest(PANEL) === null && words(one).includes("Couldn't assign"),
  );
/** Each banner as [title, body], from the top. */
const bannerWords = () => banners().map((one) => lines(one).slice(0, 2));
const bannerTitles = () => banners().map((one) => lines(one)[0]);
const bannerOf = (job: { number: number }) =>
  banners().find((one) => lines(one)[0] === failedTitle(job));

/** Opens the job's panel and presses the tech's Assign; the answer waits. */
async function sendTo(name: string, tech: string) {
  await openList(name);
  await press(assignTo(tech));
}

/** The ways job A's panel is left while its assign is waiting. */
const LEAVE: [string, () => Promise<void>][] = [
  ["the panel is closed", () => press(inDialog("Close"))],
  ["job B's row is clicked", () => press(rowOf("Job B"))],
  ["Assign tech is pressed on job B", () => openList("Job B")],
];

/** For each way: job A's assign is sent, its panel is left, then its answer comes. */
async function lateAnswers(answer: unknown) {
  const seen = [];
  for (const [way, leave] of LEAVE) {
    const reply = holdAnswers();
    await openFresh(<JobsPage />);
    await sendTo("Job A", "Dani");
    await leave();
    api.sent.length = 0;

    await reply(0, answer);
    const read = sentTo("searchJobsTable").length > 0;
    await wait(60_000);

    seen.push({
      way,
      banners: bannerWords(),
      busy: busy() !== null,
      readAgain: read,
      sentAgain: sentTo("assignJob").length,
    });
  }
  return seen;
}
const eachWay = (parts: { banners: string[][] }) =>
  LEAVE.map(([way]) => ({ way, busy: false, readAgain: true, sentAgain: 0, ...parts }));

function setUpLate() {
  api.answers.getJobDetail = detailsOf([jobA, jobB]);
  api.table = () => page([jobA, jobB]);
}

describe("web assign follow-ups: a late failed answer", () => {
  beforeEach(setUpLate);

  it(`Given an assign on job A is waiting and the panel is closed or shows job B, when A's answer is job_not_open, then the page shows "${failedTitle(jobA)}" with "${CHANGED}" and the jobs are read again`, async () => {
    const seen = await lateAnswers(failed("job_not_open"));

    expect(seen).toEqual(eachWay({ banners: [[failedTitle(jobA), CHANGED]] }));
  });

  it('Given the same, when A\'s answer is tech_busy, then the body is "The tech has another job then.", no Tech busy check opens and the jobs are read again', async () => {
    const seen = await lateAnswers(failed("tech_busy"));

    expect(seen).toEqual(
      eachWay({ banners: [[failedTitle(jobA), "The tech has another job then."]] }),
    );
  });

  it('Given the same, when no answer comes (service_unavailable), then the body is "Check your connection and try again." and nothing is sent again by itself', async () => {
    const seen = await lateAnswers(failed("service_unavailable"));

    expect(seen).toEqual(
      eachWay({ banners: [[failedTitle(jobA), "Check your connection and try again."]] }),
    );
  });

  it("Given job A left the table while its assign is waiting, when it fails, then the banner still names job A", async () => {
    const reply = holdAnswers();
    await open(<JobsPage />);
    await sendTo("Job A", "Dani");
    api.table = () => page([jobB]);
    await readAgain();
    // The panel stays without its row (B321), so it is closed by hand.
    await press(inDialog("Close"));
    const inTable = shown().includes("Job A");

    await reply(0, failed("job_not_open"));

    expect(inTable).toBe(false);
    expect(bannerTitles()).toEqual([failedTitle(jobA)]);
  });

  it("Given late failures of job A and job B, then each has its own banner; when Close is pressed on one, then only that one goes", async () => {
    const reply = holdAnswers();
    await open(<JobsPage />);
    await sendTo("Job A", "Dani");
    await sendTo("Job B", "Mike");
    await press(inDialog("Close"));

    await reply(0, failed("job_not_open"));
    await reply(1, failed("tech_busy"));
    const both = bannerTitles();
    // The guard keeps the red step about the missing banner.
    const closed = bannerOf(jobA);
    if (closed) await press(named(closed, "Close"));

    // Newest first (shape.md, Decisions).
    expect(both).toEqual([failedTitle(jobB), failedTitle(jobA)]);
    expect(bannerTitles()).toEqual([failedTitle(jobB)]);
  });

  it("Given job A's banner, when its panel is opened again, then the banner goes", async () => {
    const ways = [() => openList("Job A"), () => press(rowOf("Job A"))];
    const seen = [];
    for (const openAgain of ways) {
      const reply = holdAnswers();
      await openFresh(<JobsPage />);
      await sendTo("Job A", "Dani");
      await press(inDialog("Close"));
      await reply(0, failed("job_not_open"));
      const before = bannerTitles();

      await openAgain();

      seen.push({ before, listed: assignTo("Dani") !== undefined, after: bannerTitles() });
    }

    const gone = { before: [failedTitle(jobA)], listed: true, after: [] };
    expect(seen).toEqual([gone, gone]);
  });

  it("Given A's panel is open, when its answer fails, then the panel shows the banner or the Tech busy check as before, and the page shows none", async () => {
    const seen = [];
    for (const code of ["job_not_open", "tech_busy"]) {
      const reply = holdAnswers();
      await openFresh(<JobsPage />);
      await sendTo("Job A", "Dani");

      await reply(0, failed(code));

      seen.push({
        inPanel: words(dialog()).includes("Couldn't assign the job"),
        busy: words(busy()).includes("Dani is busy then"),
        onPage: bannerTitles(),
      });
    }

    expect(seen).toEqual([
      { inPanel: true, busy: false, onPage: [] },
      { inPanel: false, busy: true, onPage: [] },
    ]);
  });

  it("Given an assign on job A is waiting and the panel is closed, when A's answer is done, then no banner shows and the jobs are read again", async () => {
    const reply = holdAnswers();
    await open(<JobsPage />);
    await sendTo("Job A", "Dani");
    await press(inDialog("Close"));
    api.sent.length = 0;

    await reply(0, ok({ job: {}, techNotified: true }));

    expect(shown()).not.toContain("Couldn't assign");
    expect(sentTo("searchJobsTable").length).toBeGreaterThan(0);
  });
});

describe("web assign follow-ups: two waiting jobs", () => {
  beforeEach(setUpLate);

  /** Opens the job's panel: is the tech's Assign off? */
  async function assignIsOff(name: string, tech: string) {
    await openList(name);
    return assignTo(tech)?.disabled;
  }

  it("Given assigns on job A and then job B are waiting, when either panel is opened, then its Assign button is off", async () => {
    holdAnswers();
    await open(<JobsPage />);
    await sendTo("Job A", "Dani");
    await sendTo("Job B", "Mike");

    const off = { a: await assignIsOff("Job A", "Dani"), b: await assignIsOff("Job B", "Mike") };

    expect(off).toEqual({ a: true, b: true });
  });

  it("Given both are waiting, when B's answer fails, then B's Assign button works again and A's is still off", async () => {
    const reply = holdAnswers();
    await open(<JobsPage />);
    await sendTo("Job A", "Dani");
    await sendTo("Job B", "Mike");

    await reply(1, failed("job_not_open"));
    const off = { a: await assignIsOff("Job A", "Dani"), b: await assignIsOff("Job B", "Mike") };
    await press(assignTo("Mike"));

    expect(off).toEqual({ a: true, b: false });
    expect(sentTo("assignJob").map(({ input }) => input.params?.jobId)).toEqual([
      jobA.id,
      jobB.id,
      jobB.id,
    ]);
  });
});

describe("web assign follow-ups: an erased tech", () => {
  beforeEach(() => {
    setUpLate();
    // The API answers "" for a person who was erased (`jobs.free_techs`).
    api.answers.getFreeTechs = (input) => {
      const { value } = freeTechs(input) as { value: FreeTechs };
      const techs = value.techs.map((tech) => (tech.id === DANI ? { ...tech, name: "" } : tech));
      return ok({ ...value, techs });
    };
  });

  it('Given a free tech whose name the API answers as "", then their row in Who can take it reads "Removed person" with Assign, and the check "Removed person is busy then"', async () => {
    api.answers.assignJob = () => failed("tech_busy");
    await open(<JobsPage />);
    await openList("Job A");
    // Dani comes first in the API's order.
    const row = techRows()[0];

    await press(assignTo("Removed person"));

    expect(row).toContain("Removed person");
    expect(sentTo("assignJob").map(({ input }) => input.body?.techId)).toEqual([DANI]);
    expect(words(busy()?.querySelector("h2"))).toBe("Removed person is busy then");
  });

  it('Given the same tech, then the Resend to list reads "Removed person"', async () => {
    const offered = kevin({ status: "offered", customerName: "Job C" });
    api.table = () => page([offered]);
    api.answers.getJobDetail = detailsOf([offered]);
    await open(<JobsPage />);
    await press(rowOf("Job C"));

    await press(inDialog("Resend"));

    const names = [...(dialog()?.querySelectorAll("label") ?? [])].map((one) => lines(one)[0]);
    expect(names).toEqual(["Removed person", "Mike"]);
  });
});

describe("web assign follow-ups: permissions", () => {
  beforeEach(setUpLate);

  it("Given an assign of business A is waiting, when the business changes to B and the answer fails, then no banner shows under B; given a banner of A, when the business changes, then it goes", async () => {
    const jobOfB = kevin({ businessId: B, customerName: "Job of B" });
    const startWithA = async () => {
      auth.businesses = { [A]: OWNER };
      api.table = () => page([jobA, jobB]);
      const reply = holdAnswers();
      await openFresh(<JobsPage />);
      await sendTo("Job A", "Dani");
      await press(inDialog("Close"));
      return reply;
    };
    const changeToB = async () => {
      auth.businesses = { [B]: OWNER };
      api.table = () => page([jobOfB]);
      await renderAgain();
    };

    const lateReply = await startWithA();
    await changeToB();
    await lateReply(0, failed("job_not_open"));
    const lateUnderB = { rowOfB: shown().includes("Job of B"), banners: bannerTitles() };
    const reply = await startWithA();
    await reply(0, failed("job_not_open"));
    const underA = bannerTitles();
    await changeToB();

    expect(lateUnderB).toEqual({ rowOfB: true, banners: [] });
    expect(underA).toEqual([failedTitle(jobA)]);
    expect(bannerTitles()).toEqual([]);
  });
});
