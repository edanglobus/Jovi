// Spec: agent-os/specs/2026-12-23-0040-web-customer-tech-panel (B469): A job in the same panel, from a
// customer. The page in the shell; the API is a fake (test/people-api.fake.ts). Now is 2:10 PM,
// Tuesday Dec 22 2026, Chicago.
import { type JobStatus, jobStatuses } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeButton, field, fill, isOff, pick, startClose } from "../../../test/close-job.fake";
import {
  assignTo,
  badgeIn,
  dialog,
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
} from "../../../test/jobs-page.fake";
import {
  back,
  correctIt,
  hold,
  jobRows,
  link,
  manySarahJobs,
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
  setUp,
  tearDown,
  title,
  url,
  world,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeEach(setUp);
afterEach(tearDown);

async function openSarahsJob(number = 1042) {
  await openPage("/customers");
  await pressRow("Sarah Miller");
  await pressJob("Jobs", numbered(number));
}
const inStatus = (status: JobStatus) =>
  status === "done"
    ? sarahJob()
    : openSarahJob({
        number: 1042,
        status,
        ...(status === "new" || status === "offered" ? { techId: null, techName: null } : {}),
        ...(status === "canceled" ? { quotedPriceCents: null } : {}),
      });

describe("a customer's job in the same panel", () => {
  it('Given a job in Sarah\'s list, when it is pressed, then it opens in the same panel with Back "Sarah Miller", and only one panel is on screen', async () => {
    await openSarahsJob();

    expect(panels()).toHaveLength(1);
    expect(back("Sarah Miller")).toBeDefined();
    expect(panelText()).toContain(`Job ${numbered(1042)}Done`);
    expect(sections()).toContain("Money");
    expect(panelText()).not.toContain("Spent with you");
  });

  // One test per status: all seven in one took over the 5 s limit on a busy machine.
  it.each(jobStatuses)(
    "Given that job, then it has the same parts and buttons as on Jobs, for each status: %s",
    async (status) => {
      const look = () => ({ title: title(), parts: sections(), buttons: footerButtons() });
      world.jobs = [inStatus(status)];
      await openPage("/jobs");
      await press(openButton(rowOf("Sarah Miller")));
      const onJobs = look();

      await openSarahsJob();

      expect(onJobs.parts).toContain("Details");
      expect(look()).toEqual(onJobs);
    },
  );

  it("Given that job, when Back is pressed, then the customer is there with every page of jobs already shown", async () => {
    world.jobs = manySarahJobs(30);
    await openPage("/customers");
    await pressRow("Sarah Miller");
    await press(inDialog("Show more jobs"));
    await pressJob("Jobs", numbered(1075));

    await press(back("Sarah Miller"));

    expect(panels()).toHaveLength(1);
    expect(panelText()).toContain("Spent with you");
    expect(jobRows("Jobs")).toHaveLength(30);
  });

  it.each([
    ["Close the job", 1044],
    ["Correct the amount", 1042],
  ])(
    "Given %s is open, when Back is pressed, then the job shows, and Back again shows the person",
    async (form, number) => {
      world.jobs = [sarahJob(), openSarahJob()];
      await openSarahsJob(number);
      await press(inDialog(form));
      const opened = title();

      await press(back(`Sarah Miller · ${numbered(number)}`));
      const job = footerButtons().includes(form) && back("Sarah Miller") !== undefined;
      await press(back("Sarah Miller"));

      expect(opened).toBe(form);
      expect(job).toBe(true);
      expect(panelText()).toContain("Spent with you");
    },
  );

  it("Given an arrived job is closed there, then the panel shows Done with its saved money, not the old row", async () => {
    world.jobs = [openSarahJob()];
    await openSarahsJob(1044);

    await closeIt();

    expect(sentTo("closeJob")).toHaveLength(1);
    expect(panelText()).toContain(`Job ${numbered(1044)}Done`);
    expect(panelText()).not.toContain("Arrived");
    expect(section("Money")?.textContent).toContain("$130.00");
    expect(footerButtons()).toEqual(["Correct the amount"]);
    expect(back("Sarah Miller")).toBeDefined();
  });

  it("Given a job was changed there, when Back is pressed, then the jobs and spent are read again", async () => {
    world.jobs = [sarahJob(), openSarahJob()];
    await openSarahsJob(1044);
    await closeIt();
    const before = sentTo("searchCustomers").length;

    await press(back("Sarah Miller"));

    expect(panelText()).toMatch(/Spent with you ?\$315\.00/);
    expect(jobRows("Jobs")[0]).toContain("$130.00");
    expect(jobRows("Jobs")[0]).not.toContain("Accepted");
    expect(sentTo("searchCustomers").length).toBeGreaterThan(before);
    expect(pageRow("Sarah Miller").textContent).toContain("$315.00");
  });

  it.each([
    ["a close", 1044, "closeJob", closeIt, "$315.00"],
    ["a correction", 1042, "correctJobAmount", correctIt, "$200.00"],
  ] as const)(
    "Given %s is on its way, when X is pressed, then spent and the customer's jobs are read again when it lands",
    async (_name, number, routeId, sendIt, spent) => {
      world.jobs = [sarahJob(), openSarahJob()];
      await openSarahsJob(number);
      const answer = hold(routeId);
      await sendIt();
      await press(inDialog("Close"));
      await pressRow("Sarah Miller");
      const before = pageRow("Sarah Miller").textContent;

      answer();
      await wait(60);

      expect(before).toContain("$185.00");
      expect(/\$[\d.]+$/.exec(pageRow("Sarah Miller").textContent ?? "")?.[0]).toBe(spent);
      expect(/Spent with you ?(\$[\d.]+)/.exec(panelText())?.[1]).toBe(spent);
    },
  );

  it("Given a correction is being saved, then Back and Cancel are off until it lands", async () => {
    await openSarahsJob();
    const answer = hold("correctJobAmount");
    await correctIt();
    const toJob = () => back(`Sarah Miller · ${numbered(1042)}`);
    const saving = [isOff(toJob()), isOff(inDialog("Cancel"))];

    answer();
    await wait(60);

    expect(saving).toEqual([true, true]);
    expect(back("Sarah Miller")).toBeDefined();
    expect(section("Money")?.textContent).toContain("$200.00");
  });

  it("Given a correction on its way, when another job's form is opened, then its answer leaves that form as typed", async () => {
    world.jobs = [sarahJob(), sarahJob({ number: 1043 })];
    await openSarahsJob(1042);
    const answer = hold("correctJobAmount");
    await correctIt();
    await press(inDialog("Close"));
    await pressRow("Sarah Miller");
    await pressJob("Jobs", numbered(1043));
    await press(inDialog("Correct the amount"));
    await fill("New price", "150.00");

    answer();
    await wait(60);

    expect(title()).toBe("Correct the amount");
    expect(field("New price")?.value).toBe("150.00");
  });

  it.each([
    ["it worked", undefined, false],
    ["it failed", failed("validation_failed"), true],
  ])(
    "Given a correction on its way, when X is pressed and the same job is opened again, then its answer leaves the new form as typed and a failure says so there (%s)",
    async (_name, late, says) => {
      world.jobs = [sarahJob()];
      await openSarahsJob();
      const answer = hold("correctJobAmount");
      await correctIt();
      await press(inDialog("Close"));
      await pressRow("Sarah Miller");
      await pressJob("Jobs", numbered(1042));
      await press(inDialog("Correct the amount"));
      await fill("New price", "150.00");

      answer(late as never);
      await wait(60);

      expect(title()).toBe("Correct the amount");
      expect(field("New price")?.value).toBe("150.00");
      expect(panelText().includes(`Couldn't correct Lockout · ${numbered(1042)}`)).toBe(says);
    },
  );

  it("Given a correction that fails after the panel was closed, then the page names the job and why; if it may have saved, spent is read again", async () => {
    await openSarahsJob();
    const answer = hold("correctJobAmount");
    await correctIt();
    await press(inDialog("Close"));
    // It saved, but its answer was lost.
    world.jobs = world.jobs.map((row) =>
      row.number === 1042 ? { ...row, amountCents: 20_000 } : row,
    );
    const before = pageRow("Sarah Miller").textContent?.includes("$680.00");

    answer(failed("service_unavailable") as never);
    await wait(60);

    expect(panels()).toHaveLength(0);
    expect(shown()).toContain(`Couldn't correct Lockout · ${numbered(1042)}`);
    expect(shown()).toContain("It may have saved. Check the amount before you try again.");
    expect(before).toBe(true);
    expect(pageRow("Sarah Miller").textContent).toContain("$695.00");
  });

  it("Given a correction with no answer that did save, when the money is read again, then the form closes and the job shows the new amount", async () => {
    await openSarahsJob();
    const answer = hold("correctJobAmount");
    await correctIt();
    world.jobs = world.jobs.map((row) =>
      row.number === 1042 ? { ...row, amountCents: 20_000 } : row,
    );

    answer(failed("service_unavailable") as never);
    await wait(60);

    expect(back("Sarah Miller")).toBeDefined();
    expect(section("Money")?.textContent).toContain("$200.00");
    expect(panelText()).not.toContain("didn't save");
  });

  it("Given the row is older than the job's details, then the panel shows the status of the details", async () => {
    world.jobs = [openSarahJob()];
    await openPage("/customers");
    await pressRow("Sarah Miller");
    world.jobs = world.jobs.map((row) => ({ ...row, status: "canceled", quotedPriceCents: null }));
    await pressJob("Jobs", numbered(1044));

    expect(badgeIn(dialog()).words).toBe("Canceled");
    expect(panelText()).not.toContain("Arrived");
  });

  // Spec: agent-os/specs/2026-12-27-0140-web-getting-around.
  it("Given a job from a customer, then a trail says whose job it is and its number, once; on Jobs the number is by the status", async () => {
    world.jobs = [openSarahJob()];
    await openSarahsJob(1044);
    const fromCustomer = panelText();
    await openPage("/jobs");
    await press(openButton(rowOf("Sarah Miller")));

    expect(fromCustomer).toContain(`Sarah Miller / Job ${numbered(1044)}`);
    expect(fromCustomer).toMatch(/\bArrived\b/);
    expect(fromCustomer).not.toContain(`Arrived · ${numbered(1044)}`);
    expect(panelText()).toContain(`Arrived · ${numbered(1044)}`);
    expect(panelText()).not.toContain(`Job ${numbered(1044)}`);
  });

  it('Given a job from a customer, then its Details have no "Open Sarah Miller"', async () => {
    await openSarahsJob();

    expect(section("Details")?.textContent).toContain("512-201-4410");
    expect(link("Open Sarah Miller")).toBeUndefined();
    expect(back("Sarah Miller")).toBeDefined();
  });

  it("Given that job, when X or Escape is pressed, then the whole panel closes, `customer` leaves the URL, and the focus goes back to the row", async () => {
    const seen = [];
    for (const leave of [() => press(inDialog("Close")), () => pressEscape()]) {
      await openSarahsJob();
      await leave();
      const focused = document.activeElement === openerOf(pageRow("Sarah Miller"));
      const closed = panels().length;

      await openPage(`/customers?customer=${SARAH}`);
      const before = url();
      await pressJob("Jobs", numbered(1042));
      await leave();
      seen.push({ focused, closed, before, panels: panels().length, after: url() });
    }

    const gone = {
      focused: true,
      closed: 0,
      before: `/customers?customer=${SARAH}`,
      panels: 0,
      after: "/customers",
    };
    expect(seen).toEqual([gone, gone]);
  });

  it("Given that job, when another row is pressed, then that customer shows, not the job", async () => {
    await openSarahsJob();

    await pressRow("James Carter");

    expect(panels()).toHaveLength(1);
    expect(title()).toBe("James Carter");
    expect(panelText()).toContain("Spent with you");
    expect(back("Sarah Miller")).toBeUndefined();
  });

  it("Given an assign that fails after the panel was closed, then the page names the job and why", async () => {
    world.jobs = [openSarahJob({ status: "new", techId: null, techName: null })];
    await openSarahsJob(1044);
    const answer = hold("assignJob");
    await press(assignTo("Dani"));
    await press(inDialog("Close"));

    answer(failed("tech_busy") as never);
    await wait(60);

    expect(panels()).toHaveLength(0);
    expect(shown()).toContain(`Couldn't assign Rekey · ${numbered(1044)}`);
    expect(shown()).toContain("The tech has another job then.");
  });

  it("Given the open job answers 404, then the job type and the customer's name, phone and address leave its panel; Back still works", async () => {
    world.fails.getJobDetail = "not_found";
    await openSarahsJob();
    const refused = { title: title(), text: panelText(), details: section("Details") };

    await press(back("Sarah Miller"));

    expect(refused.title).toBe("This job didn't open");
    expect(refused.text).toContain("It may be gone");
    expect(refused.text).not.toContain("Lockout");
    expect(refused.text).not.toContain("201-4410");
    expect(refused.text).not.toContain("Oak St");
    expect(refused.text).not.toContain("Job #");
    expect(refused.details).toBeUndefined();
    expect(title()).toBe("Sarah Miller");
    expect(panelText()).toContain("Spent with you");
  });
});

/** Closes the open job for its quote, in cash. */
async function closeIt() {
  await startClose();
  await pick("Cash");
  await wait(400);
  if (field("Price")?.value !== "130.00") throw new Error("The quote is not filled in");
  await press(closeButton());
}
