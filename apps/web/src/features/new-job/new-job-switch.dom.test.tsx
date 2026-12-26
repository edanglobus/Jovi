// Spec: agent-os/specs/2026-12-23-1530-new-job-business-change (B519): the working business changes
// from A to B while New job of A is being sent. Markup assumed: see test/new-job.fake.ts; a late
// answer is a Banner (`role="alert"`) in the page, outside the panel.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  asked,
  B,
  bodyOf,
  buttonIn,
  clean,
  client,
  DANI,
  draftKey,
  failed,
  fillJob,
  OWNER,
  ok,
  open,
  openNewJob,
  panel,
  pick,
  press,
  pressButton,
  pressMain,
  type Result,
  render,
  settle,
  setUp,
  shownIn,
  tearDown,
  text,
  theJob,
  type,
  writes,
} from "../../../test/new-job.fake";
import { loadNewJob } from "./index";

vi.mock("../../api", async () => (await import("../../../test/new-job-api.fake")).apiModule);
vi.mock("../auth", async () => (await import("../../../test/new-job-api.fake")).authModule);

beforeAll(loadNewJob);
beforeEach(() => {
  setUp();
  const named = (id: string, name: string) => ({ id, name, owner: true, features: [] });
  client.setQueryData(["shell", "businesses"], {
    businesses: [named(A, "Ace Locks"), named(B, "Bolt Locks")],
  });
});
afterEach(tearDown);

// The number is built, never written, so the raw color check skips it.
const MADE = `Drain cleaning · #${theJob.number} · Ace Locks`;
const NOT_MADE = "Drain cleaning · Ace Locks";

const banners = () =>
  [...document.querySelectorAll<HTMLElement>('main [role="alert"]')].map((one) => ({
    title: clean(one.querySelector("p")),
    line: clean(one.querySelectorAll("p")[1]),
    node: one,
  }));
const said = () => banners().map(({ title, line }) => `${title}: ${line}`);

/** Holds the next answer of a route until it is given. */
function hold(route: string) {
  let give: (result: Result) => void = () => undefined;
  api.answers[route] = () =>
    new Promise<Result>((resolve) => {
      give = resolve;
    });
  return async (result: Result) => {
    give(result);
    await settle();
  };
}

const switchTo = (businessId: string) => render({ [businessId]: OWNER });

/** A whole job sent in A; its last call waits when the business becomes B. */
async function sendThenSwitch(route: string, who?: "Dani Reyes") {
  const answer = hold(route);
  await open({ [A]: OWNER });
  await fillJob();
  if (who) {
    await pick("who", "One tech");
    await pick("who", who);
  }
  await pressMain();
  await switchTo(B);
  return answer;
}

describe("The job was made", () => {
  it("Given the switch, when the offer finds no tech, then the page says the job by type, number and business, and that no tech can take it; B's form is empty and says nothing of it", async () => {
    const answer = await sendThenSwitch("sendOffers");

    await answer(failed("no_techs"));

    expect(said()).toEqual([
      `${MADE}: The job was created, but no tech is available to take it now.`,
    ]);
    expect(shownIn("phone")).toBe("");
    expect(text()).not.toContain("The job was created");
  });

  it.each([
    ["internal", "The job was created, but it wasn't assigned. internal"],
    ["tech_busy", "The job was created, but it overlaps another job."],
  ])(
    "Given the switch, when the assign answers %s, then the page says the job was created but not assigned",
    async (code, line) => {
      const answer = await sendThenSwitch("assignJob", "Dani Reyes");

      await answer(failed(code));

      expect(bodyOf("assignJob")).toMatchObject({ techId: DANI, businessId: A });
      expect(said()).toEqual([`${MADE}: ${line}`]);
      expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    },
  );

  // Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
  it.each([
    ["sendOffers", undefined, "sent"],
    ["assignJob", "Dani Reyes", "assigned"],
  ] as const)(
    "Given a new job that was created and whose send or assign got no answer, then the page says it can't tell if it went out (%s)",
    async (route, who, done) => {
      const answer = await sendThenSwitch(route, who);

      await answer(failed("service_unavailable"));

      expect(said()).toEqual([
        `${MADE}: The job was created, but we can't tell if it was ${done}: no connection.`,
      ]);
    },
  );

  it("Given the switch and a made job with no tech, then A's draft is gone and the lists are read again", async () => {
    const answer = await sendThenSwitch("sendOffers");
    const before = sessionStorage.getItem(draftKey());
    const readAgain = vi.spyOn(client, "invalidateQueries");

    await answer(failed("no_techs"));

    expect(before).not.toBeNull();
    expect(sessionStorage.getItem(draftKey())).toBeNull();
    // The calendar's reads are under "jobs" (B504).
    expect(readAgain.mock.calls.map(([one]) => one?.queryKey)).toEqual([
      ["dashboard"],
      ["jobs"],
      ["customers"],
    ]);
  });

  it("Given the switch, when the job is made and given out, then no banner shows and B's form stays open", async () => {
    const answer = await sendThenSwitch("assignJob", "Dani Reyes");

    await answer(ok({ job: theJob, techNotified: true }));

    expect(said()).toEqual([]);
    expect(panel()).not.toBeNull();
    expect(sessionStorage.getItem(draftKey())).toBeNull();
  });
});

describe("The job was not made", () => {
  it.each([
    ["internal", "We couldn't create the job. internal"],
    ["open_job_exists", "We couldn't create the job. This customer already has an open job"],
    ["validation_failed", "We couldn't create the job. Some fields need a fix."],
    ["service_unavailable", "No connection, so the job may not be created."],
  ])(
    "Given the switch, when Create job answers %s, then the page says so with the job type and business, and A's draft stays",
    async (code, line) => {
      const answer = await sendThenSwitch("createJob");

      await answer(failed(code));

      expect(said()).toEqual([`${NOT_MADE}: ${line}`]);
      expect(sessionStorage.getItem(draftKey())).toContain("412 7th Ave");
    },
  );
});

describe("The banner", () => {
  it("Given B's form is closed before the answer, when the late failure lands, then the banner still shows, and Close takes it away", async () => {
    const answer = await sendThenSwitch("sendOffers");
    await pressButton("Cancel");
    const closed = panel() === null;

    await answer(failed("no_techs"));
    const [shown] = banners();
    await press(buttonIn(shown?.node ?? null, "Close"));

    expect(closed).toBe(true);
    expect(shown?.title).toBe(MADE);
    expect(said()).toEqual([]);
  });

  it("Given two late failures, then each has its banner, newest first", async () => {
    const first = await sendThenSwitch("sendOffers");
    await first(failed("no_techs"));
    await pressButton("Cancel");
    const second = await sendThenSwitch("createJob");

    await second(failed("internal"));

    expect(banners().map(({ title }) => title)).toEqual([NOT_MADE, MADE]);
  });

  it("Given no switch, when a send fails, then the drawer says it and the page has no banner", async () => {
    api.answers.sendOffers = () => failed("no_techs");
    await open({ [A]: OWNER });
    await fillJob();

    await pressMain();

    expect(text()).toContain("The job was created, but no tech is available");
    expect(said()).toEqual([]);
  });
});

describe("Permissions", () => {
  it("Given the switch, then the offer still goes with A's `businessId` and nothing is sent in B", async () => {
    const answer = await sendThenSwitch("createJob");

    await answer(ok({ job: theJob, customer: null }));

    expect(writes()).toEqual(["createJob", "sendOffers"]);
    expect([bodyOf("createJob"), bodyOf("sendOffers")].map((one) => one?.businessId)).toEqual([
      A,
      A,
    ]);
    expect(asked("createJob")).toHaveLength(1);
  });

  it("Given a late failure, then the banner has no customer name, phone or address", async () => {
    const answer = hold("sendOffers");
    await render({ [A]: OWNER });
    await openNewJob();
    await fillJob();
    await type("customerName", "Maria Lopez");
    await pressMain();
    await switchTo(B);

    await answer(failed("no_techs"));

    expect(said()).toHaveLength(1);
    expect(said().join()).not.toMatch(/maria|lopez|555|7th ave/i);
  });
});
