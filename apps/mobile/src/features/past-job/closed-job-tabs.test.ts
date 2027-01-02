// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902), "The job page": a closed job in the new look.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, fakeRoutes, good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { PastJobScreen } from "./screens/PastJobScreen";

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
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../not-paid", async () => (await import("../../../test/screen.fake")).notPaid());
vi.mock("../invoices", () => ({
  InvoiceCard: "InvoiceCard",
  InvoiceButton: "InvoiceButton",
}));
vi.mock("./components/PhotoFullScreen", () => ({ PhotoFullScreen: "PhotoFullScreen" }));
vi.mock("../thanks", () => ({ ThanksCard: "ThanksCard" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
const step = (fromStatus: string | null, toStatus: string, byName: string, time: string) => ({
  fromStatus,
  toStatus,
  byName,
  at: `2026-12-22T${time}:00.000Z`,
});
const job = {
  id: JOB,
  number: 1042,
  businessId: A,
  status: "done",
  jobType: { name: "Lock change" },
  techId: DANI,
  techName: "Dani Reyes",
  leadSource: "yelp",
  scheduledAt: "2026-12-22T18:00:00.000Z",
  createdAt: "2026-12-22T14:00:00.000Z",
  quotedPriceCents: 15_000,
  customer: { name: "Maria Lopez", phone: "+12025550308", address: "412 Elm St", notes: null },
  timeline: [
    step(null, "new", "Sam Cole", "14:00"),
    step("new", "accepted", "Dani Reyes", "14:05"),
    step("accepted", "on_the_way", "Dani Reyes", "17:40"),
    step("on_the_way", "arrived", "Dani Reyes", "18:00"),
    step("arrived", "done", "Dani Reyes", "18:50"),
  ],
};
const money = {
  amountCents: 22_000,
  paymentMethod: "cash",
  paidTo: "tech",
  techPercent: 35,
  businessPercent: 65,
  techName: "Dani Reyes",
  businessName: "Bright Home",
  partsByTechCents: 2_000,
  partsByBusinessCents: 0,
  techCutCents: 5_000,
  businessCutCents: 13_000,
  receiptSentAt: null as string | null,
};
const FIX = ["job.view_all", "job.change_amount_after_close"];

async function openClosed(parts: object = {}, routes: Parameters<typeof fakeRoutes>[0] = {}) {
  const api = fakeRoutes({
    getJobDetail: () => good({ job: { ...job, ...parts } }),
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobClosePhoto: () => good({ photo: null }),
    getJobMoney: () => good({ money }),
    ...routes,
  });
  const page = await open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));
  const tab = async (value: string) => {
    const [tabs] = page.parts("Segmented");
    if (!tabs) throw new Error("no tabs");
    (tabs.onValueChange as (tab: string) => void)(value);
    await settle();
  };
  const facts = () => page.parts("FactRow").map(({ label, value }) => [label, value]);
  const events = () => page.parts("HistoryEvent").map(({ title, value }) => [title, value]);
  return { api, page, tab, facts, events };
}

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  seen.businesses = { [A]: FIX };
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

// Spec: agent-os/specs/2027-01-01-2030-qa-new-look (B993)
describe("a canceled job", () => {
  const canceled = {
    status: "canceled",
    cancelReason: "The customer found a spare key",
    timeline: [...job.timeline.slice(0, 2), step("accepted", "canceled", "Sam Cole", "17:00")],
  };

  it("Given a canceled job, then it says who canceled it, when and why, and asks for no money", async () => {
    seen.businesses = { [A]: [...FIX, "job.close"] };
    // The API has no money for a canceled job.
    const { page, tab, facts, events } = await openClosed(canceled, {
      getJobMoney: () => bad("conflict", 409),
    });

    expect(page.words()).toContain("Canceled today, 11:00 AM, by Sam Cole");
    expect(facts()).toContainEqual(["Why", "The customer found a spare key"]);
    expect(page.canPress("Fix the amount")).toBe(false);
    expect(page.text()).not.toContain("Tell the owner");
    expect(page.has("InvoiceButton")).toBe(false);
    await tab("money");
    expect(facts()).toEqual([["Price told", "$150"]]);
    await tab("parts");
    expect(page.red()).toEqual([]);
    await tab("history");
    expect(events().length).toBeGreaterThan(0);
  });

  it("Given no reason, then there is no Why", async () => {
    const { facts } = await openClosed({ ...canceled, cancelReason: null });

    expect(facts().map(([label]) => label)).not.toContain("Why");
  });
});

// Spec: agent-os/specs/2026-12-29-1700-close-not-paid (B933)
describe("a job closed as not paid", () => {
  const OWNER = [...FIX, "job.close"];
  const owed = { amountCents: 20_000, taxBasisPoints: 825, taxCents: 1_650, totalCents: 21_650 };
  const none = { amountCents: null, taxBasisPoints: null, taxCents: null, totalCents: null };

  it("Given a price, then Money says what is owed, there is no amount to fix, and Mark paid pays it", async () => {
    seen.businesses = { [A]: OWNER };
    let notPaid: typeof owed | null = owed;
    const { api, page, tab, facts } = await openClosed(
      {},
      {
        getJobDetail: () => good({ job: { ...job, notPaid } }),
        getJobMoney: () => (notPaid ? bad("not_found", 404) : good({ money })),
        markJobPaid: () => {
          notPaid = null;
          return good({ close: { result: "done" } });
        },
      },
    );
    // What is owed is first, on every tab; when it closed stands with it.
    expect(page.words()).toEqual(
      expect.arrayContaining(["Maria owes you", "$216.50", expect.stringMatching(/^Closed /)]),
    );
    expect(page.parts("TabPage")[0]?.subtitle).not.toMatch(/Closed|Not paid/);
    expect(page.has("InvoiceButton")).toBe(true);
    await tab("money");
    expect(facts()).toEqual([
      ["Price", "$200.00"],
      ["Tax 8.25%", "$16.50"],
      ["The customer owes", "$216.50"],
    ]);
    expect(page.canPress("Fix the amount")).toBe(false);

    await page.press("Mark paid");
    expect(page.parts("BottomSheet")[0]).toMatchObject({
      title: "How did Maria pay $216.50?",
    });
    await page.press("Cash");
    // The tech may have the cash, so it asks.
    expect(api.asked("markJobPaid")).toHaveLength(0);
    await page.press("The business has it");

    expect(api.asked("markJobPaid")).toHaveLength(1);
    expect(api.asked("markJobPaid")[0]?.body).toMatchObject({
      amountCents: 20_000,
      paymentMethod: "cash",
      paidTo: "business",
    });
    expect(page.words()).toContain("The job is marked paid");
    expect(page.words()).not.toContain("Maria owes you");
    expect(page.canPress("Mark paid")).toBe(false);
    expect(facts()).toContainEqual(["Collected, cash", "$220.00"]);
  });

  it("Given no price, then it says so; without the right to close jobs there is no Mark paid", async () => {
    const { page, tab, facts } = await openClosed({ notPaid: none });
    await tab("money");
    expect(facts()).toEqual([["Price", "No price yet"]]);
    await tab("parts");
    expect(page.words()).toContain("The parts show here when the job is marked paid.");
    await tab("money");
    expect(page.canPress("Mark paid")).toBe(false);
  });
});

describe("a closed job", () => {
  it("Given a job closed today, then it says when and by whom, all four steps are passed, and thanks stand on the first tab", async () => {
    const { page, facts } = await openClosed();
    expect(page.parts("TabPage")).toEqual([
      expect.objectContaining({
        title: "Maria Lopez",
        subtitle: "Closed today, 12:50 PM, by Dani Reyes",
      }),
    ]);
    expect(page.parts("StepLine")).toEqual([expect.objectContaining({ passed: 4 })]);
    expect(page.has("ThanksCard")).toBe(true);
    expect(facts()).toEqual([
      ["Job", "Lock change #1042"],
      ["Tech", "Dani Reyes"],
      ["Came from", "Yelp"],
      ["Address", "412 Elm St"],
      ["Phone", expect.stringContaining("0308")],
    ]);
  });

  it("Given a job of last week, done a day before its plan, then its steps still show times, and the planned day is named", async () => {
    vi.setSystemTime(new Date("2026-12-30T20:10:00.000Z"));
    const { page, facts } = await openClosed({ scheduledAt: "2026-12-23T18:00:00.000Z" });
    expect(page.parts("TabPage")[0]?.subtitle).toBe("Closed Tue, Dec 22, 12:50 PM, by Dani Reyes");
    expect(page.parts("StepLine")[0]?.steps).toEqual([
      expect.objectContaining({ time: "8:05" }),
      expect.objectContaining({ time: "11:40" }),
      expect.objectContaining({ time: "12:00" }),
      expect.objectContaining({ time: "12:50" }),
    ]);
    expect(facts()).toContainEqual(["Planned for", "Dec 23"]);
  });

  it("Given Money, then the split is the API's, with the price told when it was another, and the invoice and receipt", async () => {
    const receipt = { to: "maria@example.com", invoiced: false, askedAt: null, sentAt: null };
    const { page, tab, facts } = await openClosed({ receipt });
    await tab("money");
    expect(facts()).toEqual([
      ["Collected, cash", "$220.00"],
      ["Parts, paid by Dani Reyes", "-$20.00"],
      ["Dani's share (35%)", "$50.00"],
      ["Your share (65%)", "$130.00"],
    ]);
    expect(page.words()).toContain("Told $150, closed at $220");
    expect(page.has("InvoiceCard")).toBe(true);
    expect(page.canPress("Send receipt")).toBe(true);
  });

  it("Given a person who may change the amount, then one button does it; another reads that a closed job can't be edited", async () => {
    const { page, tab } = await openClosed();
    // It stands with the money only (B1041).
    expect(page.canPress("Fix the amount")).toBe(false);
    await tab("money");
    await page.press("Fix the amount");
    expect(seen.router.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/past-job/fix/[jobId]" }),
    );
    await leave();
    seen.businesses = { [A]: ["job.view_all"] };
    const { page: other } = await openClosed();
    expect(other.canPress("Fix the amount")).toBe(false);
    expect(other.text()).toContain("Closed jobs can't be edited");
  });

  it("Given Photos is pressed, then the parts are there by who paid, and the photo opens full size", async () => {
    const photo = { url: "https://photos.test/1", takenAt: job.timeline[4]?.at, takenBy: "Dani" };
    const { page, facts } = await openClosed({}, { getJobClosePhoto: () => good({ photo }) });
    await page.press("Photos");
    expect(facts()).toEqual([["Parts, paid by Dani Reyes", "$20"]]);
    await page.press("Press to see it full size");
    expect(page.parts("PhotoFullScreen")).toEqual([expect.objectContaining({ zoom: 1 })]);
  });

  // Spec: agent-os/specs/2027-01-02-0230-service-fee-and-part-prices (B1010)
  it("Given a service fee and a part with a price, then Money says the customer's lines, then the cost and the shares", async () => {
    const lined = {
      ...money,
      customerLines: {
        jobCents: 9_600,
        serviceFeeCents: 4_900,
        parts: [{ name: "Deadbolt", quantity: 1, customerCents: 7_500 }],
      },
      parts: [
        {
          name: "Deadbolt",
          quantity: 1,
          costCents: 2_000,
          customerCents: 7_500,
          paidBy: "tech",
        },
      ],
      partsAboveCostCents: 5_500,
    };
    const { page, tab, facts } = await openClosed(
      {},
      { getJobMoney: () => good({ money: lined }) },
    );
    await tab("money");

    expect(facts().slice(0, 7)).toEqual([
      ["Lock change", "$96.00"],
      ["Service fee", "$49.00"],
      ["Deadbolt", "$75.00"],
      ["Maria paid, cash", "$220.00"],
      ["Deadbolt cost, back to Dani", "-$20.00"],
      ["Dani's share (35%)", "$50.00"],
      ["Your share (65%)", "$130.00"],
    ]);
    expect(page.words()).toEqual(
      expect.arrayContaining([
        "How it splits",
        "Deadbolt sold for $55 more than it cost. That is split too.",
      ]),
    );
  });

  it("Given no parts and no photo, then the tab says so for each", async () => {
    const none = { ...money, partsByTechCents: 0 };
    const { page, tab } = await openClosed({}, { getJobMoney: () => good({ money: none }) });
    await tab("parts");
    expect(page.words()).toEqual(
      expect.arrayContaining(["No parts on this job.", "No photo on this job."]),
    );
  });

  it("Given the money can't be read, then Money and Parts say so with Try again, and never that there were no parts", async () => {
    let isDown = true;
    const { page, tab, facts } = await openClosed(
      {},
      { getJobMoney: () => (isDown ? bad("internal", 500) : good({ money })) },
    );
    await tab("parts");
    expect(page.text()).toContain("Money didn't load");
    expect(page.text()).not.toContain("No parts");
    await tab("money");
    isDown = false;
    await page.press("Try again");
    expect(facts()).toHaveLength(4);
  });

  it("Given History, then the steps are newest first, and what happened to the receipt is over them", async () => {
    const sent = { ...money, receiptSentAt: "2026-12-22T18:51:00.000Z" };
    const { tab, events } = await openClosed(
      { receiptFailedAt: "2026-12-22T18:50:30.000Z" },
      { getJobMoney: () => good({ money: sent }) },
    );
    await tab("history");
    expect(events()).toEqual([
      ["Receipt sent", "12:51 PM"],
      ["Dani closed the job", "12:50 PM"],
      ["Dani arrived", "12:00 PM"],
      ["Dani is on the way", "11:40 AM"],
      ["Dani said yes", "8:05 AM"],
      ["Sam added the job", "8:00 AM"],
    ]);
  });

  it("Given the receipt email failed or waits, then History says that", async () => {
    const { tab, events } = await openClosed({ receiptFailedAt: "2026-12-22T18:52:00.000Z" });
    await tab("history");
    expect(events()[0]).toEqual(["The receipt email didn't go out.", "12:52 PM"]);
    await leave();
    const waits = await openClosed({ receiptWaitsUntil: "2026-12-23T06:00:00.000Z" });
    await waits.tab("history");
    expect(waits.events()[0]).toEqual(["The receipt email is waiting", ""]);
  });

  it("Given the tech left and the customer was erased, then the page still names the job", async () => {
    const timeline = job.timeline.map((entry) => ({ ...entry, byName: null }));
    const { page, facts } = await openClosed({ techName: null, customer: null, timeline });
    expect(page.parts("TabPage")[0]).toMatchObject({
      title: "Lock change #1042",
      subtitle: "Closed today, 12:50 PM",
    });
    expect(facts()).toContainEqual(["Tech", "Removed person"]);
    expect(page.canPress("Call")).toBe(false);
  });

  // Spec: agent-os/specs/2027-01-02-1030-source-after-close (B1050)
  const OWNER = [...FIX, "job.close"];

  it.each(["done", "canceled"])(
    "Given a %s job with no source, when the owner adds one, then it is saved and the row says it",
    async (status) => {
      seen.businesses = { [A]: OWNER };
      const { page, api, facts } = await openClosed(
        { status, leadSource: null },
        { setJobSource: () => good(undefined) },
      );
      expect(facts()).toContainEqual(["Came from", "Not filled in"]);
      await page.press("Add: Where did they find you?");
      await page.pick("Referral");

      expect(api.asked("setJobSource")).toEqual([
        expect.objectContaining({
          params: { jobId: JOB },
          body: { businessId: A, leadSource: "referral" },
        }),
      ]);
      expect(facts()).toContainEqual(["Came from", "Referral"]);
    },
  );

  it("Given a source, when the picked one is pressed again, then it is cleared; a failed save brings it back", async () => {
    seen.businesses = { [A]: OWNER };
    const { page, api, facts } = await openClosed(
      {},
      { setJobSource: () => bad("service_unavailable") },
    );
    await page.press("Edit: Where did they find you?");
    const [chips] = page.parts("ChoiceChips") as [{ onPick: (picked: null) => void }];
    chips.onPick(null);
    await settle();
    expect(api.asked("setJobSource")[0]?.body).toMatchObject({ leadSource: null });
    expect(facts()).toContainEqual(["Came from", "Yelp"]);
    expect(page.words()).toContain("Not saved. Try again.");
  });

  it("Given someone who can't close jobs, then the source has no button, and none is no row", async () => {
    const { page, facts } = await openClosed({ leadSource: null });
    expect(facts().map(([label]) => label)).not.toContain("Came from");
    expect(page.canPress("Add: Where did they find you?")).toBe(false);
  });
});
