// Spec: agent-os/specs/2026-12-24-1100-web-no-business (B566): Customers after a refusal. The whole page in
// the shell on the app's query client, every draw looked at (test/after-refusal.fake.tsx); the API is
// a fake (test/people-api.fake.ts). Now is 2:10 PM, Tuesday Dec 22 2026, Chicago.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askInto500,
  OnAppClient,
  REFUSALS,
  refuse,
  seenSince,
  startAppClient,
} from "../../../test/after-refusal.fake";
import { api } from "../../../test/jobs-page.fake";
import {
  jobRows,
  openPage,
  panels,
  panelText,
  pressRow,
  setUp,
  tearDown,
  title,
} from "../../../test/people-panel.fake";

vi.mock("../../api", async () => (await import("../../../test/people-api.fake")).fakeApi);
vi.mock("../auth", async () => (await import("../../../test/people-api.fake")).fakeAuth);

const ERROR = "Customers couldn't load";
const set = (route: string) => (answer: () => unknown) => {
  api.answers[route] = answer;
};
async function openSarah() {
  await openPage("/customers", (page) => <OnAppClient>{page}</OnAppClient>);
  await pressRow("Sarah Miller");
}

beforeEach(() => {
  setUp();
  startAppClient();
});
afterEach(tearDown);

describe("Customers: a refusal, then a 500", () => {
  it.each(REFUSALS)(
    "Given Customers is refused with a customer open (%s), when the next read gets a 500, then no name or phone shows, also while it is asked",
    async (code) => {
      await openSarah();
      const held = [title(), panelText().includes("(512) 201-4410")];

      const refused = await refuse(set("searchCustomers"), code);
      await askInto500(set("searchCustomers"));

      expect(held).toEqual(["Sarah Miller", true]);
      expect(refused.page).toContain(ERROR);
      expect(seenSince(["Sarah Miller", "(512) 201-4410", "James Carter"])).toEqual([]);
      expect(panels()).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the business day is refused (%s) with a customer open, when it is asked again, then no name or phone shows until Customers is read again",
    async (code) => {
      const usual = api.answers.getCalendar;
      await openSarah();
      const held = title();

      const refused = await refuse(set("getCalendar"), code);
      await askInto500(set("getCalendar"));
      Object.assign(api.answers, { getCalendar: usual });
      await askInto500(set("searchCustomers"));

      expect(held).toBe("Sarah Miller");
      expect(refused.page).toContain(ERROR);
      expect(seenSince(["Sarah Miller", "(512) 201-4410", "James Carter"])).toEqual([]);
    },
  );

  it.each(REFUSALS)(
    "Given the open customer's jobs are refused (%s), when the next read gets a 500, then no job of theirs shows",
    async (code) => {
      await openSarah();
      const held = jobRows("Jobs");

      await refuse(set("searchJobs"), code);
      await askInto500(set("searchJobs"));

      expect(held).toHaveLength(4);
      expect(held.join(" ")).toContain("$180.00");
      expect(title()).toBe("Sarah Miller");
      expect(seenSince(["$180.00", "$165.00", "Lock change"], "panel")).toEqual([]);
      expect(jobRows("Jobs")).toEqual([]);
    },
  );
});

describe("Customers: `no_business` is a refusal", () => {
  it('Given Customers gets `no_business`, then the page shows its error, not the held rows under "Couldn\'t refresh"', async () => {
    await openSarah();

    const refused = await refuse(set("searchCustomers"), "no_business");

    expect(refused.page).toContain(ERROR);
    expect(refused.page).not.toContain("Couldn't refresh");
    expect(refused.page).not.toContain("Sarah Miller");
  });
});
