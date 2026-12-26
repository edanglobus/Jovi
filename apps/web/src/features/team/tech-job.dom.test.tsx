// Spec: agent-os/specs/2026-12-23-0040-web-customer-tech-panel (B469): A job in the same panel, from a
// tech's Today. The page in the shell; the API is a fake (test/people-api.fake.ts). Now is 2:10 PM,
// Tuesday Dec 22 2026, Chicago.
import type { JobStatus } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeButton, pick, startClose } from "../../../test/close-job.fake";
import {
  A,
  B,
  DANI,
  failed,
  footerButtons,
  inDialog,
  openButton,
  rowOf,
  section,
  sections,
  sentTo,
  shown,
  wait,
  words,
} from "../../../test/jobs-page.fake";
import {
  back,
  correctIt,
  EVERY,
  hold,
  jobRows,
  link,
  numbered,
  openerOf,
  openPage,
  openSarahJob,
  pageRow,
  panels,
  panelText,
  press,
  pressEscape,
  pressJob,
  pressRow,
  SARAH,
  sarahJob,
  setBusinesses,
  setUp,
  share,
  tearDown,
  title,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(() => {
  setUp();
  world.jobs = [sarahJob(), openSarahJob()];
});
afterEach(tearDown);

async function openDani() {
  await openPage("/team");
  await pressRow("Dani Reyes");
}
async function openDanisJob(number = 1042) {
  await openDani();
  await pressJob("Today", numbered(number));
}
const fillClose = async () => {
  await startClose();
  await pick("Cash");
  await wait(400);
};

describe("a tech's job in the same panel", () => {
  it('Given a job in Dani\'s Today, when it is pressed, then it opens in the same panel with Back "Dani Reyes"', async () => {
    await openDanisJob();

    expect(panels()).toHaveLength(1);
    expect(back("Dani Reyes")).toBeDefined();
    expect(title()).toBe("Sarah Miller");
    expect(panelText()).toContain(`Job ${numbered(1042)}Done`);
    expect(section("Tech share")).toBeUndefined();
  });

  // One test per status, as for a customer's job.
  const statuses: JobStatus[] = ["accepted", "on_the_way", "arrived", "done", "canceled"];
  it.each(statuses)(
    "Given that job, then it has the same parts and buttons as on Jobs, for each status a tech's job can have: %s",
    async (status) => {
      const look = () => ({ title: title(), parts: sections(), buttons: footerButtons() });
      world.jobs = [
        status === "done"
          ? sarahJob({ number: 1044 })
          : openSarahJob({ status, ...(status === "canceled" ? { quotedPriceCents: null } : {}) }),
      ];
      await openPage("/jobs");
      await press(openButton(rowOf("Sarah Miller")));
      const onJobs = look();

      await openDanisJob(1044);

      expect(onJobs.parts).toContain("Details");
      expect(look()).toEqual(onJobs);
    },
  );

  it("Given a share that was changed but not saved, when a job is opened and Back is pressed, then the change is still there", async () => {
    await openDani();
    await press(inDialog("Raise share"));
    await pressJob("Today", numbered(1042));

    await press(back("Dani Reyes"));

    expect(share("Only for Dani").picked).toBe(true);
    expect(words(inDialog("Raise share")?.parentElement)).toContain("41%");
    expect(panelText()).toContain("Share not saved yet");
    expect(footerButtons()).toEqual(["Cancel", "Save share"]);
    expect(sentTo("setMemberPercent")).toEqual([]);
  });

  it("Given an arrived job is closed there, then the panel shows Done with its saved money, not the old row", async () => {
    await openDanisJob(1044);
    await fillClose();

    await press(closeButton());

    expect(sentTo("closeJob")).toHaveLength(1);
    expect(panelText()).toContain(`Job ${numbered(1044)}Done`);
    expect(panelText()).not.toContain("Arrived");
    expect(words(section("Money"))).toContain("$130.00");
    expect(back("Dani Reyes")).toBeDefined();
  });

  it("Given a job was changed there, when Back is pressed, then the jobs and balance are read again", async () => {
    await openDanisJob(1044);
    await fillClose();
    await press(closeButton());

    await press(back("Dani Reyes"));

    // -$412.45 and the closed job's -$76.11, as the API answers it.
    expect(words(section("Balance"))).toContain("$488.56");
    const row = jobRows("Today").find((one) => one.includes(numbered(1044)));
    expect(row).toContain("Done");
    expect(row).toContain("$130.00");
  });

  it("Given a close or a correction is on its way, when X is pressed, then the balance is read again when it lands", async () => {
    const seen = [];
    for (const [number, routeId] of [
      [1044, "closeJob"],
      [1042, "correctJobAmount"],
    ] as const) {
      world.jobs = [sarahJob(), openSarahJob()];
      await openDanisJob(number);
      const answer = hold(routeId);
      if (routeId === "closeJob") {
        await fillClose();
        await press(closeButton());
      } else {
        await correctIt();
      }
      await press(inDialog("Close"));
      await pressRow("Dani Reyes");
      const before = sentTo("listBalances").length;
      world.balances[A] = [
        { techId: DANI, techName: "Dani Reyes", balanceCents: -50_000, jobs: 2, settledAt: null },
      ];

      answer();
      await wait(60);

      seen.push({
        asked: sentTo("listBalances").length > before,
        old: words(section("Balance")).includes("$412.45"),
      });
    }

    const fresh = { asked: true, old: false };
    expect(seen).toEqual([fresh, fresh]);
  });

  it('Given a job from a tech, then its Details have "Open Sarah Miller"', async () => {
    await openDanisJob();

    expect(link("Open Sarah Miller")?.getAttribute("href")).toBe(`/customers?customer=${SARAH}`);
  });

  it("Given that job, when X or Escape is pressed, then the whole panel closes and the focus goes back to the row", async () => {
    const seen = [];
    for (const leave of [() => press(inDialog("Close")), () => pressEscape()]) {
      await openDanisJob();
      await leave();
      seen.push({
        panels: panels().length,
        focused: document.activeElement === openerOf(pageRow("Dani Reyes")),
      });
    }

    const gone = { panels: 0, focused: true };
    expect(seen).toEqual([gone, gone]);
  });

  it("Given that job, when another row is pressed, then that tech shows, not the job", async () => {
    await openDanisJob();

    await pressRow("Mike Tan");

    expect(panels()).toHaveLength(1);
    expect(title()).toBe("Mike Tan");
    expect(section("Tech share")).toBeDefined();
    expect(back("Dani Reyes")).toBeUndefined();
  });

  it("Given a close that fails after the panel was closed, then the page names the job and why", async () => {
    await openDanisJob(1044);
    await fillClose();
    const answer = hold("closeJob");
    await press(closeButton());
    await press(inDialog("Close"));

    answer(failed("service_unavailable") as never);
    await wait(60);

    expect(panels()).toHaveLength(0);
    expect(shown()).toContain(`Couldn't close Rekey · ${numbered(1044)}`);
    expect(shown()).toContain("No answer came back. Open the job to see if it closed.");
  });

  it("Given the page changes from business A to B with a person or a job open, then the panel closes and nothing of A is on screen", async () => {
    const seen = [];
    for (const openIt of [openDani, openDanisJob]) {
      await setBusinesses({ [A]: EVERY });
      await openIt();
      const before = panels().length;

      await setBusinesses({ [B]: EVERY });

      seen.push({
        before,
        panels: panels().length,
        ofA: ["Dani", "Mike", "Sarah", "$412.45", numbered(1042)].filter((one) =>
          shown().includes(one),
        ),
        ofB: shown().includes("Avi Cohen"),
      });
    }

    const clean = { before: 1, panels: 0, ofA: [], ofB: true };
    expect(seen).toEqual([clean, clean]);
  });
});
