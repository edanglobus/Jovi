// Spec: agent-os/specs/2026-12-23-0040-web-customer-tech-panel (B469): Customer, New job for this
// customer, Permissions. The whole page in the shell; the API is a fake (test/people-api.fake.ts).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago. Design: design/v4/side-panel/web-customer.png.
import { DRAWER_ROOM } from "@jovi/ui/web";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fill } from "../../../test/close-job.fake";
import {
  A,
  api,
  B,
  badgeIn,
  dialog,
  footerButtons,
  host,
  inDialog,
  MIKE,
  ok,
  readAgain,
  STATUS_BADGES,
  STATUSES,
  section,
  sentTo,
  shown,
  words,
} from "../../../test/jobs-page.fake";
import { input, panel as newJob, pick, pressMain } from "../../../test/new-job.fake";
import {
  calm,
  customer,
  designJobs,
  dimmed,
  EVERY,
  jobRows,
  link,
  manySarahJobs,
  numbered,
  openPage,
  openSarahJob,
  panels,
  panelText,
  paulaOfB,
  press,
  pressEscape,
  pressJob,
  pressRow,
  SARAH,
  SARAH_ADDRESS,
  SARAH_PHONE,
  sarahJob,
  setBusinesses,
  setUp,
  tearDown,
  title,
  url,
  without,
  world,
} from "../../../test/people-panel.fake";
import { loadNewJob } from "../new-job";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

beforeAll(loadNewJob);
beforeEach(setUp);
afterEach(tearDown);

async function openSarah() {
  await openPage("/customers");
  await pressRow("Sarah Miller");
}

// Spec: agent-os/specs/2026-12-25-2000-customer-email-added-by (B596)
describe("who added the customer's email", () => {
  async function detailsWith(emailAddedBy: { name: string | null } | null | undefined) {
    world.customers = [customer({ email: "sarah@example.com", emailAddedBy })];
    await openSarah();
    return words(section("Details"));
  }

  it.each([
    ["`emailAddedBy` has a name", { name: "Dani Reyes" }, "Added by Dani Reyes"],
    ["its name is null", { name: null }, "Added by Removed person"],
  ])(
    "Given %s, when the panel opens, then Details shows under the email who added it",
    async (_, by, line) => {
      const details = await detailsWith(by);

      expect(details.replace(/\s+/g, "")).toContain(`sarah@example.com${line}`.replace(/\s+/g, ""));
      expect(details).toContain(line);
    },
  );

  it("Given it is null or missing, then the email stands alone", async () => {
    const named = await detailsWith({ name: "Dani Reyes" });
    const alone = [await detailsWith(null), await detailsWith(undefined)];

    expect(named).toContain("Added by");
    for (const details of alone) expect(details).toMatch(/Email ?sarah@example\.com$/);
  });

  it("Given Olive saves another email in the panel, then the line is gone", async () => {
    const before = await detailsWith({ name: "Dani Reyes" });

    await press(inDialog("Edit"));
    await fill("Email", "real@example.com");
    await press(inDialog("Save changes"));

    expect(before).toContain("Added by Dani Reyes");
    expect(words(section("Details"))).toMatch(/Email ?real@example\.com$/);
  });
});

describe("the customer panel", () => {
  it('Given a customer row, when it is pressed, then the shared panel shows "Customer", the name, Call and Text with the right links, and Map, and the phone once, in Details', async () => {
    await openSarah();

    const href = (name: string) => link(name)?.getAttribute("href") ?? "";

    expect(dialog()?.getAttribute("role")).toBe("region");
    expect(title()).toBe("Sarah Miller");
    expect(panelText()).toMatch(/^Customer ?Sarah Miller ?Call/);
    expect(panelText().split("512-201-4410")).toHaveLength(2);
    expect([href("Call"), href("Text")]).toEqual([`tel:${SARAH_PHONE}`, `sms:${SARAH_PHONE}`]);
    expect(inDialog("Directions")?.getAttribute("aria-haspopup")).toBe("menu");
    expect(words(section("Details"))).toContain(`Address ${SARAH_ADDRESS}`);
    expect(link("512-201-4410")?.getAttribute("href")).toBe(`tel:${SARAH_PHONE}`);
  });

  it("Given a customer with no address, then there is no Map and no Address", async () => {
    world.customers = [customer({ lastAddress: null })];

    await openSarah();

    expect(link("Call")).toBeDefined();
    expect(inDialog("Directions")).toBeUndefined();
    expect(words(section("Details"))).toContain("Phone");
    expect(words(section("Details"))).not.toContain("Address");
  });

  it("Given `searchJobs` totals of 4 jobs and 68000 cents, then it reads Spent with you $680.00 and Jobs 4, from the page business's totals", async () => {
    api.answers.searchJobs = () =>
      ok({
        items: designJobs().map((row) => ({ ...row, notes: null })),
        nextCursor: null,
        totals: [
          { businessId: B, jobs: 9, amountCents: 99_900, unpaidCents: 0 },
          { businessId: A, jobs: 4, amountCents: 68_000, unpaidCents: 0 },
        ],
      });

    await openSarah();

    expect(panelText()).toMatch(/Spent with you ?\$680\.00/);
    expect(panelText()).toMatch(/Jobs ?4(?!\d)/);
    expect(panelText()).not.toContain("$999.00");
  });

  it('Given their newest job starts today in the business time zone, then Last job reads "Today"; another day reads "Dec 19"; no job, then Last job is not shown', async () => {
    // 9:00 PM on Dec 22 in Chicago is already Dec 23 in UTC and in the browser.
    vi.stubEnv("TZ", "Asia/Tokyo");
    const seen = [];
    for (const start of ["2026-12-23T03:00:00.000Z", "2026-12-20T03:00:00.000Z"]) {
      world.jobs = [sarahJob({ start }), sarahJob({ start: "2026-11-03T16:00:00.000Z" })];
      await openSarah();
      seen.push(/Last job ?(Today|\w{3} \d+)/.exec(panelText())?.[1]);
    }
    world.jobs = [];
    await openSarah();

    expect(seen).toEqual(["Today", "Dec 19"]);
    expect(panelText()).toMatch(/Spent with you ?\$0\.00/);
    expect(panelText()).not.toContain("Last job");
  });

  it("Given a done job and an open one, then each row has type, number, date and tech, the open one its status and the done one its amount", async () => {
    world.jobs = [
      openSarahJob({ status: "accepted", start: "2026-12-24T16:00:00.000Z" }),
      sarahJob({ start: "2026-12-17T16:00:00.000Z", techId: MIKE, techName: "Mike Tan" }),
    ];

    await openSarah();
    const [open = "", done = "", ...rest] = jobRows("Jobs");

    expect(words(section("Jobs"))).toContain("Newest first");
    for (const part of ["Rekey", numbered(1044), "Dec 24", "Dani Reyes", "Accepted"]) {
      expect(open).toContain(part);
    }
    expect(open).not.toContain("$");
    expect(open).toContain(`${numbered(1044)} · Dec 24 · Dani Reyes`);
    expect(done).toContain("Lockout");
    expect(done).toContain(`${numbered(1042)} · Dec 17 · Mike Tan`);
    expect(done).toContain("$185.00");
    expect(done).not.toContain("Done");
    expect(rest).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  it.each(STATUSES)(
    "Given a job in each status, when a customer's drawer shows it, then it has its shared word and dot, and a done one with its money none (%s)",
    async (status) => {
      world.jobs = [openSarahJob({ status }), openSarahJob({ status, amountCents: 18500 })];
      await openSarah();

      const [row, paid] = section("Jobs")?.querySelectorAll("li") ?? [];
      if (status === "done") expect(paid?.textContent).not.toContain("Done");
      expect(badgeIn(row)).toEqual(STATUS_BADGES[status]);
    },
  );

  it("Given more jobs than one page, when Show more jobs is pressed, then the next page is added; if it fails, the rows stay with Try again", async () => {
    world.jobs = manySarahJobs(30);
    await openSarah();
    const first = jobRows("Jobs");
    world.fails.searchJobs = "internal";

    await press(inDialog("Show more jobs"));
    const failedRows = jobRows("Jobs");
    const tryAgain = inDialog("Try again");
    world.fails = {};
    await press(tryAgain);

    expect(first).toHaveLength(25);
    expect(first[0]).toContain(numbered(1100));
    expect(failedRows).toEqual(first);
    expect(jobRows("Jobs")).toHaveLength(30);
    expect(jobRows("Jobs").slice(0, 25)).toEqual(first);
    expect(inDialog("Show more jobs")).toBeUndefined();
  });

  it("Given the jobs fail to load, then the head, Details and New job stay, and Try again loads them", async () => {
    world.fails.searchJobs = "internal";
    await openSarah();
    const broken = {
      title: title(),
      call: link("Call") !== undefined,
      details: words(section("Details")).includes(SARAH_ADDRESS),
      footer: footerButtons(),
      money: panelText().includes("$"),
    };
    world.fails = {};

    await press(inDialog("Try again"));

    expect(broken).toEqual({
      title: "Sarah Miller",
      call: true,
      details: true,
      footer: ["Edit", "New job for Sarah"],
      money: false,
    });
    expect(jobRows("Jobs")).toHaveLength(4);
  });

  it("Given a page 1200 px or wider, when another row is pressed, then the panel shows that customer and the list was never dimmed", async () => {
    await openSarah();
    const seen = [dimmed()];
    const room = [...host.querySelectorAll("*")].some((one) =>
      DRAWER_ROOM.split(" ").every((name) => one.classList.contains(name)),
    );

    await pressRow("James Carter");
    seen.push(dimmed());

    expect(title()).toBe("James Carter");
    expect(panelText()).not.toContain("Sarah Miller");
    expect(panels()).toHaveLength(1);
    expect(dialog()?.hasAttribute("aria-modal")).toBe(false);
    expect(seen).toEqual([null, null]);
    expect(room).toBe(true);
  });
});

describe("the customer's jobs read again", () => {
  it("Given the jobs were read and a new read fails, then the rows stay with Couldn't refresh and Try again", async () => {
    await openSarah();
    world.fails.searchJobs = "internal";
    await readAgain();
    const kept = { rows: jobRows("Jobs").length, text: words(section("Jobs")) };
    delete world.fails.searchJobs;
    await press(inDialog("Try again"));

    expect(kept.rows).toBe(4);
    expect(kept.text).toContain("Couldn't refresh");
    expect(jobRows("Jobs")).toHaveLength(4);
    expect(words(section("Jobs"))).not.toContain("Couldn't refresh");
  });

  it.each(["not_found", "permission_denied"])(
    "Given the jobs were read and a new read answers %s, then no job and no amount stays",
    async (code) => {
      await openSarah();
      world.fails.searchJobs = code;
      await readAgain();

      expect(jobRows("Jobs")).toEqual([]);
      expect(panelText()).toContain("Jobs couldn't load");
      expect(panelText()).not.toContain("$680.00");
    },
  );
});

describe("New job for this customer", () => {
  it('Given "New job for Sarah" is pressed, then New job opens with her phone, name and address, and nothing of hers is in the URL', async () => {
    await openSarah();

    await press(inDialog("New job for Sarah"));

    expect(input("phone")?.value).toBe("512-201-4410");
    expect(input("customerName")?.value).toBe("Sarah Miller");
    expect(input("address")?.value).toBe(SARAH_ADDRESS);
    for (const at of [url(), window.location.href]) {
      expect(decodeURIComponent(at)).not.toMatch(/sarah|miller|2014410|201-4410|oak/i);
    }
  });

  it('Given a customer with no name, then the button reads "New job for this customer"', async () => {
    world.customers = [customer({ name: null })];
    await openPage("/customers");

    await pressRow("512-201-4410");

    expect(title()).toBe("No name");
    expect(footerButtons()).toEqual(["Edit", "New job for this customer"]);
  });

  it("Given no `job.create` in this business, then there is no such button", async () => {
    await openSarah();
    const withIt = footerButtons();

    // Held in another business only.
    await setBusinesses({ [A]: without("job.create"), [B]: ["job.create"] });

    expect(withIt).toEqual(["Edit", "New job for Sarah"]);
    expect(title()).toBe("Sarah Miller");
    expect(footerButtons()).toEqual(["Edit"]);
  });

  it("Given New job is closed with Escape, then the customer's panel is still open", async () => {
    await openSarah();
    await press(inDialog("New job for Sarah"));
    const wasOpen = newJob() !== null;

    await pressEscape(newJob());

    expect(wasOpen).toBe(true);
    expect(newJob()).toBeNull();
    expect(title()).toBe("Sarah Miller");
  });

  it("Given a job was made there, then the customer's jobs and the customers list are read again", async () => {
    await openSarah();
    await press(inDialog("New job for Sarah"));
    await pick("jobTypeId", "Drain cleaning");
    api.sent.length = 0;
    world.jobs = [...world.jobs, openSarahJob({ number: 1050, status: "offered" })];

    await pressMain();
    await calm();

    expect(sentTo("createJob")).toHaveLength(1);
    expect(newJob()).toBeNull();
    expect(sentTo("searchCustomers").length).toBeGreaterThan(0);
    expect(sentTo("searchJobs").at(-1)?.input.body).toMatchObject({
      businessId: A,
      customerId: SARAH,
    });
    expect(jobRows("Jobs")[0]).toContain(numbered(1050));
  });

  it("Given New job is open when the business changes from A to B, then nothing typed for A is in the form or in B's draft", async () => {
    world.customers = [customer(), paulaOfB()];
    await openSarah();
    await press(inDialog("New job for Sarah"));
    await pick("jobTypeId", "Drain cleaning");
    const before = input("phone")?.value;

    await setBusinesses({ [A]: without("job.create"), [B]: EVERY });
    // Any change saves the draft of the shown business.
    if (newJob()) await pick("jobTypeId", "Drain cleaning");

    // Without its id: a random one can hold "201".
    const draftOfB = Object.keys(sessionStorage)
      .filter((key) => key.includes(B))
      .map((key) => JSON.stringify({ ...JSON.parse(sessionStorage.getItem(key) ?? "{}"), id: "" }))
      .join();
    expect(before).toContain("201-4410");
    expect(input("phone")?.value ?? "").toBe("");
    expect(input("address")?.value ?? "").toBe("");
    expect(draftOfB).not.toContain("201");
    expect(draftOfB).not.toContain("Oak St");
  });
});

describe("the customer panel: permissions", () => {
  it("Given the page changes from business A to B with a person or a job open, then the panel closes and nothing of A is on screen", async () => {
    const seen = [];
    for (const openMore of [async () => undefined, () => pressJob("Jobs", numbered(1042))]) {
      await setBusinesses({ [A]: EVERY });
      world.customers = [customer(), paulaOfB()];
      await openSarah();
      await openMore();
      const before = panelText().includes("Sarah Miller");

      await setBusinesses({ [B]: EVERY });

      seen.push({
        before,
        panels: panels().length,
        ofA: ["Sarah", "Oak St", "201-4410", numbered(1042)].filter((one) => shown().includes(one)),
        ofB: shown().includes("Paula Stone"),
      });
    }

    const clean = { before: true, panels: 0, ofA: [], ofB: true };
    expect(seen).toEqual([clean, clean]);
  });
});

// B738: agent-os/specs/2026-12-26-0900-tax-on-top/b738.md
describe("what a customer spent, with tax", () => {
  /** Sarah's panel with one done $100 job and an open one quoted $130. */
  async function openTaxed(taxCents?: number | null) {
    const tax = taxCents === undefined ? {} : { taxCents };
    const items = [
      openSarahJob(),
      sarahJob({ amountCents: 10_000, start: "2026-12-17T16:00:00.000Z", ...tax }),
    ].map((row) => ({ ...row, notes: null }));
    const total = {
      businessId: A,
      jobs: 2,
      amountCents: 10_000,
      unpaidCents: 0,
      // The totals leave the tax out or count it; they never say null.
      ...(taxCents == null ? {} : { taxCents }),
    };
    api.answers.searchJobs = () => ok({ items, nextCursor: null, totals: [total] });
    await openSarah();
    const [open = "", done = ""] = jobRows("Jobs");
    return {
      spent: /Spent with you ?(\$[\d,.]+)/.exec(panelText())?.[1],
      done: /\$[\d,.]+/.exec(done)?.[0],
      open: /\$[\d,.]+/.exec(open)?.[0],
    };
  }

  it('W13. Given a customer with taxed jobs, then "Spent with you" is the totals\' amount + tax, and a done job in the drawer shows $108.00', async () => {
    const seen = await openTaxed(800);

    expect(seen).toEqual({ spent: "$108.00", done: "$108.00", open: undefined });
  });

  it("W15. Given `taxCents` 0, null or left out, then the customer drawer reads exactly as today", async () => {
    const seen = [];
    for (const tax of [0, null, undefined]) seen.push(await openTaxed(tax));

    expect(seen).toEqual(Array(3).fill({ spent: "$100.00", done: "$100.00", open: undefined }));
  });
});
