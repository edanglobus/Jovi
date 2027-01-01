// Spec: agent-os/specs/2026-12-26-0800-other-business-notices (B708). The bell and the Jobs page under one
// router, with the route's real search check; the API and the signed in person are fakes. A is the
// business Jobs shows, in Chicago; B is "Bell Locks", in Los Angeles, two hours behind. The first line of
// the spec is in job-notices.dom.test.tsx, the Estimate and Invoice pages in their own features.
import type { ClientListedNotification, JobsTableRow } from "@jovi/shared";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  A,
  api,
  assignTo,
  auth,
  B,
  button,
  DANI,
  detailOf,
  detailsOf,
  dialog,
  failed,
  filterBy,
  freeTechs,
  grace,
  host,
  inDialog,
  job,
  kevin,
  later,
  linda,
  lines,
  NOW,
  never,
  OWNER,
  ok,
  openButton,
  openFresh,
  PANEL,
  page,
  press,
  readAgain,
  rowOf,
  search,
  searchBox,
  sentTo,
  settle,
  setUp,
  shown,
  tearDown,
  words,
} from "../../../test/jobs-page.fake";
import { CHICAGO } from "../../../test/jobs-table.fake";
import { JobsPage, jobsSearch } from "../jobs";
import { loadPanel, NotificationsBell } from "../notifications";
import { LinkProvider, phoneText, RouterLink } from "../ui";

vi.mock("../../api", async () => (await import("../../../test/jobs-page.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/jobs-page.fake")).fakeAuth);

/** A third business, last by id. */
const C = "0193b6a0-7c00-7000-8000-00000000000c";
const LOS_ANGELES = "America/Los_Angeles";
/** Sees and closes every job. */
const CLOSER = [...OWNER, "job.close"];
const NOT_OPEN = "This job didn't open";
const ASSIGN_FAILED = "Couldn't assign Car key";
const JOB_CHANGED = "The job just changed. Check the calendar and pick a tech again.";

// The panel is not in the first load: here it is there before the bell is pressed.
beforeAll(loadPanel);

let omar: JobsTableRow;
let lindas: JobsTableRow;
/** B's job. */
let nora: JobsTableRow;
let nextNotice = 0;

const urlIn = (business: string, row: JobsTableRow) => `/jobs?job=${row.id}&business=${business}`;
const urlOf = (row: JobsTableRow) => `/jobs?job=${row.id}`;
/** A `job_closed` notice of B's job, not read yet. */
const notice = (parts: Partial<ClientListedNotification> = {}): ClientListedNotification => {
  nextNotice += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(nextNotice).padStart(12, "e")}`,
    businessId: B,
    category: "job_closed",
    jobId: nora.id,
    createdAt: NOW,
    readAt: null,
    businessName: "Bell Locks",
    jobTitle: "Rekey",
    jobNumber: null,
    amountCents: null,
    exportId: null,
    addedJob: null,
    ...parts,
  };
};
const listNotices = (...items: ClientListedNotification[]) => {
  api.answers.listNotifications = () => ok({ items, nextCursor: null });
};

/** Every answer of the API is of the business it is asked for, as the real one's. */
function serve(ofB: JobsTableRow) {
  nora = ofB;
  api.table = (body) =>
    body.businessId === B
      ? page(body.q === `#${nora.number}` ? [nora] : [], { timeZone: LOS_ANGELES })
      : page([omar, lindas]);
  api.answers.getJobDetail = (input) =>
    detailsOf(input.query?.businessId === B ? [nora] : [omar, lindas])(input);
  api.answers.getCalendar = zones;
}
const zones = ({ query }: { query?: Record<string, unknown> }) =>
  ok({
    timeZone: query?.businessId === B ? LOS_ANGELES : CHICAGO,
    from: query?.from,
    days: 1,
    techs: [{ id: DANI, name: "Dani" }],
    jobs: [],
  });
/** The API refuses everything of B; A still answers. */
function refuseB(code = "permission_denied") {
  const { getJobDetail } = api.answers;
  const { table } = api;
  api.table = (body) => (body.businessId === B ? failed(code) : table(body));
  api.answers.getJobDetail = (input) =>
    input.query?.businessId === B ? failed(code) : getJobDetail?.(input);
  api.answers.getCalendar = (input) =>
    input.query?.businessId === B ? failed(code) : zones(input);
}

/** Opens the app at this address, with nothing held: a new tab, or a reload. */
async function openAt(at: string) {
  const top = createRootRoute({
    component: () => (
      <LinkProvider value={RouterLink}>
        <NotificationsBell />
        <Outlet />
      </LinkProvider>
    ),
  });
  const home = createRoute({
    getParentRoute: () => top,
    path: "/",
    component: () => <p>Today's page</p>,
  });
  const jobs = createRoute({
    getParentRoute: () => top,
    path: "/jobs",
    validateSearch: jobsSearch,
    component: JobsPage,
  });
  const router = createRouter({
    routeTree: top.addChildren([home, jobs]),
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  await openFresh(<RouterProvider router={router} />);
  return {
    url: () => router.state.location.href,
    back: async () => {
      router.history.back();
      await settle();
    },
  };
}

const openBell = () => press(button("Notifications"));
const bellRows = () => [
  ...document.querySelectorAll('[role="dialog"][aria-label="Notifications"] li'),
];
/** Where each row of the bell goes, from the top; null: the row is no link. */
const links = () => bellRows().map((row) => row.querySelector("a")?.getAttribute("href") ?? null);
/** The first row's link. */
function firstLink(): HTMLElement {
  const link = bellRows()[0]?.querySelector("a");
  if (!link) throw new Error("The notice's row is no link");
  return link;
}
/** Opens the bell and presses its first row. */
async function pressNotice() {
  await openBell();
  await press(firstLink());
}
/** The title of the open job's panel; null when none is open. */
const title = () => (dialog() ? words(dialog()?.querySelector("h2")) : null);
/** The line under the panel's title. */
const facts = () => lines(dialog()).find((line) => line.includes("about 1 hr")) ?? "";
/** Where the panel's links into the app go. */
const panelLinks = (start: string) =>
  [...(dialog()?.querySelectorAll("a") ?? [])]
    .map((one) => one.getAttribute("href") ?? "")
    .filter((href) => href.startsWith(start));
const chips = () =>
  [...host.querySelectorAll('button[aria-label^="Remove "]')].map((one) =>
    one.getAttribute("aria-label")?.replace("Remove ", ""),
  );
/** What the list asked: not the search for one job by its number. */
const listAsks = () => api.asked.filter((body) => !String(body.q ?? "").startsWith("#"));
const numberAsks = () => api.asked.filter((body) => String(body.q ?? "").startsWith("#"));
/** The businesses named by every call about this job. */
const businessesAskedFor = (row: JobsTableRow) => [
  ...new Set(
    api.sent
      .filter(({ input }) => input.params?.jobId === row.id)
      .map(({ input }) => input.query?.businessId ?? input.body?.businessId),
  ),
];

beforeEach(() => {
  setUp();
  auth.businesses = { [A]: CLOSER, [B]: CLOSER };
  omar = job();
  lindas = linda();
  serve(job({ businessId: B, customerName: "Nora Bell", address: "9 Harbor St" }));
  api.answers.listMyBusinesses = () =>
    ok({
      businesses: [
        { id: A, name: "Rossi Locksmith", owner: true, features: [] },
        { id: B, name: "Bell Locks", owner: true, features: [] },
      ],
    });
  api.answers.getFreeTechs = freeTechs;
  api.answers.readNotification = () => ok({ notification: {} });
  listNotices(notice());
});
afterEach(tearDown);

describe("the row", () => {
  it("Given a notice of A, then its row is a link to `/jobs?job=<id>`, with no business", async () => {
    // B's row beside it names its business: only A's goes without.
    listNotices(notice({ businessId: A, jobId: omar.id }), notice());
    await openAt("/");

    await openBell();

    expect(links()).toEqual([urlOf(omar), urlIn(B, nora)]);
  });

  it("Given a `job_closed` row of B is pressed, then B's job opens in the panel over A's list, the bell's panel closes and the notice is marked read", async () => {
    const closed = notice();
    listNotices(closed);
    const at = await openAt("/");

    await pressNotice();

    expect(at.url()).toBe(urlIn(B, nora));
    expect(title()).toBe("Nora Bell");
    expect(words(host)).toContain("Linda Park");
    expect(button("Notifications")?.getAttribute("aria-expanded")).toBe("false");
    expect(sentTo("readNotification").map((one) => one.input.params)).toEqual([
      { notificationId: closed.id },
    ]);
  });

  it("Given a notice of B whose `jobTitle` is null, then its row is no link", async () => {
    // The same notice with a title is the link: only the title makes the difference.
    listNotices(notice({ jobTitle: null }), notice());
    await openAt("/");

    await openBell();

    expect(links()).toEqual([null, urlIn(B, nora)]);
  });
});

describe("the panel", () => {
  it("Given B's job is open from the link, then every read of the panel names B, and the list is still asked for A only", async () => {
    await openAt(urlIn(B, nora));

    expect(title()).toBe("Nora Bell");
    expect(sentTo("getJobDetail").length).toBeGreaterThan(0);
    expect(businessesAskedFor(nora)).toEqual([B]);
    expect(numberAsks().map((body) => body.businessId)).not.toContain(A);
    expect([...new Set(listAsks().map((body) => body.businessId))]).toEqual([A]);
  });

  it("Given B's job is open, then the line under its title starts with B's name, and its times are in B's time zone", async () => {
    await openAt(urlIn(B, nora));

    // 23:15 UTC: 5:15 PM in A's Chicago. Its history starts at 19:48 UTC: 1:48 PM there.
    expect(facts()).toMatch(/^Bell Locks · Rekey, 2 locks · Today, 3:15 PM · /);
    expect(words(dialog())).toContain("11:48 AM");
    expect(words(dialog())).not.toMatch(/5:15 PM|\b1:48 PM/);
  });

  it("Given the business names can't be read, then B's job still opens, with no name", async () => {
    api.answers.listMyBusinesses = () => failed("internal");

    await openAt(urlIn(B, nora));

    expect(title()).toBe("Nora Bell");
    expect(facts()).toMatch(/^Rekey, 2 locks · Today, 3:15 PM · /);
  });

  it("Given B's job is open, when a tech is assigned in it, then the call names B", async () => {
    serve(kevin({ businessId: B, customerName: "Nora Bell" }));
    api.answers.assignJob = () => ok({ job: {}, techNotified: true });
    await openAt(urlIn(B, nora));
    expect(title()).toBe("Nora Bell");

    await press(assignTo("Dani"));

    expect(sentTo("assignJob").map(({ input }) => input)).toEqual([
      { params: { jobId: nora.id }, body: { businessId: B, techId: DANI } },
    ]);
  });

  it("Given an assign in B fails after its panel closed, then the page's banner names the job and says why", async () => {
    serve(kevin({ businessId: B, customerName: "Nora Bell" }));
    const reply = later();
    api.answers.assignJob = () => reply.promise;
    await openAt(urlIn(B, nora));
    expect(title()).toBe("Nora Bell");
    await press(assignTo("Dani"));
    await press(inDialog("Close"));
    const closed = title();

    reply.answer(failed("job_not_open"));
    await settle();

    const banner = [...host.querySelectorAll('[role="alert"]')].map(words).join(" ");
    expect(closed).toBeNull();
    expect(banner).toContain(`${ASSIGN_FAILED} · #${nora.number}`);
    expect(banner).toContain(JOB_CHANGED);
  });

  it("Given B's job is open, when it is closed, then the address is `/jobs` and A's list has its filters and search as before", async () => {
    const at = await openAt("/jobs");
    await filterBy("Cash");
    await search("lake");
    await pressNotice();
    expect(title()).toBe("Nora Bell");

    await press(inDialog("Close"));

    expect(title()).toBeNull();
    expect(at.url()).toBe("/jobs");
    expect(chips()).toEqual(["Cash"]);
    expect(searchBox()?.value).toBe("lake");
    expect(listAsks().at(-1)).toMatchObject({
      businessId: A,
      paymentMethods: ["cash"],
      q: "lake",
    });
  });

  it("Given B's job is open, when a row of A is pressed, then A's job shows alone in the panel, with A's reads, and the address is `/jobs`", async () => {
    const at = await openAt(urlIn(B, nora));
    expect(title()).toBe("Nora Bell");

    await press(openButton(rowOf("Linda Park")));

    expect(title()).toBe("Linda Park");
    expect(document.querySelectorAll(PANEL)).toHaveLength(1);
    expect(words(dialog())).not.toMatch(/Nora Bell|9 Harbor St|Bell Locks/);
    expect(businessesAskedFor(lindas)).toEqual([A]);
    expect(at.url()).toBe("/jobs");
  });

  it("Given a job of A is open, when a row of B is pressed in the bell, then B's job takes its place, with nothing of A's in it", async () => {
    await openAt("/jobs");
    await press(openButton(rowOf("Linda Park")));
    expect(title()).toBe("Linda Park");

    await pressNotice();

    expect(title()).toBe("Nora Bell");
    expect(document.querySelectorAll(PANEL)).toHaveLength(1);
    expect(words(dialog())).not.toMatch(/Linda Park|410 Lake Ave|Carlos|Smart lock/);
    expect(businessesAskedFor(nora)).toEqual([B]);
  });

  it("Given A has no jobs at all, when the link opens, then B's job opens", async () => {
    const { table } = api;
    api.table = (body) => (body.businessId === A ? page([], { allJobs: 0 }) : table(body));

    await openAt(urlIn(B, nora));

    expect(title()).toBe("Nora Bell");
  });

  it.each([
    ["it fails", () => failed("internal")],
    ["it is refused", () => failed("permission_denied")],
    ["it is still on its way", never],
  ])(
    "Given A's list can't be read, when the link opens, then B's job opens (%s)",
    async (_, answer) => {
      const { table } = api;
      api.table = (body) => (body.businessId === A ? answer() : table(body));

      await openAt(urlIn(B, nora));

      expect(title()).toBe("Nora Bell");
    },
  );

  it("Given B's time zone can't be read, then Jobs shows \"This job didn't open\", and Try again opens it", async () => {
    api.answers.getCalendar = (input) =>
      input.query?.businessId === B ? failed("internal") : zones(input);
    await openAt(urlIn(B, nora));
    const before = { title: title(), page: words(host) };
    api.answers.getCalendar = zones;

    expect(before.title).toBeNull();
    expect(before.page).toContain(NOT_OPEN);
    expect(before.page).toContain("Linda Park");
    await press(button("Try again"));
    expect(title()).toBe("Nora Bell");
    expect(words(host)).not.toContain(NOT_OPEN);
  });
});

describe("the address", () => {
  it("Given the address of B's job is opened fresh (a new tab, a reload), then B's job opens", async () => {
    const newTab = await openAt(urlIn(B, nora));
    const first = title();

    // A reload keeps the address and nothing else.
    await openAt(newTab.url());

    expect(first).toBe("Nora Bell");
    expect(newTab.url()).toBe(urlIn(B, nora));
    expect(title()).toBe("Nora Bell");
  });

  it("Given B's row is pressed with ctrl, then this tab stays on its page and its address", async () => {
    const at = await openAt("/");
    await openBell();
    const link = firstLink();

    act(() => {
      link.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }),
      );
    });
    await settle();

    expect(link.getAttribute("href")).toBe(urlIn(B, nora));
    expect(at.url()).toBe("/");
    expect(words(host)).toContain("Today's page");
  });

  it("Given B's job was opened from Today, when Back is pressed, then Today shows and the panel is gone", async () => {
    const at = await openAt("/");
    await pressNotice();
    expect(title()).toBe("Nora Bell");

    await at.back();

    expect(at.url()).toBe("/");
    expect(words(host)).toContain("Today's page");
    expect(dialog()).toBeNull();
  });

  it("Given a `business` that is no UUID, then the plain list opens", async () => {
    // Omar's job is A's own: without the bad business this link would open it.
    await openAt(`/jobs?job=${omar.id}&business=nope`);

    expect(title()).toBeNull();
    expect(sentTo("getJobDetail")).toEqual([]);
    expect(words(host)).toContain("Linda Park");
    expect(words(host)).not.toContain(NOT_OPEN);
  });

  it("Given a `business` that is A's, then the job opens as with no business", async () => {
    await openAt(urlOf(omar));
    const plain = { title: title(), panel: words(dialog()) };

    await openAt(urlIn(A, omar));

    expect(plain.title).toBe("Omar Haddad");
    expect({ title: title(), panel: words(dialog()) }).toEqual(plain);
    expect(businessesAskedFor(omar)).toEqual([A]);
  });
});

describe("ways out", () => {
  it("Given B's job is open, then its Estimate and Invoice links carry `business=<B>`, and those of a job of A carry none", async () => {
    await openAt(urlIn(B, nora));
    const ofB = panelLinks("/jobs/");

    await press(openButton(rowOf("Omar Haddad")));

    expect(ofB).toEqual([
      `/jobs/${nora.id}/estimate?business=${B}`,
      `/jobs/${nora.id}/invoice?business=${B}`,
    ]);
    expect(panelLinks("/jobs/")).toEqual([`/jobs/${omar.id}/estimate`, `/jobs/${omar.id}/invoice`]);
  });

  it("Given B's job is open, then its Details have no link to the customer, and a job of A has it", async () => {
    await openAt(urlIn(B, nora));
    const ofB = { title: title(), links: panelLinks("/customers") };

    await press(openButton(rowOf("Omar Haddad")));

    expect(ofB).toEqual({ title: "Nora Bell", links: [] });
    expect(panelLinks("/customers")).toEqual([`/customers?customer=${omar.customerId}`]);
  });
});

describe("permissions", () => {
  it("Given a person who sees every job in A and only takes jobs in B, then a `job_offer` of B is no link", async () => {
    // In C they see every job: only what they may do makes the difference.
    auth.businesses = { [A]: OWNER, [B]: ["job.accept"], [C]: OWNER };
    listNotices(
      notice({ category: "job_offer" }),
      notice({ category: "job_offer", businessId: C }),
    );
    await openAt("/");

    await openBell();

    expect(links()).toEqual([null, urlIn(C, nora)]);
  });

  it.each([
    ["needs a tech", kevin],
    ["arrived", grace],
  ] as const)(
    "Given a person with `job.assign` and `job.close` in A but not in B, when B's job opens, then it has no Assign, Close job, Estimate or Invoice (%s)",
    async (_, row) => {
      auth.businesses = { [A]: CLOSER, [B]: ["job.view_all", "customer.view"] };
      serve(row({ businessId: B, customerName: "Nora Bell" }));

      await openAt(urlIn(B, nora));

      expect(title()).toBe("Nora Bell");
      const buttons = [...(dialog()?.querySelectorAll("button") ?? [])].map(words);
      expect(buttons.filter((one) => /^(Assign|Send to|Close (the )?job)/.test(one))).toEqual([]);
      expect(panelLinks("/jobs/")).toEqual([]);
      const asked = api.sent.map((one) => one.id);
      expect(asked).not.toContain("getFreeTechs");
      expect(asked).not.toContain("getJobEstimate");
      expect(asked).not.toContain("getJobInvoice");
    },
  );

  it("Given a person who left B, when an old link to its job is opened and the API refuses it, then Jobs shows \"This job didn't open\" over A's list, and nothing asks A for that job", async () => {
    auth.businesses = { [A]: CLOSER };
    refuseB();

    await openAt(urlIn(B, nora));

    expect(title()).toBeNull();
    expect(words(host)).toContain(NOT_OPEN);
    expect(words(host)).toContain("Linda Park");
    expect(businessesAskedFor(nora)).not.toContain(A);
    expect(numberAsks().filter((body) => body.businessId === A)).toEqual([]);
  });

  it("Given B's job is open, when a new read of it is refused, then the customer's name, phone and address leave the page", async () => {
    const { phone } = detailOf(nora).customer as { phone: string };
    const secrets = ["Nora Bell", phoneText(phone), "9 Harbor St", phone];
    await openAt(urlIn(B, nora));
    const all = () => shown() + document.body.innerHTML;
    expect(secrets.filter((one) => !all().includes(one))).toEqual([]);
    refuseB();

    await readAgain();

    expect(secrets.filter((one) => all().includes(one))).toEqual([]);
  });
});
