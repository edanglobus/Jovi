// Spec: agent-os/specs/2026-12-22-2006-web-jobs-v4 (B345): Row buttons, the Choose a tech list that
// belongs to one job. The whole page with its hooks in happy-dom; the API and the signed in person
// are fakes (test/jobs-page.fake.tsx).
// Spec: agent-os/specs/2026-12-22-2302-web-assign-follow-ups (B443): late failed answers, two waiting
// jobs, an erased tech. Titles use `${}`: a hash and four digits in a source file reads as a color.
import type { FreeTechs, JobDetail } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  auth,
  B,
  DANI,
  dialog,
  failed,
  freeTechs,
  inDialog,
  kevin,
  lines,
  MIKE,
  NOW,
  named,
  OWNER,
  ok,
  open,
  openFresh,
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
  techButton,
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

beforeEach(() => {
  setUp();
  api.answers.getFreeTechs = freeTechs;
  api.table = () => page([first, second]);
});
afterEach(tearDown);

describe("web Jobs v4 Choose a tech belongs to one job", () => {
  it("Given an assign on job A is waiting and the list is open for job B, when A's answer comes (done, busy or failed), then B's list, its pick and its words stay", async () => {
    for (const answer of [ok({ job: {}, techNotified: true }), failed("tech_busy"), failed("x")]) {
      const reply = holdAnswers();
      await openFresh(<JobsPage />);
      await openList("Job A");
      await press(techButton("Dani"));
      await press(inDialog("Assign to Dani"));
      await openList("Job B");
      await press(techButton("Mike"));

      await reply(0, answer);

      expect(busy()).toBeNull();
      expect(techButton("Mike")?.getAttribute("aria-pressed")).toBe("true");
      expect(shown()).not.toContain("Couldn't assign the job");
    }
  });

  it("Given an assign on job A is waiting, when a tech is assigned to job B, then B's call is sent once and its own answer counts", async () => {
    const reply = holdAnswers();
    await open(<JobsPage />);
    await openList("Job A");
    await press(techButton("Dani"));
    await press(inDialog("Assign to Dani"));
    api.sent.length = 0;
    await openList("Job B");
    await press(techButton("Mike"));

    await press(inDialog("Assign to Mike"));
    await press(inDialog("Assign to Mike"));
    await reply(0, failed("tech_busy"));
    const early = busy();
    await reply(1, failed("tech_busy"));

    expect(sentTo("assignJob").map(({ input }) => input)).toEqual([
      { params: { jobId: second.id }, body: { businessId: A, techId: MIKE } },
    ]);
    expect(early).toBeNull();
    expect(words(busy())).toContain("Mike");
  });

  it("Given another tech is picked while an assign is waiting, when the answer is busy, then the check is about the tech that was sent", async () => {
    const reply = holdAnswers();
    await open(<JobsPage />);
    await openList("Job A");
    await press(techButton("Dani"));
    await press(inDialog("Assign to Dani"));
    await press(techButton("Mike"));

    await reply(0, failed("tech_busy"));
    await press(named(busy() as Element, "Assign anyway"));

    expect(sentTo("assignJob").at(-1)?.input.body).toEqual({
      businessId: A,
      techId: DANI,
      allowOverlap: true,
    });
  });

  it("Given the Choose a tech list, when the drawer closes, another row is clicked or the job leaves the table, then a later click on the row shows the job", async () => {
    // `readAgain` waits for every answer, so the detail must come.
    api.answers.getJobDetail = () => failed("internal");
    const ways = [
      () => press(inDialog("Close")),
      () => press(rowOf("Job B")),
      async () => {
        api.table = () => page([second]);
        await readAgain();
        api.table = () => page([first, second]);
        await readAgain();
      },
    ];
    for (const leave of ways) {
      await openFresh(<JobsPage />);
      await openList("Job A");
      const listed = techButton("Dani") !== undefined;
      await press(techButton("Dani"));

      await leave();
      await press(rowOf("Job A"));

      expect(listed).toBe(true);
      expect(techButton("Dani")).toBeUndefined();
      expect(title()).toContain(String(first.number));
    }
  });
});

// B443. Two jobs with the numbers of the spec's words.
const jobA = kevin({ number: 1042, customerName: "Job A" });
const jobB = kevin({ number: 1043, customerName: "Job B" });
const failedTitle = (job: { number: number }) => `Couldn't assign Car key · #${job.number}`;
const CHANGED = "The job just changed. Check the calendar and pick a tech again.";

/** The late failure banners of the page: not the ones inside a drawer. */
const banners = () =>
  [...document.querySelectorAll<HTMLElement>('[role="alert"]')].filter(
    (one) => one.closest('[role="dialog"]') === null && words(one).includes("Couldn't assign"),
  );
/** Each banner as [title, body], from the top. */
const bannerWords = () => banners().map((one) => lines(one).slice(0, 2));
const bannerTitles = () => banners().map((one) => lines(one)[0]);
const bannerOf = (job: { number: number }) =>
  banners().find((one) => lines(one)[0] === failedTitle(job));

/** Opens the job's list, picks the tech and presses Assign; the answer waits. */
async function sendTo(name: string, tech: string) {
  await openList(name);
  await press(techButton(tech));
  await press(inDialog(`Assign to ${tech}`));
}

/** The ways job A's list is left while its assign is waiting. */
const LEAVE: [string, () => Promise<void>][] = [
  ["the drawer is closed", () => press(inDialog("Close"))],
  ["Back is pressed", () => press(inDialog("Back"))],
  ["the list is open for job B", () => openList("Job B")],
];

/** For each way: job A's assign is sent, its list is left, then its answer comes. */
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
  api.answers.getJobDetail = () => failed("internal");
  api.table = () => page([jobA, jobB]);
}

describe("web assign follow-ups: a late failed answer", () => {
  beforeEach(setUpLate);

  it(`Given an assign on job A is waiting and the drawer is closed, Back is pressed or the list is open for job B, when A's answer is job_not_open, then the page shows "${failedTitle(jobA)}" with "${CHANGED}" and the jobs are read again`, async () => {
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

  it("Given job A's banner, when its Choose a tech list is opened again, then the banner goes", async () => {
    const ways = [
      () => openList("Job A"),
      async () => {
        await press(rowOf("Job A"));
        await press(inDialog("Choose a tech"));
      },
    ];
    const seen = [];
    for (const openAgain of ways) {
      const reply = holdAnswers();
      await openFresh(<JobsPage />);
      await sendTo("Job A", "Dani");
      await press(inDialog("Close"));
      await reply(0, failed("job_not_open"));
      const before = bannerTitles();

      await openAgain();

      seen.push({ before, listed: techButton("Dani") !== undefined, after: bannerTitles() });
    }

    const gone = { before: [failedTitle(jobA)], listed: true, after: [] };
    expect(seen).toEqual([gone, gone]);
  });

  it("Given A's list is open, when its answer fails, then the list shows the banner or the Tech busy check as before, and the page shows none", async () => {
    const seen = [];
    for (const code of ["job_not_open", "tech_busy"]) {
      const reply = holdAnswers();
      await openFresh(<JobsPage />);
      await sendTo("Job A", "Dani");

      await reply(0, failed(code));

      seen.push({
        inList: words(dialog()).includes("Couldn't assign the job"),
        busy: words(busy()).includes("Dani is busy then"),
        onPage: bannerTitles(),
      });
    }

    expect(seen).toEqual([
      { inList: true, busy: false, onPage: [] },
      { inList: false, busy: true, onPage: [] },
    ]);
  });

  it("Given an assign on job A is waiting and the drawer is closed, when A's answer is done, then no banner shows and the jobs are read again", async () => {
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

  /** Opens the job's list and picks the tech: is Assign off? */
  async function assignIsOff(name: string, tech: string) {
    await openList(name);
    await press(techButton(tech));
    return inDialog(`Assign to ${tech}`)?.disabled;
  }

  it("Given assigns on job A and then job B are waiting, when either list is opened and a tech is picked, then its Assign button is off", async () => {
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
    await press(inDialog("Assign to Mike"));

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

  it('Given a free tech whose name the API answers as "", then the Choose a tech row reads "Removed person", the button "Assign to Removed person" and the check "Removed person is busy then"', async () => {
    api.answers.assignJob = () => failed("tech_busy");
    await open(<JobsPage />);
    await openList("Job A");
    // Dani comes first in the API's order.
    const row = dialog()?.querySelector<HTMLElement>("button[aria-pressed]");
    const rowName = lines(row)[0];

    await press(row);
    const main = [...(dialog()?.querySelectorAll("button") ?? [])].find((one) =>
      words(one).startsWith("Assign to"),
    );
    const mainWords = words(main);
    await press(main);

    expect({ rowName, mainWords, check: words(busy()?.querySelector("h2")) }).toEqual({
      rowName: "Removed person",
      mainWords: "Assign to Removed person",
      check: "Removed person is busy then",
    });
  });

  it('Given the same tech, then the Resend to list reads "Removed person"', async () => {
    const offered = kevin({ status: "offered", customerName: "Job C" });
    const detail: JobDetail = {
      id: offered.id,
      number: offered.number,
      businessId: A,
      status: "offered",
      urgent: false,
      scheduledAt: offered.start,
      createdAt: NOW,
      leadSource: null,
      jobTypeId: offered.id,
      durationMinutes: 60,
      jobType: {
        name: "Car key",
        icon: "car",
        priceMinCents: null,
        priceMaxCents: null,
        durationMinutes: 60,
      },
      techId: null,
      techName: null,
      quotedPriceCents: null,
      jobPercent: null,
      customer: null,
      customFieldList: [],
      timeline: [],
      openOffers: [],
      declinedTechIds: [],
      givenBack: null,
    };
    api.table = () => page([offered]);
    api.answers.getJobDetail = () => ok({ job: detail });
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
