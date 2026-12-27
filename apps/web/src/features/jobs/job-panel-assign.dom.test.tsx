// Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job (B374), Who can take it. The whole page
// with its hooks in happy-dom; the API and the signed in person are fakes (test/jobs-page.fake.tsx,
// with the assumed markup: each tech has their own "Assign" button).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago; Kevin's job is at 3:00 PM for an hour.
import type { FreeTech, JobDetail } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  assignTo,
  auth,
  B,
  CARLOS,
  DANI,
  detailsOf,
  dialog,
  failed,
  footerButtons,
  host,
  inDialog,
  kevin,
  MIKE,
  named,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  readAgain,
  renderAgain,
  rowOf,
  section,
  sentTo,
  settle,
  setUp,
  sharePreview,
  shown,
  tearDown,
  tech,
  techRow,
  techRows,
  techsAnswer,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const ME = "0193b6a0-7c00-7000-8000-0000000000a9";
const SARA = "0193b6a0-7c00-7000-8000-0000000000a5";
const CLASH = "0193b6a0-7c00-7000-8000-0000000000e2";
const panelText = () => words(dialog());
const busyCheck = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
const inCheck = (name: string) => named(busyCheck() ?? document.createElement("p"), name);
const sendButton = () => footerButtons().find((one) => one.startsWith("Send to"));
const bodies = (id: string) => sentTo(id).map(({ input }) => input.body);

const dani = (parts: Partial<FreeTech> = {}) => tech(DANI, "Dani", parts);
const mike = (parts: Partial<FreeTech> = {}) => tech(MIKE, "Mike", parts);
/** Carlos has a job from 2:15 to 4:15 PM, so he is busy at 3:00 PM. */
const carlosBusy = (parts: Partial<FreeTech> = {}) =>
  tech(CARLOS, "Carlos", {
    overlapMinutes: 60,
    jobsThatDay: 1,
    clashes: [{ jobId: CLASH, start: "2026-12-22T20:15:00.000Z", minutes: 120 }],
    ...parts,
  });

async function openKevin(techs: FreeTech[], parts: Partial<JobDetail> = {}) {
  const row = kevin();
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
  api.answers.getFreeTechs = techsAnswer(...techs);
  await openFresh(<JobsPage />);
  await press(openButton(rowOf("Kevin Brooks")));
  return row;
}

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: OWNER };
  auth.userId = ME;
  api.answers.previewJobPercent = sharePreview;
  api.answers.assignJob = () => ok({ job: {}, techNotified: true });
  api.answers.sendOffers = () => ok({ job: {}, offers: [] });
  await open(<p />);
});
afterEach(tearDown);

describe("who can take it", () => {
  it('Given a `new` job and `job.assign`, then free techs come first, then busy ones, each with "Free until 5:15 PM" or "Busy until 4:15 PM", their jobs that day, and Assign', async () => {
    const row = await openKevin([
      carlosBusy(),
      mike({ jobsThatDay: 1 }),
      dani({ freeUntil: "2026-12-22T23:15:00.000Z", jobsThatDay: 2 }),
    ]);

    const rows = techRows();

    expect(section("Who can take it")).toBeDefined();
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatch(/^.*Mike.*Free.*1 job(?!s).*Assign/);
    expect(rows[0]).not.toContain("until");
    expect(rows[1]).toMatch(/^.*Dani.*Free until 5:15 PM.*2 jobs.*Assign/);
    expect(rows[2]).toMatch(/^.*Carlos.*Busy until 4:15 PM.*1 job(?!s).*Assign/);
    expect(sentTo("getFreeTechs").map(({ input }) => input)).toEqual([
      { params: { jobId: row.id }, query: { businessId: A } },
    ]);
  });

  it("Given Assign on a free tech, then `assignJob` is sent once and the job and list are read again", async () => {
    const row = await openKevin([dani(), mike()]);
    const reads = () => [sentTo("getJobDetail").length, api.asked.length];
    const [details = 0, lists = 0] = reads();
    const button = assignTo("Dani");
    if (!button) throw new Error("No Assign for Dani");

    act(() => {
      button.click();
      button.click();
    });
    await settle();

    expect(sentTo("assignJob").map(({ input }) => input)).toEqual([
      { params: { jobId: row.id }, body: { businessId: A, techId: DANI } },
    ]);
    expect(reads()[0]).toBeGreaterThan(details);
    expect(reads()[1]).toBeGreaterThan(lists);
  });

  it("Given Assign on a busy tech, when the API answers `tech_busy`, then the overlap question shows; Assign anyway sends `allowOverlap`, and Pick another sends nothing", async () => {
    api.answers.assignJob = ({ body }) =>
      body?.allowOverlap ? ok({ job: {}, techNotified: true }) : failed("tech_busy");
    await openKevin([dani(), carlosBusy()]);

    await press(assignTo("Carlos"));
    const question = words(busyCheck());
    await press(inCheck("Pick another tech"));
    const afterPick = { open: busyCheck() !== null, sent: sentTo("assignJob").length };
    await press(assignTo("Carlos"));
    await press(inCheck("Assign anyway"));

    expect(question).toContain("Carlos is busy then");
    expect(afterPick).toEqual({ open: false, sent: 1 });
    expect(busyCheck()).toBeNull();
    expect(bodies("assignJob")).toEqual([
      { businessId: A, techId: CARLOS },
      { businessId: A, techId: CARLOS },
      { businessId: A, techId: CARLOS, allowOverlap: true },
    ]);
  });

  it("Given a failed assign, then its reason shows, with Try again only when no answer came; after the panel closed, the page names the job", async () => {
    api.answers.assignJob = () => failed("validation_failed");
    await openKevin([dani()]);
    await press(assignTo("Dani"));
    const refused = { text: panelText(), again: inDialog("Try again") !== undefined };
    api.answers.assignJob = () => failed("service_unavailable");
    await openKevin([dani()]);
    await press(assignTo("Dani"));
    const noAnswer = panelText();
    api.sent.length = 0;
    await press(inDialog("Try again"));
    const again = bodies("assignJob");
    let answer: (value: unknown) => void = () => undefined;
    api.answers.assignJob = () =>
      new Promise((resolve) => {
        answer = resolve;
      });
    const row = await openKevin([dani()]);
    await press(assignTo("Dani"));
    await press(inDialog("Close"));
    answer(failed("job_not_open"));
    await settle();

    expect(refused.text).toContain("Couldn't assign the job");
    expect(refused.text).toContain("That tech can't take jobs now.");
    expect(refused.again).toBe(false);
    expect(noAnswer).toContain("Check your connection and try again.");
    expect(again).toEqual([{ businessId: A, techId: DANI }]);
    expect(dialog()).toBeNull();
    expect(shown()).toContain(`Couldn't assign Car key · ${`#${row.number}`}`);
  });

  it("Given an assign on its way, when its row leaves the table and it fails, then the open panel says why and the page does not", async () => {
    let answer: (value: unknown) => void = () => undefined;
    api.answers.assignJob = () => new Promise((resolve) => (answer = resolve));
    const row = await openKevin([dani()]);
    await press(assignTo("Dani"));
    api.table = () => page([]);
    await readAgain();
    const listed = words(host).includes("Kevin Brooks");

    answer(failed("validation_failed"));
    await settle();

    expect(listed).toBe(false);
    expect(panelText()).toContain("Couldn't assign the job");
    expect(panelText()).toContain("That tech can't take jobs now.");
    expect(words(host)).not.toContain(`Couldn't assign Car key · #${row.number}`);
  });

  it('Given 2 free techs, then the main button reads "Send to 2 free techs" and sends `sendOffers` once with their ids', async () => {
    const row = await openKevin([dani(), carlosBusy(), mike()]);
    const label = footerButtons().at(-1);
    const details = sentTo("getJobDetail").length;
    const button = inDialog("Send to 2 free techs");
    if (!button) throw new Error("No Send to 2 free techs");

    act(() => {
      button.click();
      button.click();
    });
    await settle();

    expect(label).toBe("Send to 2 free techs");
    expect(sentTo("sendOffers").map(({ input }) => input)).toEqual([
      {
        params: { jobId: row.id },
        body: { businessId: A, techIds: [DANI, MIKE] },
        idempotencyKey: expect.any(String),
      },
    ]);
    expect(sentTo("getJobDetail").length).toBeGreaterThan(details);
  });

  it("Given a free tech who declined, holds the job or is the caller, then they are not counted or sent", async () => {
    await openKevin([dani(), mike(), tech(SARA, "Sara", { current: true }), tech(ME, "Avi")], {
      declinedTechIds: [MIKE],
    });

    await press(inDialog("Send to 1 free tech"));

    expect(bodies("sendOffers")).toEqual([{ businessId: A, techIds: [DANI] }]);
  });

  it("Given no free tech, then the send button is not shown and busy techs can still be assigned", async () => {
    await openKevin([carlosBusy()]);
    const send = sendButton();

    await press(assignTo("Carlos"));

    expect(send).toBeUndefined();
    expect(bodies("assignJob")).toEqual([{ businessId: A, techId: CARLOS }]);
  });

  it("Given the send answers 400 for one tech, then that tech is not counted and the button shows the new count", async () => {
    api.answers.sendOffers = ({ body }) =>
      (body?.techIds as string[] | undefined)?.includes(MIKE)
        ? {
            ok: false,
            error: {
              code: "validation_failed",
              message: "Refused",
              details: [{ path: "techIds.1", message: "Not a tech who can accept" }],
            },
          }
        : ok({ job: {}, offers: [] });
    await openKevin([dani(), mike()]);

    await press(inDialog("Send to 2 free techs"));
    const label = sendButton();
    await press(inDialog("Send to 1 free tech"));

    expect(label).toBe("Send to 1 free tech");
    expect(bodies("sendOffers")).toEqual([
      { businessId: A, techIds: [DANI, MIKE] },
      { businessId: A, techIds: [DANI] },
    ]);
  });

  it('Given the send gets no answer, then "Try again" sends the same call; given `job_not_open`, then the job is read again and says it was taken', async () => {
    api.answers.sendOffers = () => failed("service_unavailable");
    await openKevin([dani(), mike()]);
    await press(inDialog("Send to 2 free techs"));
    await press(inDialog("Try again"));
    const same = bodies("sendOffers");
    api.answers.sendOffers = () => failed("job_not_open");
    await openKevin([dani(), mike()]);
    const details = sentTo("getJobDetail").length;

    await press(inDialog("Send to 2 free techs"));

    const both = { businessId: A, techIds: [DANI, MIKE] };
    expect(same).toEqual([both, both]);
    expect(sentTo("getJobDetail").length).toBeGreaterThan(details);
    expect(panelText()).toContain("This job was already taken");
    expect(inDialog("Try again")).toBeUndefined();
  });

  it("Given the send gets no answer (B698), when Try again or the button is pressed, then the same key goes; on the panel opened again, a new one", async () => {
    api.answers.sendOffers = () => failed("service_unavailable");
    await openKevin([dani(), mike()]);
    await press(inDialog("Send to 2 free techs"));
    await press(inDialog("Try again"));
    await press(inDialog("Send to 2 free techs"));
    await openKevin([dani(), mike()]);

    await press(inDialog("Send to 2 free techs"));

    const [first, ...rest] = sentTo("sendOffers").map((one) => one.input.idempotencyKey);
    expect(first).toEqual(expect.any(String));
    expect(rest.slice(0, 2)).toEqual([first, first]);
    expect(rest[2]).toEqual(expect.any(String));
    expect(rest[2]).not.toBe(first);
  });

  it("Given a send that worked (B698), when the button is pressed again on the same panel, then a new key goes", async () => {
    api.answers.sendOffers = () => ok({ job: {}, offers: [] });
    await openKevin([dani(), mike()]);
    await press(inDialog("Send to 2 free techs"));

    await press(inDialog("Send to 2 free techs"));

    const [first, second, ...more] = sentTo("sendOffers").map((one) => one.input.idempotencyKey);
    expect(more).toEqual([]);
    expect(second).toEqual(expect.any(String));
    expect(second).not.toBe(first);
  });

  it("Given Send to the free techs, when it fails after the panel moved to another job or closed, then the page names the job and why, and opening that job again takes it away", async () => {
    const answers: ((value: unknown) => void)[] = [];
    api.answers.sendOffers = () => new Promise((resolve) => answers.push(resolve));
    const first = kevin();
    const second = kevin({ customerName: "Ruth Cole", jobType: { name: "Safe", icon: "lock" } });
    api.table = () => page([first, second]);
    api.answers.getJobDetail = detailsOf([first, second]);
    api.answers.getFreeTechs = techsAnswer(dani(), mike());
    await openFresh(<JobsPage />);
    const late = (row: { number: number }, type: string) =>
      `Couldn't send ${type} · #${row.number}`;

    await press(openButton(rowOf("Kevin Brooks")));
    await press(inDialog("Send to 2 free techs"));
    await press(openButton(rowOf("Ruth Cole")));
    answers[0]?.(failed("job_not_open"));
    await settle();
    const moved = { page: words(host), panel: panelText() };
    await press(inDialog("Send to 2 free techs"));
    await press(inDialog("Close"));
    answers[1]?.({
      ok: false,
      error: {
        code: "validation_failed",
        message: "Refused",
        details: [{ path: "techIds.1", message: "Not a tech who can accept" }],
      },
    });
    await settle();
    const closed = words(host);
    await press(openButton(rowOf("Kevin Brooks")));

    expect(moved.page).toContain(late(first, "Car key"));
    expect(moved.page).toContain("This job was already taken");
    expect(moved.panel).not.toContain("Couldn't send");
    expect(closed).toContain(late(second, "Safe"));
    expect(closed).toContain("Open the job to send it again.");
    expect(words(host)).not.toContain(late(first, "Car key"));
    expect(words(host)).toContain(late(second, "Safe"));
  });

  it("Given a send that went out after the panel closed, or one that failed in business A before a move to B, then the page says nothing", async () => {
    const answers: ((value: unknown) => void)[] = [];
    api.answers.sendOffers = () => new Promise((resolve) => answers.push(resolve));
    await openKevin([dani()]);
    await press(inDialog("Send to 1 free tech"));
    await press(inDialog("Close"));
    answers[0]?.(ok({ job: {}, offers: [] }));
    await settle();
    const sent = shown();
    await press(openButton(rowOf("Kevin Brooks")));
    await press(inDialog("Send to 1 free tech"));
    auth.businesses = { [B]: OWNER };
    await renderAgain();
    answers[1]?.(failed("internal"));
    await settle();

    expect(answers).toHaveLength(2);
    expect(sent).not.toContain("Couldn't send");
    expect(shown()).not.toContain("Couldn't send");
  });

  it("Given the techs fail to load, then only that section says so, with Try again", async () => {
    const row = kevin();
    api.table = () => page([row]);
    api.answers.getJobDetail = detailsOf([row]);
    api.answers.getFreeTechs = () => failed("internal");
    await openFresh(<JobsPage />);
    await press(openButton(rowOf("Kevin Brooks")));
    const part = section("Who can take it");
    const broken = words(part);
    const rest = words(section("Details"));
    api.answers.getFreeTechs = techsAnswer(dani());

    await press(named(part ?? document.createElement("p"), "Try again"));

    expect(broken).toContain("Couldn't load the techs.");
    expect(rest).toContain("88 Elm St");
    expect(panelText()).not.toContain("Couldn't load the techs.");
    expect(techRow("Dani")).toBeDefined();
  });

  it("Given Assign tech in a row, then the panel opens on that job and nothing is sent", async () => {
    const row = kevin();
    api.table = () => page([row]);
    api.answers.getJobDetail = detailsOf([row]);
    api.answers.getFreeTechs = techsAnswer(dani());
    await openFresh(<JobsPage />);

    await press(named(rowOf("Kevin Brooks"), "Assign tech to Kevin Brooks"));

    expect(words(dialog()?.querySelector("h2"))).toBe("Kevin Brooks");
    expect(assignTo("Dani")?.disabled).toBe(false);
    expect(sentTo("getFreeTechs").map(({ input }) => input.params)).toEqual([{ jobId: row.id }]);
    expect(sentTo("assignJob")).toEqual([]);
    expect(sentTo("sendOffers")).toEqual([]);
  });

  it("Given a job a tech gave back, then the panel says who gave it back and their reason", async () => {
    await openKevin([dani()], {
      givenBack: { techName: "Mike", reason: "My van broke down", at: "2026-12-22T20:00:00.000Z" },
    });

    expect(panelText()).toMatch(/Mike gave this job back/);
    expect(panelText()).toContain("My van broke down");
  });
});
