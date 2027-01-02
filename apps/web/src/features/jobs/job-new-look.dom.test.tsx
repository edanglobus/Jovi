// Spec: agent-os/specs/2026-12-28-1400-servlex-look (The job page; B905). Design:
// design/v4/servlex-look/14-web.webp ("One job"), 36-questions-and-side-panels-web.webp, 9-tech.webp (close).
// The whole Jobs page with its hooks in happy-dom, the look switched on. Now is 2:10 PM, Tuesday
// Dec 22 2026, Chicago.
import type { JobDetail, JobsTableRow, TeamMember } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLOSER, closeAnswers, ME, omar, typeInto } from "../../../test/close-job.fake";
import {
  A,
  api,
  auth,
  CARLOS_PHONE,
  canceledJob,
  DANI,
  detailsOf,
  dialog,
  doneJob,
  failed,
  footerButtons,
  kevin,
  linda,
  MIKE,
  moneyPreview,
  named,
  ok,
  openButton,
  openFresh,
  page,
  press,
  readAgain,
  rowOf,
  sentTo,
  settle,
  setUp,
  sharePreview,
  shown,
  tearDown,
  tech,
  techsAnswer,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);
const look = vi.hoisted(() => ({ setting: "on" }));
vi.mock("../../config", () => ({ getConfig: () => ({ EXPO_PUBLIC_NEW_LOOK: look.setting }) }));

const EVERY = [...CLOSER, "job.update_status"];

async function openJob(row: JobsTableRow, parts: Partial<JobDetail> = {}) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName ?? row.jobType.name)));
  return row;
}
const mine = (parts: Partial<JobsTableRow> = {}) =>
  omar({ techId: ME, techName: "Sam Carter", ...parts });

const panel = () => dialog() as HTMLElement;
const text = (one: Element | null | undefined) => words(one);
const tabs = () => [...panel().querySelectorAll<HTMLElement>('[role="tab"]')];
/** The part that shows. */
const part = () =>
  [...panel().querySelectorAll<HTMLElement>('[role="tabpanel"]')].find(
    (one) => !one.hasAttribute("hidden") && !one.hasAttribute("data-hidden"),
  ) as HTMLElement;
async function go(name: string) {
  await press(tabs().find((one) => text(one) === name));
  await settle();
}
/** The rows of a card: what it is and what it says. */
const facts = (scope: Element = part()) =>
  Object.fromEntries(
    [...scope.querySelectorAll("dl > div")].map((one) => [
      text(one.querySelector("dt")),
      text(one.querySelector("dd")),
    ]),
  );
const line = () =>
  part().querySelector('[role="img"][aria-label*="Next: "]')?.getAttribute("aria-label");
const questions = () => document.querySelectorAll('[aria-modal="true"]:not([data-drawer])');
const question = () =>
  document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]:not([data-drawer])');
const inQuestion = (name: string) => named(question() as HTMLElement, name);

const owner = (userId: string, name: string): TeamMember => ({
  userId,
  name,
  phone: null,
  roleKey: "owner",
  roleName: "Owner",
  manages: true,
  takesJobs: true,
  active: true,
  techPercent: null,
  percentInUse: 35,
  openJobs: 1,
  loginEmail: null,
  notes: null,
});
const NO_PERCENT = {
  jobPercent: null,
  followPercent: 35,
  techName: "Sam Carter",
  percent: 0,
  quotedPriceCents: 13_000,
  partsCents: 0,
  split: null,
};

beforeEach(() => {
  setUp();
  look.setting = "on";
  auth.businesses = { [A]: EVERY };
  auth.userId = ME;
  closeAnswers();
  api.answers.getFreeTechs = techsAnswer(
    tech(ME, "Sam Carter"),
    tech(DANI, "Dani"),
    tech(MIKE, "Mike"),
  );
  api.answers.previewJobPercent = sharePreview;
  api.answers.previewJobCorrection = () => ok({ preview: moneyPreview() });
  api.answers.moveJobStatus = () => ok({ job: {} });
});
afterEach(tearDown);

describe("a job's panel in the new look", () => {
  it("Given the setting is off, then the panel is today's", async () => {
    look.setting = "off";
    await openJob(linda());
    expect(tabs()).toEqual([]);
  });

  it("Given a job, then it has Job, Money, Parts and photos, and History, and opens on Job; another job opens on Job too", async () => {
    await openJob(linda());
    expect(tabs().map(text)).toEqual(["Job", "Money", "Parts, photos", "History"]);
    expect(tabs()[0]?.getAttribute("aria-selected")).toBe("true");
    await go("History");
    expect(tabs()[3]?.getAttribute("aria-selected")).toBe("true");

    await openJob(kevin());

    expect(tabs()[0]?.getAttribute("aria-selected")).toBe("true");
  });

  it("Given a tech on the way and late, then the line says how far it is, late is under the name, and the button calls the tech", async () => {
    await openJob(linda(), { techPhone: CARLOS_PHONE, lateSince: "2026-12-22T19:30:00.000Z" });
    expect(line()).toMatch(/^On the way.*Next: Arrived$/);
    expect(text(panel().querySelector("header, h2")?.parentElement)).toContain(
      "Carlos is 40 min late",
    );
    const call = [...panel().querySelectorAll("footer a")].find(
      (one) => text(one) === "Call Carlos",
    );
    expect(call?.getAttribute("href")).toBe(`tel:${CARLOS_PHONE}`);
    expect(facts()).toMatchObject({ "Price told": "$320" });
    expect(facts().Tech).toContain("Carlos Mendez");
    expect(facts().Job).toContain("Smart lock install");
  });

  it("Given a job with no tech, then who can take it comes first, the first free on top and I'll take it last, and Give sends it", async () => {
    await openJob(kevin());
    const list = part().querySelector("section") as HTMLElement;
    expect(text(list.querySelector("h3"))).toBe("Who can take it");
    const people = [...list.querySelectorAll("li")].map(text);
    expect(people[0]).toMatch(/^D?Dani Free first/);
    expect(people.at(-1)).toMatch(/^(SC)?I'll take it/);
    expect(line()).toBeUndefined();

    await press(named(list, "Give it to Dani"));

    expect(sentTo("assignJob")[0]?.input.body).toMatchObject({ techId: DANI });
  });

  it("Given a tech who can still change, when Change is pressed, then the list is in its place with a way back", async () => {
    await openJob(linda());
    await press(named(part(), "Change tech"));
    expect(shown()).toContain("Keep Carlos");
    expect(named(part(), "Move it to Mike") ?? named(part(), "Give it to Mike")).toBeDefined();
  });

  it("Given what to know before going in, then it stands on the first tab; with none it can be added", async () => {
    await openJob(kevin());
    expect(text(part())).toContain("Before you go in");
    expect(text(part())).toContain("No note yet");
    expect(named(part(), "Add a note")).toBeDefined();
  });

  it("Given a canceled job, then the line is gone and the head says it was canceled", async () => {
    await openJob(canceledJob());
    expect(line()).toBeUndefined();
    expect(text(panel())).toContain("Canceled");
  });
});

describe("what today's panel says too", () => {
  it("Given an open job whose length nobody set, then its time says no length (B1024)", async () => {
    await openJob(linda());
    expect(facts().Time).toBe("Today, 1:30 PM");
  });

  it("Given a job offered to techs, then it says who was asked", async () => {
    await openJob(kevin({ status: "offered" }), {
      openOffers: [
        { techId: DANI, techName: "Dani", sentAt: "2026-12-22T20:06:00.000Z" },
        { techId: MIKE, techName: "Mike", sentAt: "2026-12-22T20:06:00.000Z" },
      ] as JobDetail["openOffers"],
    });
    expect(facts().Asked).toBe("Dani, Mike");
  });

  it("Given a job closed before its day, then the head has the close and Time the day it was for", async () => {
    await openJob(doneJob(), {
      scheduledAt: "2026-12-27T21:00:00.000Z",
      timeline: [
        {
          fromStatus: "arrived",
          toStatus: "done",
          at: "2026-12-22T19:00:00Z",
          byName: "Dana Stone",
        },
      ],
    });
    expect(text(panel())).toContain("Closed today, 1:00 PM, by Dana Stone");
    expect(facts().Time).toContain("Dec 27");
  });

  it("Given no price but a usual range, then Money says the range", async () => {
    const row = kevin({ quotedPriceCents: null });
    await openJob(row, {
      jobType: {
        ...row.jobType,
        priceMinCents: 9_000,
        priceMaxCents: 15_000,
        durationMinutes: 60,
      } as JobDetail["jobType"],
    });
    await go("Money");
    expect(facts()).toMatchObject({ "Price told": "No price yet", "Price range": "$90 to $150" });
  });

  it("Given a canceled job, then Money still says the price that was told", async () => {
    await openJob(canceledJob({ quotedPriceCents: 9_000 }));
    await go("Money");
    expect(facts()).toEqual({ "Price told": "$90" });
  });

  it("Given a person who may not see customers, then nothing says who it is or what they said", async () => {
    auth.businesses = { [A]: EVERY.filter((one) => one !== "customer.view") };
    await openJob(linda({ customerName: null }), { customer: null });
    expect(text(panel())).not.toMatch(/Before you go in|Message|Directions/);
  });

  it("Given the tech's part is being changed, when another tab is opened, then the change is dropped", async () => {
    await openJob(linda());
    await go("Money");
    await press(named(part(), "Change what the tech keeps"));
    expect(footerButtons()).toContain("Save share");
    await go("History");
    expect(footerButtons()).not.toContain("Save share");
  });
});

describe("the other tabs", () => {
  it("Given a tech's open job, then Money shows what they keep and what would be left, with Change", async () => {
    await openJob(linda());
    await go("Money");
    expect(facts()["Price told"]).toMatch(/^\$320/);
    expect(Object.keys(facts()).join()).toContain("keeps");
    expect(named(part(), "Change what the tech keeps")).toBeDefined();
  });

  it("Given who may not see the split, then Money still says the price that was told", async () => {
    auth.businesses = { [A]: EVERY.filter((one) => one !== "team.manage") };
    await openJob(linda());
    await go("Money");
    expect(facts()).toEqual({ "Price told": "$320" });
  });

  it("Given an open job, then Parts and photos says when they come", async () => {
    await openJob(linda());
    await go("Parts, photos");
    expect(text(part())).toContain("No parts yet. The tech adds them when closing the job.");
    expect(text(part())).toContain("No photos yet.");
  });

  it("Given a closed job, then the head says when, Money has the split, and nothing says a photo is coming", async () => {
    await openJob(doneJob());
    await go("Money");
    expect(text(part())).toContain("$");
    await go("Parts, photos");
    expect(text(part())).toContain("No photo on this job.");
    expect(text(part())).not.toContain("yet");
  });

  it("Given History, then each step has who and when, newest first, and a person who left has no name", async () => {
    await openJob(linda(), {
      timeline: [
        { fromStatus: null, toStatus: "new", at: "2026-12-22T14:12:00Z", byName: "Sam Carter" },
        { fromStatus: "new", toStatus: "accepted", at: "2026-12-22T15:15:00Z", byName: null },
        {
          fromStatus: "accepted",
          toStatus: "on_the_way",
          at: "2026-12-22T19:30:00Z",
          byName: "Carlos Mendez",
        },
      ],
    });
    await go("History");
    expect([...part().querySelectorAll("li")].map(text)).toEqual([
      "Carlos is on the way 1:30 PM",
      "Accepted 9:15 AM",
      "Sam added the job 8:12 AM",
    ]);
  });
});

describe("Edit job (B959, picture 50)", () => {
  it("Given Edit job is pressed, then the form says whose job it is, and only what changed is sent", async () => {
    await openJob(omar({ status: "accepted", techId: MIKE, techName: "Mike Reyes" }));
    await press(named(panel(), "Edit job"));
    expect(text(panel())).toContain("Edit Omar");
    expect(text(panel())).toContain("Mike has it");
    expect(text(panel())).toContain("Mike gets a message when you save.");
    for (const one of ["What is it?", "When?", "Price told"]) expect(text(panel())).toContain(one);
    typeInto("Price", "210");
    await settle();
    await press(named(panel(), "Save changes"));
    expect((sentTo("editJob").at(-1)?.input as { body: object } | undefined)?.body).toEqual({
      businessId: A,
      quotedPriceCents: 21000,
    });
  });
});

describe("the owner's own job", () => {
  it("Given it is accepted, then On my way is the button and moves it once; on the way it is I'm here", async () => {
    await openJob(mine({ status: "accepted" }));
    const main = named(panel().querySelector("footer") as HTMLElement, "On my way");
    await act(async () => {
      main?.click();
      main?.click();
    });
    await settle();
    expect(sentTo("moveJobStatus").map(({ input }) => input.body?.status)).toEqual(["on_the_way"]);

    await openJob(mine({ status: "on_the_way" }));
    expect(footerButtons().at(-1)).toBe("I'm here");
  });

  it("Given the step can't be saved, then a sentence says so over the tabs", async () => {
    api.answers.moveJobStatus = () => failed("internal_error");
    await openJob(mine({ status: "accepted" }));
    await press(named(panel(), "On my way"));
    await settle();
    expect(text(panel())).toContain("We couldn't save that step. Try again.");
  });

  it("Given Money, then it shows no split", async () => {
    // Only the team says who is an owner: their part is 0%, as a tech's can be.
    api.answers.listMembers = () => ok({ members: [owner(ME, "Sam Carter")] });
    api.answers.previewJobPercent = ({ params }) =>
      ok({ preview: { ...NO_PERCENT, jobId: params?.jobId } });
    await openJob(mine({ status: "accepted" }));
    await go("Money");
    expect(facts()).toEqual({ "Price told": "$130", "Goes to the business": "$130.00" });
  });

  it("Given Close the job, then it asks only how the customer paid, and the answer closes it", async () => {
    await openJob(mine());
    await press(named(panel(), "Close the job"));
    expect(questions()).toHaveLength(1);
    expect(text(question())).toContain("How did Omar pay $130?");
    expect(text(question())).toContain("You did this job, so all of it goes to the business");
    expect(question()?.querySelectorAll("input")).toHaveLength(0);

    await press(inQuestion("Cash"));
    await settle();

    expect(sentTo("closeJob")[0]?.input.body).toMatchObject({
      amountCents: 13_000,
      paymentMethod: "cash",
      techId: ME,
    });
    expect(question()).toBeNull();
    expect(text(panel())).toContain("The job is closed.");
  });

  it("Given any way to pay, then it is one press, with no Other, and the press closes it", async () => {
    await openJob(mine());
    await press(named(panel(), "Close the job"));
    expect(inQuestion("Other")).toBeUndefined();
    await press(inQuestion("Venmo"));
    await settle();
    expect(sentTo("closeJob")[0]?.input.body).toMatchObject({ paymentMethod: "venmo" });
  });

  it.each([["The amount was different"], ["Parts used"], ["Photo or note"]])(
    "Given %s is pressed, then the whole form opens with all it can save",
    async (name) => {
      await openJob(mine());
      await press(named(panel(), "Close the job"));
      await press(inQuestion(name));
      expect(question()).toBeNull();
      for (const label of [
        "Price",
        "Tax",
        "Parts",
        "Photo of the finished work",
        "Good to know next time",
      ])
        expect(text(panel())).toContain(label);
      expect(named(panel(), "Add a part") !== undefined).toBe(name === "Parts used");
    },
  );

  it("Given no price was told, then the whole form opens at once", async () => {
    await openJob(mine({ quotedPriceCents: null }));
    await press(named(panel(), "Close the job"));
    expect(question()).toBeNull();
    expect(text(panel())).toContain("Price");
  });

  it("Given no price was told, when the price is typed, then the form stays until it is sent", async () => {
    await openJob(mine({ quotedPriceCents: null }));
    await press(named(panel(), "Close the job"));
    typeInto("Price", "1");
    await settle();
    expect(question()).toBeNull();
    typeInto("Price", "150");
    await settle();
    expect(question()).toBeNull();
    expect(text(panel())).toContain("$150.00");
  });

  it("Given a note was typed and Back pressed, when Close the job is pressed again, then the form shows it", async () => {
    await openJob(mine());
    await press(named(panel(), "Close the job"));
    await press(inQuestion("Photo or note"));
    typeInto("Good to know next time (optional)", "Side gate sticks");
    await press(named(panel(), "Cancel"));
    await press(named(panel(), "Close the job"));
    expect(question()).toBeNull();
    expect(panel().querySelector("textarea")?.value).toBe("Side gate sticks");
  });

  it("Given nothing more was said, when Cancel is pressed, then the question comes again", async () => {
    await openJob(mine());
    await press(named(panel(), "Close the job"));
    await press(inQuestion("Cancel"));
    expect(question()).toBeNull();
    await press(named(panel(), "Close the job"));
    expect(text(question())).toContain("How did Omar pay $130?");
  });

  it("Given parts cost more than the price, when it closed, then the blue card says so in words, with no minus", async () => {
    const works = api.answers.closeJob as (input: never) => { value: { close: { money: object } } };
    api.answers.closeJob = (input) => {
      const answer = works(input as never);
      Object.assign(answer.value.close.money, {
        amountCents: 0,
        techShareCents: 0,
        businessShareCents: 0,
        balanceChangeCents: 0,
      });
      return answer;
    };
    await openJob(mine());
    await press(named(panel(), "Close the job"));
    await press(inQuestion("Cash"));
    await settle();
    const card = [...panel().querySelectorAll('[role="status"]')].find((one) =>
      text(one).includes("closed"),
    );
    expect(text(card)).not.toMatch(/-\$|\$0\.00/);
  });

  it("Given a step failed and the job moved on since, then the sentence is gone", async () => {
    api.answers.moveJobStatus = () => failed("internal_error");
    const row = await openJob(mine({ status: "accepted" }));
    await press(named(panel(), "On my way"));
    await settle();
    expect(text(panel())).toContain("We couldn't save that step.");
    api.answers.getJobDetail = detailsOf([{ ...row, status: "on_the_way" }]);
    await readAgain();
    expect(text(panel())).not.toContain("We couldn't save that step.");
  });

  it("Given On my way is pressed, then the focus stays on the button, which now says I'm here", async () => {
    const row = await openJob(mine({ status: "accepted" }));
    const main = named(panel().querySelector("footer") as HTMLElement, "On my way");
    main?.focus();
    api.answers.getJobDetail = detailsOf([{ ...row, status: "on_the_way" }]);
    await press(main);
    await settle();
    expect(text(document.activeElement)).toBe("I'm here");
  });

  // Seen in QA: the second press of a fast double press also said "I'm here".
  it("Given a fast double press on On my way, then I'm here isn't pressed by it, and later it can be", async () => {
    const row = await openJob(mine({ status: "accepted" }));
    api.answers.getJobDetail = detailsOf([{ ...row, status: "on_the_way" }]);
    const steps = () => sentTo("moveJobStatus").map(({ input }) => input.body?.status);
    await press(named(panel(), "On my way"));
    await settle();
    await press(named(panel(), "I'm here"));
    expect(steps()).toEqual(["on_the_way"]);
    const later = Date.now() + 700;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => later);
    await press(named(panel(), "I'm here"));
    await settle();
    expect(steps()).toEqual(["on_the_way", "arrived"]);
    clock.mockRestore();
  });

  it("Given the close fails, then the question stays with why, and Try again closes it", async () => {
    const works = api.answers.closeJob;
    api.answers.closeJob = () => failed("internal_error");
    await openJob(mine());
    await press(named(panel(), "Close the job"));
    await press(inQuestion("Card"));
    await settle();
    expect(text(question())).toContain("Couldn't close the job");
    if (works) api.answers.closeJob = works;
    await press(inQuestion("Try again"));
    await settle();
    expect(question()).toBeNull();
    expect(sentTo("closeJob").at(-1)?.input.body).toMatchObject({ paymentMethod: "card" });
  });

  it("Given a tech's job that the owner closes, then the form of today opens: there is more to say", async () => {
    await openJob(omar());
    await press(named(panel(), "Close the job"));
    expect(question()).toBeNull();
    expect(text(panel())).toContain("How");
    await press(
      [...panel().querySelectorAll<HTMLElement>('[role="radio"]')].find(
        (one) => text(one) === "Cash",
      ),
    );
    expect(text(panel())).toContain("Dani has it");
  });
});
