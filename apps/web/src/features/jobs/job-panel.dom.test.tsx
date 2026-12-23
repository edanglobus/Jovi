// Spec: agent-os/specs/2026-12-23-0011-web-side-panel-job (B374): The job beside the list, The
// footer by status, Kept from today's drawer, Permissions. The whole page with its hooks in
// happy-dom; the API and the signed in person are fakes (test/jobs-page.fake.tsx, with the assumed
// markup: a part is a `<section>` with a heading, the buttons sit in the panel's `<footer>`).
// Now is 2:10 PM, Tuesday Dec 22 2026, Chicago. Design: design/v4/side-panel/.
import type { JobDetail, JobsTableRow } from "@jovi/shared";
import { DRAWER_ROOM } from "@jovi/ui/web";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  assignTo,
  auth,
  B,
  badgeIn,
  button,
  CARLOS,
  canceledJob,
  DANI,
  detailsOf,
  dialog,
  doneJob,
  failed,
  footerButtons,
  host,
  inDialog,
  job,
  kevin,
  linda,
  MIKE,
  moneyPreview,
  named,
  never,
  OWNER,
  ok,
  open,
  openButton,
  openFresh,
  page,
  press,
  pressEscape,
  renderAgain,
  rowOf,
  STATUS_BADGES,
  STATUSES,
  section,
  sections,
  sentTo,
  settle,
  setUp,
  setWindowWidth,
  sharePreview,
  shown,
  tearDown,
  tech,
  techRow,
  techsAnswer,
  words,
} from "../../../test/jobs-page.fake";
import { JobsPage } from ".";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

const EVERY = [...OWNER, "job.create", "job.cancel", "job.close", "job.change_amount_after_close"];
const PHONE = "+15128702291";
/** A job number as shown: built, never written, so the raw color check skips it. */
const numberOf = (row: JobsTableRow) => `#${row.number}`;
const title = () => words(dialog()?.querySelector("h2"));
const panelText = () => words(dialog());
const links = () => [...(dialog()?.querySelectorAll("a") ?? [])];
const link = (name: string) => links().find((one) => words(one) === name);
const dimmed = () => document.querySelector('[class*="bg-text-primary/40"]');
/** The element of the page that keeps the panel's room free. */
const room = () =>
  [host, ...host.querySelectorAll("*")].find((one) =>
    (DRAWER_ROOM ?? "no room class").split(" ").every((name) => one.classList.contains(name)),
  );

/** Opens the page with this one job and presses its row. */
async function openJob(row: JobsTableRow, parts: Partial<JobDetail> = {}) {
  api.table = () => page([row]);
  api.answers.getJobDetail = detailsOf([row], parts);
  await openFresh(<JobsPage />);
  await press(openButton(rowOf(row.customerName ?? row.jobType.name)));
  return row;
}

beforeEach(async () => {
  setUp();
  auth.businesses = { [A]: EVERY };
  api.answers.getFreeTechs = techsAnswer(tech(DANI, "Dani"), tech(MIKE, "Mike"));
  api.answers.previewJobPercent = sharePreview;
  api.answers.previewJobCorrection = () => ok({ preview: moneyPreview() });
  api.answers.getJobClosePhoto = () => ok({ photo: null });
  await open(<p />);
});
afterEach(tearDown);

describe("the job beside the list", () => {
  it("Given a page 1200 px or wider, when a job is opened, then the list keeps room for the panel, and another row changes the panel and takes the focus back on close", async () => {
    const rows = [kevin(), linda()];
    api.table = () => page(rows);
    api.answers.getJobDetail = detailsOf(rows);
    setWindowWidth(1200);
    await openFresh(<JobsPage />);
    const before = room();

    await press(openButton(rowOf("Kevin Brooks")));
    const kept = room();
    const seen = { title: title(), dimmed: dimmed(), modal: dialog()?.hasAttribute("aria-modal") };
    await press(rowOf("Linda Park"));
    const next = title();
    await pressEscape();

    expect(before).toBeUndefined();
    expect(kept).toBeDefined();
    expect(kept?.contains(rowOf("Kevin Brooks"))).toBe(true);
    expect(seen).toEqual({ title: "Kevin Brooks", dimmed: null, modal: false });
    expect(next).toBe("Linda Park");
    expect(dialog()).toBeNull();
    expect(room()).toBeUndefined();
    expect(document.activeElement).toBe(openButton(rowOf("Linda Park")));
  });

  it("Given a job, then the head shows the status, number, customer, job type, time, length and tech; an urgent job has its mark", async () => {
    const plain = await openJob(linda());
    const head = panelText();
    const heading = title();
    await openJob(linda({ urgent: true }));

    expect(heading).toBe("Linda Park");
    for (const part of [
      "On the way",
      numberOf(plain),
      "Smart lock install",
      "Today, 1:30 PM",
      "about 1 h",
      "Carlos Mendez",
    ]) {
      expect(head).toContain(part);
    }
    expect(head).not.toContain("Urgent");
    expect(panelText()).toContain("Urgent");
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  it("Given a job in each status, when the job panel shows it, then it has its shared word and dot", async () => {
    const seen: Record<string, ReturnType<typeof badgeIn>> = {};
    for (const status of STATUSES) {
      await openJob(job({ status }));
      seen[status] = badgeIn(dialog());
    }

    expect(seen).toEqual(STATUS_BADGES);
  });

  it("Given an offered job, when its panel is open, then the head says Needs a tech and the banner says how many techs were asked", async () => {
    await openJob(kevin({ status: "offered" }), {
      openOffers: [
        { techId: DANI, techName: "Dani", sentAt: "2026-12-22T20:00:00.000Z" },
        { techId: CARLOS, techName: "Carlos", sentAt: "2026-12-22T20:06:00.000Z" },
      ],
    });

    expect(badgeIn(dialog()).words).toBe("Needs a tech");
    expect(panelText()).toContain("Offered to 2 techs");
  });

  it("Given a job with no customer name, then the title is the job type", async () => {
    await openJob(kevin({ customerName: null }));

    expect(title()).toBe("Car key");
  });

  it("Given a phone and an address, then Call is `tel:`, Text is `sms:` and Map opens the address in maps; given none, then those links are not shown", async () => {
    await openJob(kevin());
    const hrefs = ["Call", "Text", "Map"].map((name) => link(name)?.getAttribute("href") ?? "");
    const customer = { id: "0193b6a0-7c00-7000-8000-0000000000c1", name: "Kevin Brooks" };
    await openJob(kevin({ address: null }), {
      customer: { ...customer, phone: "", address: "", notes: null },
    });

    const none = ["Call", "Text", "Map"].filter((name) => link(name));

    expect(hrefs.slice(0, 2)).toEqual([`tel:${PHONE}`, `sms:${PHONE}`]);
    expect(hrefs[2]).toMatch(/^https:.*maps/);
    expect(decodeURIComponent(hrefs[2] ?? "").replace(/\+/g, " ")).toContain("88 Elm St");
    expect(title()).toBe("Kevin Brooks");
    expect(none).toEqual([]);
  });

  it('Given the details, then address, phone, "Found you on", the custom fields in the API\'s order, notes and "Open {name}" show, and an empty field hides its label', async () => {
    const row = kevin();
    const customer = {
      id: "0193b6a0-7c00-7000-8000-0000000000c1",
      name: "Kevin Brooks",
      phone: PHONE,
      address: "88 Elm St, Austin, TX 78702",
      notes: "Lost the only key.",
    };
    await openJob(row, {
      customer,
      leadSource: "google",
      // Not in ABC order, so a panel that sorts them fails.
      customFieldList: [
        { key: "make", label: "Car make", value: "Toyota" },
        { key: "year", label: "Car year", value: 2008 },
        { key: "all_lost", label: "All keys lost", value: true },
      ],
    });
    const full = words(section("Details"));
    const opens = link("Open Kevin Brooks")?.getAttribute("href");
    await openJob(row, { customer: { ...customer, notes: null } });
    const empty = words(section("Details"));

    for (const part of [
      "Address",
      "88 Elm St, Austin, TX 78702",
      "Phone",
      "(512) 870-2291",
      "Found you on",
      "Google",
      "Notes",
      "Lost the only key.",
    ]) {
      expect(full).toContain(part);
    }
    expect(full.replace(/ /g, "")).toMatch(/CarmakeToyota.*Caryear2008.*AllkeyslostYes/);
    expect(opens).toBe(`/customers?customer=${customer.id}`);
    expect(empty).toContain("Address");
    for (const label of ["Found you on", "Notes", "Car make"]) expect(empty).not.toContain(label);
  });

  it('Given a job with status changes, then History shows them newest first; an offered job starts with "Waiting for accept"', async () => {
    const lines = () => [...(section("History")?.querySelectorAll("li") ?? [])].map(words);
    const at = (minute: number) => `2026-12-22T20:0${minute}:00.000Z`;
    const created = { fromStatus: null, toStatus: "new", byName: "Avi Cohen", at: at(0) } as const;
    await openJob(linda(), {
      timeline: [
        created,
        { fromStatus: "new", toStatus: "accepted", byName: "Carlos Mendez", at: at(1) },
        { fromStatus: "accepted", toStatus: "on_the_way", byName: "Carlos Mendez", at: at(5) },
      ],
    });
    const moved = lines();
    await openJob(kevin({ status: "offered" }), {
      timeline: [
        created,
        { fromStatus: "new", toStatus: "offered", byName: "Avi Cohen", at: at(1) },
      ],
      openOffers: [{ techId: DANI, techName: "Dani", sentAt: at(1) }],
    });

    const offered = lines();

    expect(moved).toHaveLength(3);
    expect(moved[0]).toContain("On the way · Carlos Mendez");
    expect(moved[0]).toContain("2:05 PM");
    expect(moved[1]).toContain("Accepted · Carlos Mendez");
    expect(moved[2]).toContain("Created by Avi Cohen");
    expect(offered).toHaveLength(3);
    expect(offered[0]).toContain("Waiting for accept");
    expect(offered[1]).toContain("Offered to Dani");
    expect(offered[2]).toContain("Created by Avi Cohen");
  });

  it('Given the details are loading, then the head shows from the row with "Loading details…" and no footer', async () => {
    const row = linda();
    api.table = () => page([row]);
    api.answers.getJobDetail = never;
    await openFresh(<JobsPage />);

    await press(openButton(rowOf("Linda Park")));

    expect(title()).toBe("Linda Park");
    for (const part of ["On the way", numberOf(row), "Smart lock install", "Loading details…"]) {
      expect(panelText()).toContain(part);
    }
    expect(dialog()?.querySelector("footer")).toBeNull();
    expect(footerButtons()).toEqual([]);
  });

  it('Given the details fail to load, then the head stays with "The details didn\'t load" and no footer, and Try again loads them', async () => {
    const row = linda();
    api.table = () => page([row]);
    api.answers.getJobDetail = () => failed("internal");
    await openFresh(<JobsPage />);
    await press(openButton(rowOf("Linda Park")));
    const broken = { title: title(), text: panelText(), footer: footerButtons() };
    api.answers.getJobDetail = detailsOf([row]);

    await press(inDialog("Try again"));

    expect(broken.title).toBe("Linda Park");
    expect(broken.text).toContain("On the way");
    expect(broken.text).toContain("The details didn't load");
    expect(broken.footer).toEqual([]);
    expect(panelText()).not.toContain("The details didn't load");
    expect(words(section("Details"))).toContain("410 Lake Ave");
    expect(footerButtons()).toEqual(["Cancel job", "Edit job", "Close the job"]);
  });
});

describe("the footer by status", () => {
  it("Given `new`, then the main button is Send to N free techs, with Edit job and Cancel job", async () => {
    await openJob(kevin());

    expect(footerButtons()).toEqual(["Cancel job", "Edit job", "Send to 2 free techs"]);
  });

  it("Given `offered`, then the main button is Resend, with Edit job and Cancel job; the banner says who was asked and since when, and each tech has Assign", async () => {
    await openJob(kevin({ status: "offered" }), {
      openOffers: [
        { techId: DANI, techName: "Dani", sentAt: "2026-12-22T20:00:00.000Z" },
        { techId: CARLOS, techName: "Carlos", sentAt: "2026-12-22T20:06:00.000Z" },
      ],
    });

    const text = panelText();

    expect(footerButtons()).toEqual(["Cancel job", "Edit job", "Resend"]);
    expect(badgeIn(dialog()).words).toBe("Needs a tech");
    expect(text).toContain("No tech has accepted yet");
    expect(text).toContain("Offered to 2 techs 4 min ago.");
    expect(assignTo("Dani")?.disabled).toBe(false);
    expect(assignTo("Mike")?.disabled).toBe(false);
    // Dani holds an open offer, Mike was not asked.
    expect(techRow("Dani")).toMatch(/offer/i);
    expect(techRow("Mike")).not.toMatch(/offer/i);
  });

  it("Given `accepted` or `on_the_way`, or `arrived` with `job.close` and `job.view_all`, then there is Cancel job, Edit job and Close the job", async () => {
    const seen = [];
    for (const status of ["accepted", "on_the_way", "arrived"] as const) {
      await openJob(job({ status }));
      seen.push(footerButtons());
    }

    expect(seen).toEqual(Array(3).fill(["Cancel job", "Edit job", "Close the job"]));
    expect(section("Who can take it")).toBeUndefined();
  });

  it("Given `done`, then there is only Correct the amount", async () => {
    await openJob(doneJob());

    expect(footerButtons()).toEqual(["Correct the amount"]);
  });

  it("Given `canceled`, then there is no footer", async () => {
    await openJob(canceledJob());

    expect(title()).toBe("Tom Becker");
    expect(dialog()?.querySelector("footer")).toBeNull();
    expect(footerButtons()).toEqual([]);
  });
});

describe("kept from today's drawer", () => {
  const photo = {
    attachmentId: "0193b6a0-7c00-7000-8000-0000000000f1",
    url: "https://storage.example.invalid/sign/a.jpg",
    expiresAt: "2026-12-22T21:00:00.000Z",
    takenAt: "2026-12-22T16:00:00.000Z",
    takenBy: "Mike Tan",
  };

  it("Given a done job with a photo, then it shows after Money and opens full size; Escape closes only the photo", async () => {
    api.answers.getJobClosePhoto = () => ok({ photo });
    await openJob(doneJob());
    const order = sections();
    const overlay = () =>
      [...document.querySelectorAll('[role="dialog"]')].find((one) =>
        words(one).includes("Esc to close"),
      );

    await press(section("Photo of the finished work")?.querySelector("button"));
    const full = overlay()?.querySelector("img")?.getAttribute("src");
    act(() => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
      );
    });
    await settle();

    expect(order.indexOf("Money")).toBe(0);
    expect(order.indexOf("Photo of the finished work")).toBeGreaterThan(0);
    expect(full).toBe(photo.url);
    expect(overlay()).toBeUndefined();
    expect(title()).toBe("James Carter");
  });

  it("Given `job.close`, then the Estimate card shows after Money", async () => {
    await openJob(job());
    const order = sections();
    auth.businesses = { [A]: EVERY.filter((one) => one !== "job.close") };
    await openJob(job());

    expect(order).toContain("Money");
    expect(order.indexOf("Estimate")).toBeGreaterThan(order.indexOf("Money"));
    expect(sections()).toContain("Details");
    expect(sections()).not.toContain("Estimate");
  });

  it('Given Cancel job, then the reason dialog opens; after it, the panel says "Job canceled."', async () => {
    api.answers.cancelJob = () => ok({ job: {}, techNotified: false });
    await openJob(kevin());
    const check = () =>
      [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].find((one) =>
        words(one.querySelector("h2")).includes("Cancel this job?"),
      );

    await press(inDialog("Cancel job"));
    const asked = words(check());
    await press(named(check() ?? document.createElement("p"), "Cancel job"));

    expect(asked).toContain("Customer canceled");
    expect(check()).toBeUndefined();
    expect(sentTo("cancelJob")).toHaveLength(1);
    expect(title()).toBe("Kevin Brooks");
    expect(panelText()).toContain("Job canceled.");
  });

  it("Given a phone's window, when Cancel job is picked under More and the dialog closes, then the focus is on More", async () => {
    setWindowWidth(500);
    await openJob(kevin());
    const more = inDialog("More");
    const check = () =>
      [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find((one) =>
        words(one.querySelector("h2")).includes("Cancel this job?"),
      );
    more?.focus();
    await press(more);
    const item = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      (one) => words(one) === "Cancel job",
    );

    await press(item);
    const inside = check()?.contains(document.activeElement);
    await press(named(check() ?? document.createElement("p"), "Keep job"));

    expect(inside).toBe(true);
    expect(check()).toBeUndefined();
    expect(title()).toBe("Kevin Brooks");
    expect(more).toBeDefined();
    expect(document.activeElement).toBe(more);
  });

  it("Given a job open behind Filters, when Escape is pressed there, then only the filters close; the next one closes the job", async () => {
    await openJob(job());
    const filters = () =>
      [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find((one) =>
        words(one.querySelector("h2")).includes("Filter jobs"),
      );
    const panel = () =>
      [...document.querySelectorAll('[role="region"][aria-labelledby]')].map((one) =>
        words(one.querySelector("h2")),
      );
    const leaveByKey = async () => {
      act(() => {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
        );
      });
      await settle();
    };

    await press(button("Filters"));
    const both = { filters: filters()?.contains(document.activeElement), panel: panel() };
    await leaveByKey();
    const after = { filters: filters(), panel: panel() };
    act(() => dialog()?.focus());
    await leaveByKey();

    expect(both).toEqual({ filters: true, panel: ["Omar Haddad"] });
    expect(after).toEqual({ filters: undefined, panel: ["Omar Haddad"] });
    expect(panel()).toEqual([]);
  });

  it("Given Edit job or Resend, then today's form opens, and Cancel there returns to the job", async () => {
    const row = await openJob(kevin({ status: "offered" }), {
      openOffers: [{ techId: DANI, techName: "Dani", sentAt: "2026-12-22T20:06:00.000Z" }],
    });

    await press(inDialog("Edit job"));
    const edit = panelText();
    await press(inDialog("Cancel"));
    const afterEdit = title();
    await press(inDialog("Resend"));
    const resend = panelText();
    await press(inDialog("Cancel"));

    expect(edit).toContain(`Edit job · ${numberOf(row)}`);
    expect(resend).toContain("Resend to");
    expect([afterEdit, title()]).toEqual(["Kevin Brooks", "Kevin Brooks"]);
    expect(sentTo("editJob")).toEqual([]);
    expect(sentTo("sendOffers")).toEqual([]);
  });

  it('Given a tech with no name now, then the panel reads "Removed person"', async () => {
    await openJob(linda({ techName: null }));

    expect(title()).toBe("Linda Park");
    expect(panelText()).toContain("Removed person");
  });
});

describe("the job's panel: permissions", () => {
  const without = (...actions: string[]) => {
    auth.businesses = { [A]: EVERY.filter((one) => !actions.includes(one)) };
  };

  it('Given no `customer.view`, then "No access to customer details" shows, with no Call, Text, Map or fields', async () => {
    without("customer.view");

    // The API leaves these out for a person without customer.view.
    await openJob(kevin({ customerName: null, address: null }), {
      customer: null,
      leadSource: "google",
    });

    expect(title()).toBe("Car key");
    expect(panelText()).toContain("No access to customer details");
    expect(links().filter((one) => /^(tel|sms):|maps/.test(one.href))).toEqual([]);
    for (const label of ["Address", "Phone", "Notes"]) expect(panelText()).not.toContain(label);
  });

  it("Given no `job.assign`, then there is no Who can take it, Send or Resend, and the free techs are not asked for", async () => {
    const seen = [];
    for (const actions of [EVERY, EVERY.filter((one) => one !== "job.assign")]) {
      auth.businesses = { [A]: actions };
      for (const status of ["new", "offered"] as const) {
        api.sent.length = 0;
        await openJob(kevin({ status }));
        seen.push({
          who: section("Who can take it") !== undefined,
          main: footerButtons().filter((one) => /^(Send|Resend)/.test(one)).length,
          asked: sentTo("getFreeTechs").length > 0,
        });
      }
    }

    const all = { who: true, main: 1, asked: true };
    const none = { who: false, main: 0, asked: false };
    expect(seen).toEqual([all, all, none, none]);
  });

  it("Given no `job.create`, `job.cancel` or `team.manage`, then there is no Edit job, Cancel job or tech share", async () => {
    const seen = [];
    for (const action of ["none", "job.create", "job.cancel", "team.manage"]) {
      without(action);
      await openJob(job());
      seen.push({ footer: footerButtons(), share: panelText().includes("Tech share") });
    }

    expect(seen).toEqual([
      { footer: ["Cancel job", "Edit job", "Close the job"], share: true },
      { footer: ["Cancel job", "Close the job"], share: true },
      { footer: ["Edit job", "Close the job"], share: true },
      { footer: ["Cancel job", "Edit job", "Close the job"], share: false },
    ]);
  });

  it("Given no `job.change_amount_after_close`, then a done job shows amount, method and closed time, with no split and no Correct the amount", async () => {
    without("job.change_amount_after_close");

    await openJob(doneJob());

    const money = words(section("Money"));
    expect(money).toContain("$240.00");
    expect(money).toContain("Cash");
    expect(money).toContain("10:00 AM");
    for (const word of ["Tech share", "keeps", "gives you", "You keep"]) {
      expect(money).not.toContain(word);
    }
    expect(footerButtons()).toEqual([]);
    expect(sentTo("previewJobCorrection")).toEqual([]);
  });

  it("Given business A's open job, when the business changes to B, then the panel closes and nothing of A is asked for or shown", async () => {
    await openJob(kevin());
    const opened = title();
    const jobOfB = linda({ businessId: B });
    api.table = () => page([jobOfB]);
    auth.businesses = { [B]: EVERY };
    api.sent.length = 0;

    await renderAgain();

    const askedOfA = api.sent.filter(({ input }) => JSON.stringify(input).includes(A));
    expect(opened).toBe("Kevin Brooks");
    expect(dialog()).toBeNull();
    expect(room()).toBeUndefined();
    expect(shown()).toContain("Linda Park");
    expect(shown()).not.toContain("Kevin Brooks");
    expect(askedOfA).toEqual([]);
  });
});
