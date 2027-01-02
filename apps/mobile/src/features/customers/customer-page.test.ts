// Spec: agent-os/specs/2026-12-24-0400-phone-customers-v4 (B507): one customer's page.
import { callUrl } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backToFront, leave, open, seen, settle, start } from "../../../test/screen.fake";
import CustomerRoute from "../../app/customers/[customerId]";
import {
  A,
  B,
  bad,
  card,
  fakeApi,
  job,
  jobsGood,
  MARIA,
  NOW,
  never,
  OWNER,
} from "./fake-customers";

vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
// Its doors bring screens, which don't load in node.
vi.mock("./components/NewCustomer", () => ({ NewCustomer: () => null }));
vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../search", async () => (await import("../../../test/screen.fake")).search());
vi.mock("../new-job", async () => (await import("../../../test/screen.fake")).newJob());
vi.mock("../brand", () => ({ Mascot: "Mascot" }));

let api: ReturnType<typeof fakeApi>;
const REFUSED = "You can't see customers here.";
const PHONE = "+15551234567";
const openMaria = (businessId = A) => open(CustomerRoute, { customerId: MARIA, businessId });
/** The big buttons under who and where: their labels, and a press of one. */
const quick = (page: Awaited<ReturnType<typeof openMaria>>) =>
  page
    .parts("QuickActions")
    .flatMap((part) => part.actions as { label: string; onPress(): void }[]);
const pressQuick = async (page: Awaited<ReturnType<typeof openMaria>>, label: string) => {
  quick(page)
    .find((one) => one.label === label)
    ?.onPress();
  await settle();
};
const reload = async () => {
  void (seen.client as { refetchQueries(): Promise<void> }).refetchQueries();
  await settle();
};
const titles = (page: Awaited<ReturnType<typeof openMaria>>) => page.rows().map((row) => row.title);

beforeEach(async () => {
  await start(NOW);
  seen.businesses = { [A]: OWNER };
  api = fakeApi();
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the customer", () => {
  it('Given a customer saved in March this year, then the line reads "Customer since March"; last year, "Customer since March 2025"', async () => {
    // Already April in UTC, still March 31 in Chicago.
    api.world.customer = card({ createdAt: "2026-04-01T03:00:00.000Z" });
    const thisYear = await openMaria();

    const words = thisYear.words();

    expect(words).toContain("Customer since March");

    await leave();
    api.world.customer = card({ createdAt: "2025-03-10T16:00:00.000Z" });
    const lastYear = await openMaria();
    expect(lastYear.words()).toContain("Customer since March 2025");
  });

  it("Given a customer, when Call, Text or Directions is pressed, then the phone's own app opens, and Directions asks which one; with no address there is no Directions", async () => {
    const page = await openMaria();

    await pressQuick(page, "Call");
    await pressQuick(page, "Text");
    await pressQuick(page, "Directions");

    expect(seen.openUrl.mock.calls).toEqual([
      [callUrl(PHONE)],
      [expect.stringMatching(/^sms:\+15551234567(\?&body=)?$/)],
    ]);
    // Which map app: map-apps/open-directions.test.ts.
    expect(seen.actionSheet).toHaveBeenCalledWith(
      expect.objectContaining({ title: "2100 Ross Ave" }),
      expect.anything(),
    );

    await leave();
    api.world.customer = card({ lastAddress: null });
    const noAddress = await openMaria();
    expect(quick(noAddress).map(({ label }) => label)).toEqual(["Call", "Text"]);
  });

  it("Given the phone can't open it, then a line says so", async () => {
    seen.openUrl.mockImplementation(async () => Promise.reject(new Error("no app")));
    const page = await openMaria();
    const before = page.words();

    await pressQuick(page, "Call");

    const added = page.words().filter((word) => !before.includes(word));
    expect(added.join(" ")).toMatch(/couldn't|can't/i);
  });

  it("Given New job for a customer, when pressed, then the form has their name, phone and last address, in the customer's business", async () => {
    seen.businesses = { [A]: OWNER, [B]: OWNER };
    api.world.customer = card({ businessId: B });
    const page = await openMaria(B);

    await page.press("New job for Maria");

    expect(seen.router.push).toHaveBeenLastCalledWith({
      pathname: "/new-job",
      params: { businessId: B, phone: PHONE, name: "Maria Lopez", address: "2100 Ross Ave" },
    });
  });

  it('Given a customer, then Spent, Jobs and Last job come from `getCustomer`; with no job, Last job reads "None yet"', async () => {
    // The job search says something else: its totals must not be used.
    api.jobsAnswer(() => ({
      ok: true,
      value: {
        items: [],
        nextCursor: null,
        groups: [],
        totals: [{ businessId: A, jobs: 99, amountCents: 999900 }],
      },
    }));
    const page = await openMaria();

    const read = [page.reads("Spent", "$680"), page.reads("Jobs", "4")];

    expect(read).toEqual([true, true]);
    expect(page.reads("Last job", "Today")).toBe(true);

    await leave();
    api.world.customer = card({ lastJob: null, pastJobCount: 0, spentCents: 0 });
    const none = await openMaria();
    expect(none.reads("Last job", "None yet")).toBe(true);
  });

  // Spec: agent-os/specs/2026-12-27-2300-people-and-my-time
  it("Given New job, then it is in the bar at the bottom; without `job.create` there is no bar", async () => {
    const page = await openMaria();
    expect(page.has("PageFooter")).toBe(true);

    await leave();
    seen.businesses = { [A]: ["customer.view"] };
    const without = await openMaria();
    expect(without.words()).toContain("Maria Lopez");
    expect(without.has("PageFooter")).toBe(false);
  });

  it("Given an email or an address, then it has its row; without one there is no row", async () => {
    const full = await openMaria();

    const rows = [
      full.reads("Phone", "555-123-4567"),
      full.reads("Email", "maria@example.com"),
      full.reads("Address", "2100 Ross Ave"),
    ];

    expect(rows).toEqual([true, true, true]);

    await leave();
    api.world.customer = card({ email: null, lastAddress: null });
    const bare = await openMaria();
    expect(bare.reads("Phone", "555-123-4567")).toBe(true);
    expect(bare.words()).not.toContain("Email");
    expect(bare.words()).not.toContain("Address");
  });

  // Spec: agent-os/specs/2026-12-25-2000-customer-email-added-by (B596)
  it.each([
    ["Dani Reyes", "Email, added by Dani Reyes"],
    [null, "Email, added by Removed person"],
  ])(
    'Given `emailAddedBy` has a name (%s), then the email\'s label is "%s"',
    async (name, label) => {
      api.world.customer = card({ emailAddedBy: { name } });

      const page = await openMaria();

      expect(page.reads(label, "maria@example.com")).toBe(true);
      expect(page.words()).not.toContain("Email");
    },
  );

  it('Given `emailAddedBy` is null or missing, then the label is "Email"', async () => {
    for (const parts of [{ emailAddedBy: null }, {}]) {
      api.world.customer = card(parts);
      const page = await openMaria();

      expect(page.reads("Email", "maria@example.com")).toBe(true);
      await leave();
    }
  });

  it("Given a customer with more jobs than one page, when the list is scrolled, then the rest load, and a job on both pages shows once", async () => {
    api.jobsAnswer((input) =>
      input.body?.cursor ? jobsGood([job(1042), job(1041)]) : jobsGood([job(1042)], "page-2"),
    );
    const page = await openMaria();

    page.scrollToEnd();
    page.scrollToEnd();
    await settle();

    expect(api.jobAsks().map((input) => input.body)).toEqual([
      { businessId: A, customerId: MARIA, limit: 25 },
      { businessId: A, customerId: MARIA, limit: 25, cursor: "page-2" },
    ]);
    expect(titles(page)).toEqual(["Lockout #1042", "Lockout #1041"]);
  });

  it('Given a done, open and canceled job, then the rows read "Lockout #1042" over "Today, Dani" with "$185" at the end of the done one and nothing at the end of the others', async () => {
    api.world.jobs = [
      job(1042),
      job(1041, { status: "accepted", amountCents: null }),
      job(1040, { status: "canceled", amountCents: null }),
    ];

    const page = await openMaria();

    expect(page.rows()).toEqual([
      { title: "Lockout #1042", line: "Today, Dani", end: "$185" },
      { title: "Lockout #1041", line: "Today, Dani, Accepted", end: undefined },
      { title: "Lockout #1040", line: "Today, Dani, Canceled", end: undefined },
    ]);
  });

  it('Given a job with no tech, then the line reads "Dec 14, Needs a tech"; given an erased tech, then it names "Removed person"', async () => {
    const start = "2026-12-15T03:00:00.000Z";
    api.world.jobs = [
      job(1042, { status: "new", techId: null, techName: null, start, amountCents: null }),
      job(1041, { techName: null, start }),
    ];

    const page = await openMaria();

    expect(page.rows().map((row) => row.line)).toEqual([
      "Dec 14, Needs a tech",
      "Dec 14, Removed person",
    ]);
  });

  it("Given the jobs fail to load, then the customer still shows and the Jobs card has Try again, which asks only for the jobs", async () => {
    api.jobsAnswer(() => bad("service_unavailable"));
    const page = await openMaria();
    const customerAsks = api.asked("getCustomer").length;

    const shown = page.words();
    api.jobsAnswer(() => jobsGood([job(1042)]));
    await page.press("Try again");

    expect(shown).toContain("Maria Lopez");
    expect(api.asked("getCustomer")).toHaveLength(customerAsks);
    expect(api.jobAsks()).toHaveLength(2);
    expect(titles(page)).toEqual(["Lockout #1042"]);
  });
});

// Spec: agent-os/specs/2026-12-24-0910-customers-last-served (B580, B600)
describe("the customer's jobs in their history", () => {
  const cardTitles = (page: Awaited<ReturnType<typeof openMaria>>) =>
    [...page.parts("CardPart"), ...page.parts("GroupCard")].map((part) => part.title);

  it('Given an open job quoted $130, a done one of $185 and a canceled one, then the rows of the customer end with "Quote $130", "$185" and nothing; an open job with no quote ends with nothing', async () => {
    api.world.jobs = [
      job(1042, { status: "accepted", amountCents: null, quotedPriceCents: 13000 }),
      job(1041, { quotedPriceCents: null }),
      job(1040, { status: "canceled", amountCents: null }),
      job(1039, { status: "new", amountCents: null }),
    ];

    const page = await openMaria();

    expect(page.rows().map((row) => row.end)).toEqual(["Quote $130", "$185", undefined, undefined]);
  });

  it("Given a job with notes, then they stand under its line; given none, the row is as before", async () => {
    api.world.jobs = [job(1042, { notes: "Gate code 4411\nRing twice" }), job(1041)];

    const page = await openMaria();

    expect(page.rows().map((row) => row.line)).toEqual([
      "Today, Dani\nGate code 4411\nRing twice",
      "Today, Dani",
    ]);
  });

  it('Given 30 jobs on two pages, then each is its own item of the list, in one card that says "Jobs" and "Newest first" once, at its first row', async () => {
    const jobs = [...Array(30).keys()].map((i) => job(1100 - i));
    api.jobsAnswer((input) =>
      input.body?.cursor ? jobsGood(jobs.slice(25)) : jobsGood(jobs.slice(0, 25), "page-2"),
    );
    const page = await openMaria();

    page.scrollToEnd();
    await settle();

    expect(page.rows()).toHaveLength(30);
    expect(page.listItems()).toBe(30);
    const parts = page.parts("CardPart");
    expect(parts.map((part) => [part.title, part.count, part.isFirst, part.isLast])).toEqual(
      jobs.map((_, i) => [
        i === 0 ? "Jobs" : undefined,
        i === 0 ? "Newest first" : undefined,
        i === 0,
        i === 29,
      ]),
    );
    expect(cardTitles(page).filter((title) => title === "Jobs")).toHaveLength(1);
    expect(page.words().filter((word) => word === "Newest first")).toHaveLength(1);
  });

  it("Given the jobs load, fail, or there are none, then the card says so as before, and Try again asks only for the jobs", async () => {
    api.jobsAnswer(() => jobsGood([]));
    const none = await openMaria();
    expect(none.words()).toContain("No jobs yet");
    expect(cardTitles(none)).toContain("Jobs");

    await leave();
    api.jobsAnswer(() => bad("service_unavailable"));
    const failed = await openMaria();
    expect(failed.words()).toContain("The jobs couldn't load.");
    expect(cardTitles(failed)).toContain("Jobs");
    const [customerAsks, jobAsks] = [api.asked("getCustomer").length, api.jobAsks().length];
    await failed.press("Try again");
    expect(api.asked("getCustomer")).toHaveLength(customerAsks);
    expect(api.jobAsks()).toHaveLength(jobAsks + 1);

    await leave();
    api.jobsAnswer(never);
    const loading = await openMaria();
    expect(loading.words()).toContain("Loading jobs…");
    expect(cardTitles(loading)).toContain("Jobs");
  });
});

describe("states of the customer", () => {
  it("Given a failed reload of the list or the customer, then the last answer stays with a line", async () => {
    const page = await openMaria();
    const before = page.words();

    api.routes.getCustomer = () => bad("service_unavailable");
    api.jobsAnswer(() => bad("service_unavailable"));
    await reload();

    expect(page.words()).toContain("Maria Lopez");
    expect(titles(page)).toEqual(["Lockout #1042"]);
    expect(page.words().filter((word) => !before.includes(word))).not.toEqual([]);
  });

  it.each([
    ["the customer", "permission_denied"],
    ["the customer", "not_found"],
    ["the customer", "no_business"],
    ["the jobs", "permission_denied"],
    ["the jobs", "not_found"],
    ["the jobs", "no_business"],
  ])(
    "Given the list or the customer is read again and refused (403, 404 or `no_business`), then nothing that was read stays, also when the next read gets no answer (%s, %s)",
    async (which, code) => {
      const page = await openMaria();

      if (which === "the jobs") api.jobsAnswer(() => bad(code));
      else api.routes.getCustomer = () => bad(code);
      await reload();
      const refused = page.text();
      api.routes.getCustomer = () => bad("service_unavailable");
      api.jobsAnswer(() => bad("service_unavailable"));
      await reload();

      expect(refused).toContain(REFUSED);
      for (const text of [refused, page.text()]) {
        expect(text).not.toMatch(/Maria|123-4567|Ross Ave|#1042/);
      }
    },
  );

  it("Given a later page of customers or jobs is refused, then the pages before it go too (jobs)", async () => {
    api.jobsAnswer((input) =>
      input.body?.cursor ? bad("permission_denied") : jobsGood([job(1042)], "page-2"),
    );
    const page = await openMaria();

    page.scrollToEnd();
    await settle();

    expect(page.text()).not.toContain("#1042");
    expect(page.words()).toContain(REFUSED);
  });

  it.each(["screen", "app"] as const)(
    "Given the screen or the app comes back to the front, then it is read again; answers leave memory with the screen (the customer, %s)",
    async (what) => {
      await openMaria();
      const before = [api.asked("getCustomer").length, api.jobAsks().length];

      await backToFront(what);
      const again = [api.asked("getCustomer").length, api.jobAsks().length];
      await leave();

      expect(again).toEqual(before.map((count) => count + 1));
      const cache = seen.client as {
        getQueryCache(): { getAll(): { state: { data: unknown } }[] };
      };
      const data = cache
        .getQueryCache()
        .getAll()
        .map((query) => query.state.data);
      expect(JSON.stringify(data)).not.toMatch(/Maria|5551234567/);
    },
  );
});

describe("permissions of the customer", () => {
  it("Given no `customer.view` anywhere, when the list's address is opened, then nothing is asked and it says \"You can't see customers here.\"; the same for a customer of a business without it", async () => {
    seen.businesses = { [A]: OWNER, [B]: ["job.create"] };

    const page = await openMaria(B);

    expect(api.asked("getCustomer", "searchJobs", "searchJobsTable")).toEqual([]);
    expect(page.words()).toContain(REFUSED);
  });

  it("Given `job.create` in business A only, then a customer of B has no New job", async () => {
    seen.businesses = { [A]: OWNER, [B]: ["customer.view"] };
    api.world.customer = card({ businessId: B });

    const page = await openMaria(B);

    expect(page.words()).toContain("Maria Lopez");
    expect(page.words().join(" ")).not.toContain("New job");
  });
});
