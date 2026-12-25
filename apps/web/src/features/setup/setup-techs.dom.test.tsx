// Setup step 4 (B472): techs or alone, the default tech share with an example, and what Continue sends in
// which order. Spec: agent-os/specs/2026-12-23-1430-web-setup-last-steps. Design:
// design/v4/onboarding/web-setup-4-techs-and-share.png. "I work alone" is saved since B537:
// agent-os/specs/2026-12-23-2030-business-keeps-trade. Real router, gate and session; how to find things
// on the page is in test/setup-pages.fake.tsx.
import { type Cents, DEFAULT_LOCALE, exampleSplit, formatMoney } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  atPath,
  atReady,
  atStep3,
  atStep4,
  B,
  BUSY,
  businessOf,
  button,
  C,
  callsOf,
  choice,
  type Failure,
  fail,
  field,
  hasBusiness,
  hold,
  isOff,
  isPicked,
  lines,
  nameOf,
  noteOf,
  open,
  openStep3,
  openStep4,
  type Page,
  pickChoice,
  pictureTypes,
  press,
  pressContinue,
  preview,
  reload,
  settle,
  setUp,
  setupCalls,
  share,
  shown,
  shows,
  step4,
  tearDown,
  trades,
  typeShare,
  until,
  words,
  world,
  writes,
} from "../../../test/setup-pages.fake";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

vi.setConfig({ testTimeout: 20_000 });

const TECHS = "I have techs";
const ALONE = "I work alone";
const SAVE = "setBusinessSplit";
const WORKS = "updateBusinessDetails";
const CONFIRM = "confirmGetStartedSetup";
const NO_ANSWER = "We can't tell if this worked. Check your connection and try again.";
const WRONG = "Type a whole number from 0 to 100.";
const atInvite = (page: Page) => atPath(page, "/setup/invite");
const sentShares = () => callsOf(SAVE).map((one) => one.body.defaultTechPercent);
const sentAlone = () => callsOf(WORKS).map((one) => one.body);
const money = (cents: Cents) => formatMoney(cents, DEFAULT_LOCALE, "USD", { trimZeroCents: true });

beforeEach(setUp);
afterEach(tearDown);

describe("step 4, techs or alone", () => {
  it('Given a new business, then "I have techs" is picked, the share is 35%, "Step 4 of 5" shows, and there is no sidebar', async () => {
    await openStep4();

    expect([isPicked(TECHS), isPicked(ALONE)]).toEqual([true, false]);
    expect(share()).toBe("35");
    expect(shown()).toContain("Step 4 of 5");
    expect(document.querySelector("main h1")?.textContent).toBe("Do you work with techs?");
    expect(document.querySelector("nav")).toBeNull();
  });

  it.each([0, 35, 45, 100])(
    "Given a share of %s%, then the example is the same as the split rule gives",
    async (percent) => {
      await openStep4();
      const { techShare, businessKeeps } = exampleSplit(percent);

      await typeShare(String(percent));

      const picture = words(preview());
      expect(picture).toContain("A $300 job with $40 in parts");
      expect(picture).toMatch(/Parts, back to whoever paid ?\$40/);
      expect(picture.replace(/ /g, "")).toContain(
        `Yourtech,${percent}%of$260${money(techShare)}Youkeep${money(businessKeeps)}`,
      );
    },
  );

  it("Given a wrong typed share, then the example shows the saved one", async () => {
    await openStep4(45);

    await typeShare("abc");

    expect(words(preview())).toContain("Your tech, 45% of $260");
  });

  it("Given − or + is pressed, then the share moves by 5 and stays within 0 and 100", async () => {
    await openStep4();
    const seen: (string | undefined)[] = [];

    await press("Raise share");
    seen.push(share());
    await press("Lower share");
    await press("Lower share");
    seen.push(share());
    await typeShare("98");
    await press("Raise share");
    seen.push(share());
    await typeShare("3");
    await press("Lower share");
    seen.push(share());

    expect(seen).toEqual(["40", "30", "100", "0"]);
  });

  it("Given 50% is pressed, then it is 50", async () => {
    await openStep4();
    const offered = ["30%", "35%", "40%", "50%"].filter((name) => button(name));

    await press("50%");

    expect(offered).toEqual(["30%", "35%", "40%", "50%"]);
    expect(share()).toBe("50");
  });

  it("Given a share of 45%, when Continue is pressed, then the business default is 45%, then `worksAlone` false is saved, then the setup is confirmed, then step 5 opens", async () => {
    const page = await openStep4();
    await typeShare("45");

    await pressContinue();

    await atInvite(page);
    expect(businessOf(A).percent).toBe(45);
    expect(writes()).toEqual([SAVE, WORKS, CONFIRM]);
    expect(sentAlone()).toEqual([{ worksAlone: false }]);
    expect(callsOf(CONFIRM)[0]?.body).toEqual({ businessId: A });
    expect(page.search()).toEqual({ businessId: A });
  });

  it("Given nothing changed, when Continue is pressed, then the shown share is sent and confirmed", async () => {
    const page = await openStep4();

    await pressContinue();

    await atInvite(page);
    expect(sentShares()).toEqual([35]);
    expect(writes()).toEqual([SAVE, WORKS, CONFIRM]);
  });

  it.each(["", "101", "12.5", "some"])(
    'Given the share "%s", when Continue is pressed, then the line shows and nothing is sent',
    async (typed) => {
      const page = await openStep4();
      await typeShare(typed);

      await pressContinue();

      await shows(WRONG);
      expect(noteOf(field("Tech share"))).toContain(WRONG);
      expect(writes()).toEqual([]);
      expect(page.path()).toBe("/setup/techs");
    },
  );

  it('Given "I work alone", then the share is hidden and the example has no tech line; when Continue is pressed, then no share is sent, `worksAlone` true is saved, then the setup is confirmed, then Ready opens with only the business in its address', async () => {
    const page = await openStep4();

    await pickChoice(ALONE);
    const [hidden, picture] = [share(), words(preview())];
    await pressContinue();

    await atReady(page);
    expect(hidden).toBeUndefined();
    expect(picture).toMatch(/You keep ?\$260/);
    expect(picture).not.toContain("Your tech");
    expect(writes()).toEqual([WORKS, CONFIRM]);
    expect(sentAlone()).toEqual([{ worksAlone: true }]);
    expect(page.search()).toEqual({ businessId: A });
  });

  it.each([
    ["alone", true, [CONFIRM]],
    ["with techs", false, [SAVE, CONFIRM]],
  ] as const)(
    "Given the picked answer is already saved (%s), when Continue is pressed, then `worksAlone` is not sent",
    async (_case, worksAlone, sent) => {
      const page = await openStep4(35, { worksAlone });
      const picked = [isPicked(ALONE), isPicked(TECHS)];

      await pressContinue();

      await (worksAlone ? atReady(page) : atInvite(page));
      expect(picked).toEqual([worksAlone, !worksAlone]);
      expect(writes()).toEqual(sent);
    },
  );

  it.each([
    [ALONE, "is refused", BUSY],
    [ALONE, "gets no answer", "lost"],
    [TECHS, "is refused", BUSY],
  ] as [string, string, Failure][])(
    'Given "%s" and `worksAlone` %s, then the line shows, the choice stays, no confirm is sent and the page stays; when Continue is pressed again, then it is sent again',
    async (picked, _case, failure) => {
      const page = await openStep4();
      await pickChoice(picked);
      fail(WORKS, failure);

      await pressContinue();
      await until(() => expect(lines()).toMatch(/try again/i));
      const kept = [isPicked(picked), page.path(), callsOf(CONFIRM).length];
      await pressContinue();

      await (picked === ALONE ? atReady(page) : atInvite(page));
      const worksAlone = picked === ALONE;
      expect(kept).toEqual([true, "/setup/techs", 0]);
      expect(sentAlone()).toEqual([{ worksAlone }, { worksAlone }]);
      expect(callsOf(CONFIRM)).toHaveLength(1);
    },
  );

  // Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline (B604)
  it.each([
    ["the share", SAVE, "lost", NO_ANSWER],
    ["`worksAlone`", WORKS, "lost", NO_ANSWER],
    ["the share", SAVE, BUSY, "That didn't save. Try again."],
  ] as [string, string, Failure, string][])(
    "Given %s (%s) on the web gets %j, then the line says we can't tell only when no answer came",
    async (_name, route, failure, line) => {
      await openStep4();
      fail(route, failure);

      await pressContinue();

      await until(() => expect(lines()).toContain(line));
    },
  );

  it('Given `worksAlone` true was saved but its answer got lost, when "I have techs" is picked and Continue is pressed, then `worksAlone` false is sent', async () => {
    // False is what the page read: only the failed try says it may be another by now.
    const page = await openStep4(35, { worksAlone: false });
    await pickChoice(ALONE);
    fail(WORKS, "lost");
    await pressContinue();
    await until(() => expect(lines()).toMatch(/try again/i));

    await pickChoice(TECHS);
    await pressContinue();

    await atInvite(page);
    expect(sentAlone()).toEqual([{ worksAlone: true }, { worksAlone: false }]);
    expect(businessOf(A).details.worksAlone).toBe(false);
  });

  it('Given a business that is alone, when step 4 opens or is reloaded, then "I work alone" is picked; given no answer, then "I have techs" is', async () => {
    const page = await openStep4(35, { worksAlone: true });
    const first = [isPicked(TECHS), isPicked(ALONE)];
    const again = await reload(page);
    await atStep4(again);
    const reloaded = [isPicked(TECHS), isPicked(ALONE)];
    delete businessOf(A).details.worksAlone;

    await atStep4(await reload(again));

    expect([first, reloaded]).toEqual([
      [false, true],
      [false, true],
    ]);
    expect([isPicked(TECHS), isPicked(ALONE)]).toEqual([true, false]);
  });

  it('Given a wrong share, when "I work alone" is picked and Continue is pressed, then Ready opens and no line stops it', async () => {
    const page = await openStep4();
    await typeShare("abc");
    await pickChoice(ALONE);

    await pressContinue();

    await atReady(page);
    expect(callsOf(SAVE)).toEqual([]);
  });

  it.each([
    ["is refused", BUSY],
    ["gets no answer", "lost"],
  ] as [string, Failure][])(
    "Given the share %s, then the line shows, what was typed stays, no confirm is sent; when Continue is pressed again, then it is sent again",
    async (_case, failure) => {
      const page = await openStep4();
      await typeShare("45");
      fail(SAVE, failure);

      await pressContinue();
      await until(() => expect(lines()).toMatch(/try again/i));
      const kept = [share(), page.path(), callsOf(CONFIRM).length];
      await pressContinue();

      await atInvite(page);
      expect(kept).toEqual(["45", "/setup/techs", 0]);
      expect(sentShares()).toEqual([45, 45]);
      expect(callsOf(CONFIRM)).toHaveLength(1);
    },
  );

  it.each([
    ["answers 403", { status: 403, code: "permission_denied" }],
    ["answers 503", BUSY],
    ["fails on the network", "network"],
  ] as [string, Failure][])(
    "Given the confirm %s, then step 5 still opens",
    async (_case, failure) => {
      const page = await openStep4();
      fail(CONFIRM, failure);

      await pressContinue();

      await atInvite(page);
      expect(writes()).toEqual([SAVE, WORKS, CONFIRM]);
    },
  );

  it("Given the confirm takes over 5 seconds, then step 5 still opens", async () => {
    const page = await openStep4();
    hold(CONFIRM);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    await pressContinue();
    await act(async () => void (await vi.advanceTimersByTimeAsync(4900)));
    const early = page.path();
    await act(async () => void (await vi.advanceTimersByTimeAsync(200)));
    vi.useRealTimers();

    expect(early).toBe("/setup/techs");
    await atInvite(page);
    expect(callsOf(CONFIRM)).toHaveLength(1);
  });

  it("Given a save is running, when Continue is pressed again, then no second call is made", async () => {
    const page = await openStep4();
    const release = hold(SAVE);

    await pressContinue();
    await pressContinue();
    const sent = callsOf(SAVE).length;
    await act(async () => release());

    await atInvite(page);
    expect(sent).toBe(1);
    expect(writes()).toEqual([SAVE, WORKS, CONFIRM]);
  });

  it.each([
    ["a typed share", () => typeShare("42"), ["42", true]],
    ['"I work alone"', () => pickChoice(ALONE), [undefined, false]],
  ])(
    "Given %s, when the owner goes Back to step 3 and on again, then it is still there",
    async (_case, change, expected) => {
      const page = await openStep4();
      await change();

      await press("Back");
      await atStep3(page);
      await pressContinue();

      await atStep4(page);
      expect([share(), isPicked(TECHS)]).toEqual(expected);
    },
  );

  it("Given a saved share of 45%, when step 4 opens or is reloaded, then it shows 45%", async () => {
    const page = await openStep4(45);
    const first = share();

    const again = await reload(page);
    await atStep4(again);

    expect([first, share()]).toEqual(["45", "45"]);
  });

  it.each([
    ["share", "getBusinessSplit"],
    ["business", "getBusinessDetails"],
  ])(
    "Given the %s can't be read, then the error state with Try again shows and Continue is off",
    async (_case, route) => {
      hasBusiness(A);
      fail(route, BUSY);
      const page = await open(step4(A));

      await until(() => expect(button("Try again")).toBeDefined());
      const off = isOff(button("Continue"));
      const fieldThen = share();
      await press("Try again");

      await atStep4(page);
      expect(off).toBe(true);
      expect(fieldThen).toBeUndefined();
      expect(share()).toBe("35");
    },
  );

  it("Given Finish later on step 4, then Today opens with the Get started card and nothing is sent", async () => {
    const page = await openStep4();
    await typeShare("45");

    await press("Finish later");

    await atPath(page, "/");
    await shows("Get started");
    expect(writes()).toEqual([]);
  });

  it("Given step 3 was left with typed rows, when step 4 is saved after it, then nothing but the share, `worksAlone` and the confirm is sent", async () => {
    const page = await openStep3();
    await pressContinue();
    await atStep4(page);

    await pressContinue();

    await atInvite(page);
    expect(writes()).toEqual([SAVE, WORKS, CONFIRM]);
  });
});

describe("look", () => {
  it("Given a page under 900 px, then the picture of step 4 is not on the page", async () => {
    hasBusiness(A);
    const page = await open(step4(A), { width: 899 });

    await atStep4(page);

    expect(shown()).not.toContain("A $300 job");
  });

  it("Given a screen reader, then the picture is skipped, and the two choices, the share, − and + have names", async () => {
    await openStep4();

    const group = choice(TECHS).closest('[role="radiogroup"]');

    expect(
      trades()
        .map(nameOf)
        .map((name) => name.slice(0, 12)),
    ).toEqual([TECHS, ALONE]);
    expect(group && nameOf(group)).toBeTruthy();
    expect(nameOf(field("Tech share"))).toBe("Tech share");
    expect([button("Lower share"), button("Raise share")].every(Boolean)).toBe(true);
    expect(preview()?.querySelectorAll("a[href], button, input, [tabindex='0']")).toHaveLength(0);
  });
});

describe("permissions", () => {
  it.each([
    ["a business the token does not hold", C, undefined],
    ["no `business.manage` there", B, ["team.manage", "job.view_all"]],
    ["no `team.manage` there", B, ["business.manage", "job.view_all"]],
  ] as [string, string, Parameters<typeof hasBusiness>[3]][])(
    "Given %s, when step 4 opens, then Today shows and no setup call is made",
    async (_case, wanted, actions) => {
      hasBusiness(A);
      if (actions) hasBusiness(B, {}, pictureTypes(), actions);
      const page = await open(step4(wanted));

      await atPath(page, "/");
      await settle();

      expect(setupCalls()).toEqual([]);
      // Its own business does open.
      await act(async () => void (await page.router.navigate({ href: step4(A) })));
      await atStep4(page);
    },
  );

  it("Given A and B and `businessId=B`, when step 4 saves, then only B is read and written", async () => {
    hasBusiness(A);
    hasBusiness(B);
    const page = await open(step4(B));
    await atStep4(page);
    await typeShare("45");

    await pressContinue();

    await atInvite(page);
    const used = setupCalls().map(
      (one) => one.params.businessId ?? one.body.businessId ?? one.query.businessId,
    );
    expect(new Set(used)).toEqual(new Set([B]));
    expect([businessOf(A).percent, businessOf(B).percent]).toEqual([35, 45]);
  });

  it("Given a signed out person, when step 4 opens, then log in shows", async () => {
    hasBusiness(A);

    const page = await open(step4(A), { signedOut: true });

    await atPath(page, "/log-in");
    // It is there for the owner.
    await page.logIn();
    await act(async () => void (await page.router.navigate({ href: step4(A) })));
    await atStep4(page);
  });

  it.each([
    ["the share", SAVE],
    ["`worksAlone`", WORKS],
  ])(
    "Given the person changes while %s is saved, then no confirm is sent in the next person's name",
    async (_case, route) => {
      const page = await openStep4();
      const release = hold(route);
      await pressContinue();
      await until(() => expect(callsOf(route)).toHaveLength(1));
      await page.logOut();
      world.members["user-2"] = { ...world.members["user-1"] };
      world.userId = "user-2";
      await page.logIn();

      await act(async () => release());
      await settle();

      expect(callsOf(CONFIRM)).toEqual([]);
      expect(callsOf(WORKS).filter((one) => one.userId === "user-2")).toEqual([]);
      expect(page.path()).not.toBe("/setup/invite");
    },
  );

  it("Given the session ends in step 4, then nothing typed is left for the next person", async () => {
    const page = await openStep4();
    await typeShare("42");
    await press("Back");
    await atStep3(page);
    await page.logOut();
    await atPath(page, "/log-in");
    world.members["user-2"] = { ...world.members["user-1"] };
    world.userId = "user-2";

    await page.logIn();
    await act(async () => void (await page.router.navigate({ href: step4(A) })));

    await atStep4(page);
    expect(share()).toBe("35");
  });
});
