// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B902), "The job page": the owner's open job in the new look. The real
// page, its reads and who can take it run on the stand-in screen over a fake API.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bad, good, held, leave, open, seen, settle, start } from "../../../test/screen.fake";
import { A, DANI, JOB, job, NOW, waiting as noTech, ownerApi, preview } from "./fake-owner-job";
import { OwnerJobScreen } from "./screens/OwnerJobScreen";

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
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", () => ({ useIsNewLook: () => true }));
vi.mock("../brand", () => ({ ThingCard: "ThingCard" }));
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));
vi.mock("../next-time-note", () => ({ NextTimeCard: "NextTimeCard" }));
// The door requires its part on first render, which node can't: the real part is given here.
vi.mock("../who-takes-it", async () => ({
  ...(await vi.importActual<object>("../who-takes-it/routes")),
  ...(await vi.importActual<object>("../who-takes-it/components/WhoCanTake")),
}));
vi.mock("../do-now", async () => ({
  ...(await vi.importActual<object>("../do-now/now-job")),
  ...(await vi.importActual<object>("../do-now/components/DoNow")),
}));

const MIKE = "0193b6a0-7c00-7000-8000-0000000000d2";
const waiting = { ...noTech, declinedTechIds: [] };
const PHONE = "+12025550308";
const tech = (id: string, name: string, parts: object = {}) => ({
  id,
  name,
  current: false,
  overlapMinutes: 0,
  freeFrom: null,
  freeUntil: null,
  jobsThatDay: 1,
  clashes: [],
  ...parts,
});
const busy = { overlapMinutes: 60, clashes: [{ jobId: JOB, start: job.scheduledAt, minutes: 60 }] };
const free = (...techs: object[]) => ({
  jobId: JOB,
  timeZone: "America/Chicago",
  start: job.scheduledAt,
  minutes: 60,
  techs,
  job: { number: 1042, customerName: "Maria Lopez", quotedPriceCents: null, offeredTo: 0 },
});

type Given = Parameters<typeof ownerApi>;
async function openJob(parts: object = {}, routes: Given[1] = {}) {
  const customer = { ...job.customer, phone: PHONE };
  const api = ownerApi({ customer, ...parts } as unknown as Given[0], {
    getFreeTechs: () => good(free(tech(DANI, "Dani Reyes"), tech(MIKE, "Mike Tan", busy))),
    listUnavailableTechs: () => good({ techIds: [] }),
    ...routes,
  });
  const page = await open(() => jsx(OwnerJobScreen, { businessId: A, jobId: JOB }));
  const tab = async (value: string) => {
    const [tabs] = page.parts("Segmented");
    if (!tabs) throw new Error("no tabs");
    (tabs.onValueChange as (tab: string) => void)(value);
    await settle();
  };
  const facts = () => page.parts("FactRow").map(({ label, value }) => [label, value]);
  return { api, page, tab, facts };
}

beforeEach(() => start(NOW));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the owner's open job", () => {
  it("Given a job a tech has, then it opens on Job with Money, Parts and photos, and History beside it, and the four big buttons", async () => {
    const { page, facts } = await openJob();

    expect(page.parts("TabPage")).toEqual([
      expect.objectContaining({
        title: "Maria Lopez",
        subtitle: "Lockout, 412 Elm St",
      }),
    ]);
    expect(page.parts("Segmented")).toEqual([
      expect.objectContaining({
        value: "job",
        options: ["Job", "Money", "Parts, photos", "History"].map((label) =>
          expect.objectContaining({ label }),
        ),
      }),
    ]);
    expect(page.parts("ActionTile").map(({ label }) => label)).toEqual([
      "Directions",
      "Call",
      "Message",
      "Photos",
    ]);
    expect(facts()).toEqual([
      ["Job", "Lockout #1042"],
      ["Time", "Today, 2:10 PM"],
      ["Tech", "Dani"],
      ["Price told", "$180"],
      ["Address", "412 Elm St"],
      ["Phone", expect.stringMatching(/202.*555.*0308/)],
    ]);
    expect(page.parts("StepLine")).toEqual([expect.objectContaining({ passed: 1 })]);
    expect(page.words()).toEqual(expect.arrayContaining(["Before you go in", "Gate code 4"]));
  });

  it("Given a job with no tech, then who can take it comes first, who can go first on top, and me after who is free as well", async () => {
    const me = seen.userId;
    const { page, api } = await openJob(waiting, {
      getFreeTechs: () =>
        good(free(tech(me, "Sam Cole"), tech(MIKE, "Mike Tan", busy), tech(DANI, "Dani Reyes"))),
      assignJob: () => good({}),
    });

    expect(page.parts("TabPage")[0]?.subtitle).toBe("Nobody has this job yet");
    expect(page.parts("StepLine")).toEqual([]);
    const words = page.words();
    expect(words.indexOf("Who can take it")).toBeLessThan(words.indexOf("Price told"));
    expect(page.rows().map(({ title, end }) => [title, end])).toEqual([
      ["Dani Reyes", "Give"],
      ["I'll take it", "Take"],
      ["Mike Tan", "Give"],
    ]);
    expect(page.row("Dani Reyes")).toMatchObject({
      line: "Free first, 1 job today",
      tone: "good",
    });

    await page.pressIn("Dani Reyes", "Give");
    expect(api.asked("assignJob")).toEqual([
      expect.objectContaining({ body: expect.objectContaining({ techId: DANI }) }),
    ]);
    // It is the page itself: nothing closes.
    expect(seen.router.back).not.toHaveBeenCalled();
  });

  it("Given a tech who is busy then, when the job is given, then the page asks first and gives it only after a yes", async () => {
    const { page, api } = await openJob(waiting, {
      assignJob: ({ body }) => (body?.allowOverlap ? good({}) : bad("tech_busy", 409)),
    });
    await page.pressIn("Mike Tan", "Give");
    expect(page.parts("Dialog").some(({ visible }) => visible)).toBe(true);
    await page.press("Send to Mike Tan anyway");
    expect(api.asked("assignJob").map(({ body }) => body?.allowOverlap)).toEqual([false, true]);
  });

  it("Given an offer was sent from the page, then the techs can be picked again", async () => {
    const { page, api } = await openJob(waiting, { sendOffers: () => good({ offers: [] }) });
    await page.press("Offer to Dani");
    expect(api.asked("sendOffers")).toHaveLength(1);
    expect(page.button("Offer to Dani")?.disabled).toBe(false);
  });

  it("Given someone else took the job a moment before, then the page says so and reads the job again", async () => {
    const { page, api } = await openJob(waiting, { assignJob: () => bad("job_not_open", 409) });
    const before = api.asked("getJobDetail").length;
    await page.pressIn("Dani Reyes", "Give");
    expect(page.words()).toContain("This job was already taken.");
    expect(page.rows().length).toBeGreaterThan(0);
    expect(api.asked("getJobDetail").length).toBeGreaterThan(before);
  });

  it("Given an answer that comes while Money is open, then it is there when Job opens again", async () => {
    const answer = held();
    const { page, tab } = await openJob(waiting, { assignJob: answer.route });
    await page.pressIn("Dani Reyes", "Give");
    await tab("money");
    answer.answer(bad("tech_busy", 409));
    await settle();
    await tab("job");
    expect(page.canPress("Send to Dani Reyes anyway")).toBe(true);
  });

  it("Given a person who may not give jobs, then nobody is on the page to give it to", async () => {
    ownerApi(waiting);
    // The share's read needs team.manage, or the page is not theirs at all.
    seen.businesses = { [A]: ["job.view_all", "team.manage"] };
    const page = await open(() => jsx(OwnerJobScreen, { businessId: A, jobId: JOB }));
    expect(page.words()).not.toContain("Who can take it");
  });

  it("Given the tech should be there by now, then one card says so with what to do about it, and the one button calls them", async () => {
    vi.setSystemTime(new Date("2026-12-26T20:35:00Z"));
    const { page } = await openJob({ lateSince: job.scheduledAt, techPhone: "+12025550144" });

    expect(page.parts("TabPage")[0]).toMatchObject({ subtitle: "Lockout, 412 Elm St" });
    expect(page.words()).toContain("Dani is 25 min late");
    expect(page.words().join(" ")).toMatch(
      /Due at \d+:\d\d [AP]M\. Dani (left at|hasn't left yet)/,
    );
    await page.press("Tell Maria");
    expect(decodeURIComponent(String(seen.openUrl.mock.calls[0]?.[0]))).toMatch(
      /^sms:.*Hi Maria, this is Key Pro\. Dani is running late.*Sorry for the wait\.$/,
    );
    await page.press("Call Dani");
    expect(seen.openUrl).toHaveBeenLastCalledWith("tel:+12025550144");
  });

  it("Given a late tech who can be changed, then Change stands once, in that card", async () => {
    vi.setSystemTime(new Date("2026-12-26T20:35:00Z"));
    const { page } = await openJob({ lateSince: job.scheduledAt });
    const changes = page.words().filter((word) => word === "Change the tech" || word === "Change");
    expect(changes).toEqual(["Change the tech"]);
  });

  it("Given the tech is there, then the one button closes the job, and calling them is at the end", async () => {
    const { page } = await openJob({ status: "arrived", techPhone: "+12025550144" });
    const footer = page.parts("TabPage")[0]?.footer;
    expect(footer).toBeTruthy();
    await page.press("Close the job");
    expect(seen.router.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/owner-job/close/[jobId]" }),
    );
    expect(page.canPress("Call Dani")).toBe(true);
  });

  it("Given a price, when Money opens, then the split is the API's, with Change on the tech's part", async () => {
    const { page, tab, facts } = await openJob();
    await tab("money");
    expect(facts()).toEqual([
      ["Price told", "$180.00"],
      ["Parts", "-$20.00"],
      ["Dani keeps 35%", "-$56.00"],
      ["Your share would be", "$104.00"],
    ]);
    expect(page.has("EstimateCard") && page.has("InvoiceCard")).toBe(true);
    await page.press("Change what the tech keeps");
    expect(page.has("BottomSheet")).toBe(true);
  });

  it("Given a tech who keeps nothing, then nothing goes off, with no minus", async () => {
    const split = { ...preview.split, techCutCents: 0 };
    const { tab, facts } = await openJob(
      {},
      { previewJobPercent: () => good({ preview: { ...preview, percent: 0, split } }) },
    );
    await tab("money");
    expect(facts()).toContainEqual(["Dani keeps 0%", "$0.00"]);
  });

  it("Given no price yet, then Money says so and shows no split", async () => {
    const none = { quotedPriceCents: null, split: null, partsCents: 0 };
    const { page, tab, facts } = await openJob(
      { quotedPriceCents: null },
      { previewJobPercent: () => good({ preview: { ...preview, ...none } }) },
    );
    await tab("money");
    expect(facts()).toEqual([
      ["Price told", "No price yet"],
      ["Dani keeps 35%", ""],
    ]);
    expect(page.words()).toContain("Your share shows here once the job has a price.");
  });

  it("Given the owner's own job, then Money shows no split", async () => {
    const { tab, facts } = await openJob(
      { techId: seen.userId, techName: "Sam Cole" },
      {
        previewJobPercent: () => good({ preview: { ...preview, percent: 0, followPercent: 0 } }),
        listMembers: () => good({ members: [{ userId: seen.userId, roleKey: "owner" }] }),
      },
    );
    expect(facts()).toContainEqual(["Who", "Owned by you"]);
    await tab("money");
    expect(facts()).toEqual([
      ["Price told", "$180.00"],
      ["Goes to the business", "$180.00"],
    ]);
  });

  it("Given Photos is pressed, then parts and photos open, which name no van and no stock", async () => {
    const { page } = await openJob();
    await page.press("Photos");
    expect(page.parts("Segmented")[0]?.value).toBe("parts");
    expect(page.words()).toEqual(
      expect.arrayContaining(["No parts yet. The tech adds them when closing the job."]),
    );
    expect(page.text()).not.toMatch(/\bvan\b|stock/i);
  });

  it("Given History, then each step has who and when, the newest first", async () => {
    const at = "2026-12-26T14:00:00.000Z";
    const { page, tab } = await openJob({
      timeline: [
        { fromStatus: null, toStatus: "new", byName: "Sam Cole", at },
        { fromStatus: "new", toStatus: "accepted", byName: "Dani", at: "2026-12-26T14:05:00.000Z" },
      ],
    });
    await tab("history");
    expect(page.parts("HistoryEvent").map(({ title, value }) => [title, value])).toEqual([
      ["Dani said yes", "8:05 AM"],
      ["Sam added the job", "8:00 AM"],
    ]);
  });

  it("Given a job planned for later, then Do it now asks first; one whose time came has no such button", async () => {
    const { page } = await openJob();
    await page.press("Do it now: Maria Lopez");
    expect(page.has("Dialog")).toBe(true);
    await leave();
    vi.setSystemTime(new Date("2026-12-26T20:35:00Z"));
    const { page: later } = await openJob();
    expect(later.canPress("Do it now: Maria Lopez")).toBe(false);
  });

  it("Given no customer to see, then the job type is the title, with no address, phone or note", async () => {
    const { page, facts } = await openJob({ customer: null });
    expect(page.parts("TabPage")[0]?.title).toBe("Lockout");
    expect(facts().map(([label]) => label)).toEqual(["Job", "Time", "Tech", "Price told"]);
    expect(page.words()).not.toContain("Before you go in");
  });

  it("Given the three dots, then Change tech opens the list of techs, and Cancel job, last and in red, asks why only once the menu has gone", async () => {
    const { page } = await openJob();
    expect(page.canPress("Cancel job")).toBe(false);
    /** An iPhone says so once a sheet has gone. */
    const pickInMenu = async (label: string) => {
      await page.press("More");
      const [menu] = page.parts("BottomSheet");
      await page.press(label);
      expect(page.has("BottomSheet")).toBe(false);
      return async () => {
        (menu as unknown as { onDismiss: () => void }).onDismiss();
        await settle();
      };
    };
    await page.press("More");
    const words = page.parts("Button").map(({ children, variant }) => [children, variant]);
    const at = words.findIndex(([word]) => word === "Change tech");
    expect(words.slice(at, at + 2)).toEqual([
      ["Change tech", "secondary"],
      ["Cancel job", "quietDestructive"],
    ]);

    await (await pickInMenu("Change tech"))();
    expect(seen.router.push).toHaveBeenCalledTimes(1);

    await (await pickInMenu("Cancel job"))();
    expect(page.parts("BottomSheet")).toEqual([
      expect.objectContaining({ title: "Why was the job canceled?" }),
    ]);
  });

  it("Given a job with no tech, then the menu has only Cancel job; given someone who may neither cancel nor change, then there are no dots", async () => {
    const { page } = await openJob(waiting);
    await page.press("More");
    expect([page.canPress("Change tech"), page.canPress("Cancel job")]).toEqual([false, true]);

    await leave();
    ownerApi(job);
    seen.businesses = { [A]: ["job.view_all", "team.manage"] };
    const viewer = await open(() => jsx(OwnerJobScreen, { businessId: A, jobId: JOB }));
    expect(viewer.canPress("More")).toBe(false);
  });

  it("Given no note, then Before you go in leads to adding one", async () => {
    const customer = { ...job.customer, notes: null };
    const { page } = await openJob({ customer });
    await page.press("Add");
    expect(seen.router.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/owner-job/edit/[jobId]" }),
    );
  });
});
