// Spec: agent-os/specs/2026-12-22-2006-web-jobs-v4 (B345): Row buttons, the Choose a tech list that
// belongs to one job. The whole page with its hooks in happy-dom; the API and the signed in person
// are fakes (test/jobs-page.fake.tsx).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  DANI,
  dialog,
  failed,
  freeTechs,
  inDialog,
  kevin,
  MIKE,
  named,
  ok,
  open,
  openFresh,
  page,
  press,
  readAgain,
  rowOf,
  sentTo,
  settle,
  setUp,
  shown,
  tearDown,
  techButton,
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
