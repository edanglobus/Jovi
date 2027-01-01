// Setup step 5 in its page, and Ready (B472): what was set up, where each Edit goes, and the first job.
// Spec: agent-os/specs/2026-12-23-1430-web-setup-last-steps. Design: design/v4/onboarding/web-setup-5-invite.png
// and web-setup-ready.png. The trade and "I work alone" come from the API since B537:
// agent-os/specs/2026-12-23-2030-business-keeps-trade. The invite form's own lines are in setup-invite.dom.test.tsx. Real router, gate
// and session; how to find things on the page is in test/setup-pages.fake.tsx.
import { tradePacks } from "@jovi/shared";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  atPath,
  atReady,
  atStep2,
  atStep3,
  atStep4,
  B,
  BUSY,
  businessOf,
  button,
  C,
  callsOf,
  fail,
  field,
  fillBusiness,
  findField,
  hasBusiness,
  invite,
  LINK_TOKEN,
  NAME,
  open,
  openStep2,
  openStep4,
  type Page,
  pickChoice,
  pickTrade,
  pictureTypes,
  press,
  pressContinue,
  preview,
  ready,
  readyRows,
  reload,
  settle,
  setUp,
  setupCalls,
  shown,
  shows,
  tearDown,
  trades,
  typeIn,
  until,
  words,
  world,
  writes,
} from "../../../test/setup-pages.fake";
import { en } from "../../i18n/en";
// First load is slow: here, not in the first test's time (B362).
import "../../router";

vi.setConfig({ testTimeout: 20_000 });

const EMAIL = "luis@example.com";
const title = () => document.querySelector("main h1")?.textContent;
const rowOf = (name: string) => readyRows().find(([row]) => row === name)?.[1];
const editLink = (name: string) => button(`Edit ${name}`)?.getAttribute("href");

async function atInvite(page: Page) {
  await atPath(page, "/setup/invite");
  await until(() => expect(findField("Name"), "the invite form").toBeDefined());
}
async function openInvite() {
  hasBusiness(A);
  const page = await open(`/setup/invite?businessId=${A}`);
  await atInvite(page);
  return page;
}
/** Types Luis, to be invited by email. */
async function typeLuis() {
  await typeIn(field("Name"), "Luis Perez");
  await act(async () =>
    trades()
      .find((one) => words(one) === "Email")
      ?.click(),
  );
  await typeIn(field("Email"), EMAIL);
}
async function sendToLuis() {
  await typeLuis();
  await press("Send email invite");
  await until(() => expect(button("Copy the link")).toBeDefined());
}
async function openReady(at = ready(A)) {
  if (!world.businesses[A]) hasBusiness(A);
  const page = await open(at);
  await atReady(page);
  return page;
}

beforeEach(setUp);
afterEach(tearDown);

describe("step 5, the invite", () => {
  it("Given step 5, when Back is pressed, then step 4 opens for the same business", async () => {
    const page = await openInvite();

    await press("Back");

    await atStep4(page);
    expect(page.search()).toEqual({ businessId: A });
  });

  it("Given Skip for now, then Ready opens for the same business, no invite is sent and no Invited row shows", async () => {
    const page = await openInvite();
    await typeLuis();

    await press("Skip for now");

    await atReady(page);
    expect(page.search()).toEqual({ businessId: A });
    expect(callsOf("createInvite")).toEqual([]);
    expect(readyRows().map(([row]) => row)).not.toContain("Invited");
    expect(shown()).not.toContain("Luis");
  });

  it("Given an invite was sent, then the link's ways show with Continue; when Continue is pressed, then Ready shows the person's name", async () => {
    const page = await openInvite();
    await sendToLuis();
    const seen = [button("Skip for now"), button("Back")];

    await pressContinue();

    await atReady(page);
    expect(seen).toEqual([undefined, undefined]);
    expect(rowOf("Invited")).toBe("Luis Perez");
    expect(callsOf("createInvite")).toHaveLength(1);
  });

  it("Given a name and a contact are typed, when the owner goes Back and on again, then they are still there", async () => {
    const page = await openInvite();
    await typeLuis();

    await press("Back");
    await atStep4(page);
    await pressContinue();

    await atInvite(page);
    expect([field("Name").value, findField("Email")?.value]).toEqual(["Luis Perez", EMAIL]);
  });

  it('Given a typed name, then the picture says "This is the message Luis gets." with the message; with no name "your tech"', async () => {
    await openInvite();
    await until(() => expect(words(preview())).toContain("Marcus Reed"));
    const before = words(preview());

    await typeIn(field("Name"), "Luis Perez");

    expect(before).toContain("This is the message your tech gets.");
    expect(words(preview())).toContain("This is the message Luis gets.");
    expect(words(preview())).toContain(`${NAME} invited you to join the team on Servlex:`);
  });

  it("Given an invite was sent, then the picture never holds the link", async () => {
    await openInvite();

    await sendToLuis();

    expect(words(preview())).toContain("This is the message Luis gets.");
    expect(preview()?.outerHTML).not.toContain(LINK_TOKEN);
  });

  it("Given the session ends in step 5, then nothing typed is left for the next person", async () => {
    const page = await openInvite();
    await typeLuis();
    await press("Back");
    await atStep4(page);
    await page.logOut();
    await atPath(page, "/log-in");
    world.members["user-2"] = { ...world.members["user-1"] };
    world.userId = "user-2";

    await page.logIn();
    await act(
      async () => void (await page.router.navigate({ href: `/setup/invite?businessId=${A}` })),
    );

    await atInvite(page);
    expect(field("Name").value).toBe("");
  });

  it.each([
    ["Email", EMAIL],
    ["WhatsApp", "347-555-0112"],
  ])(
    "Given a tech typed for %s, when the owner logs out on step 5, then the same owner's next log in finds none of it",
    async (way, contact) => {
      const pickWay = () =>
        act(async () =>
          trades()
            .find((one) => words(one) === way)
            ?.click(),
        );
      const contactField = () => field(way === "Email" ? "Email" : "Mobile phone");
      const page = await openInvite();
      await typeIn(field("Name"), "Luis Perez");
      await pickWay();
      await typeIn(contactField(), contact);
      await page.logOut();
      await atPath(page, "/log-in");

      await page.logIn();
      await act(
        async () => void (await page.router.navigate({ href: `/setup/invite?businessId=${A}` })),
      );

      await atInvite(page);
      await pickWay();
      expect([field("Name").value, contactField().value]).toEqual(["", ""]);
    },
  );
});

describe("Ready", () => {
  it("Given setup is done with techs, then Ready shows the name, job types with how many have prices, tech share and settle-up day, and greets the owner by first name", async () => {
    await openReady();

    await until(() => expect(title()).toBe("You're ready, Marcus."));
    expect(readyRows()).toEqual([
      ["Customers see", NAME],
      ["Job types", "6, 3 with prices"],
      ["Tech share", "35% after parts"],
      ["Settle-up day", "Friday, our suggestion"],
    ]);
    expect(shown()).not.toMatch(/Step \d of/);
    expect(document.querySelector("nav")).toBeNull();
  });

  it("Given no job type has a price, then only their count shows", async () => {
    hasBusiness(
      A,
      {},
      pictureTypes().filter((one) => one.priceMinCents === null),
    );

    await openReady();

    expect(rowOf("Job types")).toBe("3");
  });

  /** From step 2 to Ready, skipping the invite. */
  async function finish(page: Page) {
    await atStep3(page);
    await pressContinue();
    await atStep4(page);
    await pressContinue();
    await atInvite(page);
    await press("Skip for now");
    await atReady(page);
  }

  it("Given a trade was picked, then Ready shows it, also after a reload", async () => {
    const page = await openStep2("Plumbing");
    await fillBusiness();
    await pressContinue();
    await finish(page);
    const first = rowOf("Trade");

    await atReady(await reload(page));

    expect(first).toBe("Plumbing");
    expect(rowOf("Trade")).toBe("Plumbing");
    expect(button("Edit Trade")).toBeUndefined();
  });

  it("Given a trade was picked, then Ready shows it in another visit; given a business with no trade, then there is no Trade row", async () => {
    hasBusiness(A, { trade: "heating_and_air" });
    hasBusiness(B);
    const page = await openReady();
    const first = rowOf("Trade");

    await act(async () => void (await page.router.navigate({ href: ready(B) })));
    await until(() => expect(setupCalls().some((one) => one.params.businessId === B)).toBe(true));
    await atReady(page);

    expect(first).toBe(tradePacks.heating_and_air.name);
    expect(readyRows().map(([row]) => row)).not.toContain("Trade");
  });

  it("Given an earlier try saved another trade, then Ready shows the saved one", async () => {
    const page = await openStep2("Locksmith");
    await fillBusiness();
    fail("createBusiness", "lost");
    await pressContinue();
    await shows("Try again");
    await press("Back");
    await pickTrade("Plumbing");
    await pressContinue();
    await atStep2(page);
    await pressContinue();

    await finish(page);

    expect(rowOf("Trade")).toBe("Locksmith");
  });

  it('Given "I work alone", then Ready has no Tech share and no Invited row, also after a reload', async () => {
    const page = await openStep4();
    businessOf(A).invites = [invite("Luis Perez")];
    await pickChoice("I work alone");
    await pressContinue();
    await atReady(page);
    const first = readyRows().map(([row]) => row);

    await atReady(await reload(page));

    const rows = ["Customers see", "Job types", "Settle-up day"];
    expect([first, readyRows().map(([row]) => row)]).toEqual([rows, rows]);
  });

  it("Given a business that is alone, then in another visit Ready has no Tech share and no Invited row, reads neither, and its picture has the 3 steps", async () => {
    hasBusiness(A, { worksAlone: true });
    businessOf(A).invites = [invite("Luis Perez")];

    await openReady();

    const picture = words(preview());
    expect(readyRows().map(([row]) => row)).toEqual([
      "Customers see",
      "Job types",
      "Settle-up day",
    ]);
    expect([...callsOf("getBusinessSplit"), ...callsOf("listInvites")]).toEqual([]);
    expect(picture).toContain("1 of 4 done");
    for (const step of ["Job types and split", "Business address", "Create a job", "Close a job"]) {
      expect(picture).toContain(step);
    }
    expect(picture).not.toMatch(/Invite a tech|Settle up/);
  });

  it.each([
    ["false", { worksAlone: false }],
    ["left out", {}],
  ])(
    "Given `worksAlone` %s, then Tech share shows, also with an old `alone=true` in the address",
    async (_case, parts) => {
      hasBusiness(A, parts);

      await openReady(`${ready(A)}&alone=true`);

      expect(rowOf("Tech share")).toBe("35% after parts");
      expect(words(preview())).toContain("1 of 6 done");
    },
  );

  it("Given another settle-up day than Friday, then only the day shows", async () => {
    hasBusiness(A, { settleUp: { weekday: 1, nextOn: "2026-12-28" } });

    await openReady();

    expect(rowOf("Settle-up day")).toBe("Monday");
  });

  it("Given Ready, then each Edit opens the right row in Settings", async () => {
    await openReady();

    expect(
      ["Customers see", "Job types", "Tech share", "Settle-up day"].map((row) => editLink(row)),
    ).toEqual([
      "/settings?edit=name",
      "/settings/job-types",
      "/settings?edit=share",
      "/settings?edit=settleUp",
    ]);
  });

  it("Given Ready, when Edit Tech share is pressed, then Settings opens with that row open", async () => {
    const page = await openReady();

    await press("Edit Tech share");

    await atPath(page, "/settings");
    expect(page.search()).toEqual({ edit: "share" });
    await until(() => expect(findField("Tech share"), "the open row's field").toBeDefined());
    expect(button("Save")).toBeDefined();
  });

  it("Given Settings shows another business than this one, then Ready has no Edit", async () => {
    hasBusiness(A);
    hasBusiness(B, { name: "Beta Doors" });

    await openReady(ready(B));

    expect(rowOf("Customers see")).toBe("Beta Doors");
    expect(button("Edit Customers see")).toBeUndefined();
    expect(document.querySelectorAll("main a[href]")).toHaveLength(0);
  });

  it("Given an expired invite only, then no Invited row", async () => {
    hasBusiness(A);
    businessOf(A).invites = [invite("Sam", { expired: true })];

    await openReady();

    expect(rowOf("Invited")).toBeUndefined();
  });

  it("Given two live invites, then both names show", async () => {
    hasBusiness(A);
    businessOf(A).invites = [invite("Luis Perez"), invite("Dani Levi")];

    await openReady();

    expect(rowOf("Invited")).toBe("Luis Perez, Dani Levi");
  });

  it.each(["getBusinessDetails", "listJobTypes", "getBusinessSplit", "listInvites"])(
    "Given a read fails (%s), then the error state with Try again shows and Go to Today still works",
    async (route) => {
      hasBusiness(A);
      fail(route, BUSY, BUSY);
      const page = await open(ready(A));
      await until(() => expect(button("Try again")).toBeDefined());
      const rows = readyRows();

      await press("Go to Today");

      await atPath(page, "/");
      expect(rows).toEqual([]);
    },
  );

  it("Given a read failed, when Try again is pressed, then the rows show", async () => {
    hasBusiness(A);
    fail("listJobTypes", BUSY);
    const page = await open(ready(A));
    await until(() => expect(button("Try again")).toBeDefined());

    await press("Try again");

    await atReady(page);
    expect(rowOf("Job types")).toBe("6, 3 with prices");
  });

  it('Given the owner has no name saved, then the title is "You\'re ready."', async () => {
    world.name = null;

    await openReady();

    await until(() => expect(callsOf("getMyLogin").length).toBeGreaterThan(0));
    await settle();
    expect(title()).toBe("You're ready.");
  });

  it("Given Create your first job, then New job opens for this business; when it is closed, then Today shows", async () => {
    hasBusiness(A);
    hasBusiness(B, { name: "Beta Doors" });
    const page = await openReady(ready(B));
    const panel = () => document.querySelector<HTMLElement>('[role="dialog"]');
    world.calls.length = 0;

    await press("Create your first job");
    await until(() => expect(words(panel())).toContain("New job"));
    await until(() => expect(callsOf("listJobTypes")).not.toEqual([]));
    const asked = callsOf("listJobTypes").map((one) => one.query.businessId);
    const pathThen = page.path();
    await act(async () =>
      panel()?.querySelector<HTMLElement>('button[aria-label="Close"]')?.click(),
    );

    await atPath(page, "/");
    expect(new Set(asked)).toEqual(new Set([B]));
    expect(pathThen).toBe("/setup/ready");
  });

  it("Given no `job.create` in this business, then Create your first job is not there", async () => {
    hasBusiness(A, {}, pictureTypes(), ["business.manage", "team.manage", "job.view_all"]);

    await openReady();

    expect(button("Go to Today")).toBeDefined();
    expect(button("Create your first job")).toBeUndefined();
  });

  it("Given Go to Today, then Today opens and nothing is sent", async () => {
    const page = await openReady();

    await press("Go to Today");

    await atPath(page, "/");
    expect(writes()).toEqual([]);
  });

  it.each([
    [false, []],
    [true, [invite("Luis Perez")]],
  ])(
    "Given someone was invited: %s, then the picture's Get started card ticks that step or not",
    async (isInvited, invites) => {
      hasBusiness(A);
      businessOf(A).invites = invites;

      await openReady();

      const picture = words(preview());
      expect(picture).toContain("Next, your first job.");
      expect(picture).toContain("Get started");
      expect(picture).toContain(isInvited ? "2 of 6 done" : "1 of 6 done");
      expect(preview()?.querySelectorAll("a[href], button, input")).toHaveLength(0);
    },
  );
});

describe("look", () => {
  it("Given a page under 900 px, then the pictures of step 5 and Ready are not on the page", async () => {
    hasBusiness(A);
    const page = await open(`/setup/invite?businessId=${A}`, { width: 899 });
    await atInvite(page);
    const step5 = shown();

    await press("Skip for now");
    await atReady(page);

    expect(step5).not.toContain("This is the message");
    // The words of the message are in the form then.
    expect(step5).toContain("Message, ready to send");
    expect(shown()).not.toContain("Next, your first job.");
  });

  /** What a person typed or the API keeps, and the picture's clock. */
  const data = new Set([
    NAME,
    "Marcus Reed",
    "MR",
    "Luis Perez",
    "LP",
    EMAIL,
    "Drain cleaning",
    "%",
  ]);
  const known = Object.values(en)
    .flatMap((entry): string[] => (typeof entry === "string" ? [entry] : Object.values(entry)))
    .filter((entry) => /[a-z]/i.test(entry.replace(/\{\w+\}/g, "")))
    .map(
      (entry) =>
        new RegExp(
          `^${entry
            .split(/\{\w+\}/)
            .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join(".+")}$`,
        ),
    );
  /** Prices, percents, clock times, counts and a day. */
  const isNumber = (word: string) =>
    /^[\d\s$,.:()%+-]+( [AP]M)?$/.test(word) || /^\w{3}, \w{3} \d+$/.test(word);
  function leftovers(): string[] {
    const found: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      found.push(node.textContent?.trim() ?? "");
    }
    for (const name of ["placeholder", "aria-label", "title", "alt"]) {
      for (const one of document.body.querySelectorAll(`[${name}]`)) {
        found.push(one.getAttribute(name)?.trim() ?? "");
      }
    }
    return found.filter(
      (word) =>
        word !== "" && !data.has(word) && !isNumber(word) && !known.some((one) => one.test(word)),
    );
  }
  const rawColors = () =>
    [...document.body.querySelectorAll("[style]")]
      .map((one) => (one.getAttribute("style") ?? "").replace(/var\([^)]*\)/g, ""))
      .filter((style) => /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(/i.test(style));

  it("Given the three pages, then every word comes from `t()` and every color from a token", async () => {
    const page = await openStep4();
    const step4 = [leftovers(), rawColors()];
    await pressContinue();
    await atInvite(page);
    await typeLuis();
    const step5 = [leftovers(), rawColors()];
    await press("Skip for now");
    await atReady(page);
    const last = [leftovers(), rawColors()];

    expect(step4).toEqual([[], []]);
    expect(step5).toEqual([[], []]);
    expect(last).toEqual([[], []]);
  });
});

describe("permissions", () => {
  it.each([
    ["a business the token does not hold", C, undefined],
    ["no `business.manage` there", B, ["team.manage", "job.view_all"]],
    ["no `team.manage` there", B, ["business.manage", "job.view_all"]],
  ] as [string, string, Parameters<typeof hasBusiness>[3]][])(
    "Given %s, when Ready opens, then Today shows and no setup call is made",
    async (_case, wanted, actions) => {
      hasBusiness(A);
      if (actions) hasBusiness(B, {}, pictureTypes(), actions);
      const page = await open(ready(wanted));

      await atPath(page, "/");
      await settle();

      expect(setupCalls()).toEqual([]);
      // Its own business does open.
      await act(async () => void (await page.router.navigate({ href: ready(A) })));
      await atReady(page);
    },
  );

  it("Given A and B and `businessId=B`, when Ready opens, then only B is read", async () => {
    hasBusiness(A);
    hasBusiness(B, { name: "Beta Doors" });

    await openReady(ready(B));

    const used = setupCalls().map((one) => one.params.businessId ?? one.query.businessId);
    expect(new Set(used)).toEqual(new Set([B]));
  });

  it("Given a signed out person, when Ready opens, then log in shows", async () => {
    hasBusiness(A);

    const page = await open(ready(A), { signedOut: true });

    await atPath(page, "/log-in");
    // It is there for the owner.
    await page.logIn();
    await act(async () => void (await page.router.navigate({ href: ready(A) })));
    await atReady(page);
  });
});
