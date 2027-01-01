// Spec: agent-os/specs/2026-12-26-1630-phone-owner-job-v4 (B643), "Owner job". The real page and its reads
// run on the stand-in screen over a fake API. More on when Tech share opens: owner-no-split.test.ts. Who sees Assign,
// Close job and Edit job, and a refused read: old-notice, close-screen, owner-job and refused-job.test.ts.
import { tokens } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { good, leave, open, seen, settle, start } from "../../../test/screen.fake";
import {
  A,
  DANI,
  inside,
  JOB,
  JOB_STATES,
  job,
  lookOf,
  NOW,
  ownerApi,
  partWith,
  preview,
  waiting,
} from "./fake-owner-job";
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
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../brand", () => ({ ThingCard: "ThingCard" }));
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));
vi.mock("../next-time-note", () => ({ NextTimeCard: "NextTimeCard" }));

const SHEET = "Tech share for this job";

async function openJob(...given: Parameters<typeof ownerApi>) {
  const api = ownerApi(...given);
  const page = await open(() => jsx(OwnerJobScreen, { businessId: A, jobId: JOB }));
  return { api, page };
}

beforeEach(() => start(NOW));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("Owner job", () => {
  it("Given an open job, then the page shows Jobs, the customer as its heading, the job type, number and time, who has it with the steps, the address, and the Price and Tech share rows, all from v4 parts", async () => {
    const { page } = await openJob();

    expect(page.parts("TabPage")).toEqual([
      expect.objectContaining({ title: "Maria Lopez", subtitle: "Lockout #1042, Today 2:10 PM" }),
    ]);
    expect(page.words()).toEqual(
      expect.arrayContaining(["Jobs", "Maria Lopez", "412 Elm St", "Dani has this job"]),
    );
    expect(page.rows().map(({ title }) => title)).toEqual([
      "Price told on the phone",
      "Tech share",
    ]);
    expect(page.parts("HeadCard")).toEqual([
      expect.objectContaining({
        title: "Dani has this job",
        steps: expect.objectContaining({ current: 1 }),
      }),
    ]);
    expect(page.row("Tech share")?.line).toBe("35%, default");
    // Each row is one stop for a screen reader.
    expect(page.parts("ListRow").map(({ accessible }) => accessible)).toEqual([true, true]);
    expect(page.oldKit()).toEqual([]);
  });

  // Spec: agent-os/specs/2026-12-27-1425-note-for-next-time (B866)
  it("Given a note from the last visit, then its card is on the page, on the business's days", async () => {
    const nextTimeNote = {
      id: "0193b6a0-7c00-7000-8000-0000000000d1",
      text: "Side gate sticks, lift it.",
      at: "2026-12-14T03:00:00.000Z",
      byName: "Mike",
      isMine: false,
    };
    const { page } = await openJob({ nextTimeNote });

    expect(page.parts("NextTimeCard")).toEqual([
      expect.objectContaining({
        businessId: A,
        note: nextTimeNote,
        timeZone: "America/Chicago",
      }),
    ]);
  });

  it("Given a price, then its row says it was told on the phone, with the money at the end; given a tax rate, then its row has the rate's words", async () => {
    const { page } = await openJob({ taxBasisPoints: 825 });

    expect(page.row("Price told on the phone")?.amount).toBe("$180.00");
    expect(page.row("Tax")?.line).toBe("8.25%, added on top of the price");
    expect([page.row("Price told on the phone")?.onPress, page.row("Tax")?.onPress]).toEqual([
      undefined,
      undefined,
    ]);
  });

  it.each([
    ["Dani", {}, "technician", true],
    ["no tech", waiting, "technician", true],
    ["the owner", {}, "owner", false],
  ])(
    "Given a tech or no tech holds the job, when the Tech share row is pressed, then the sheet opens; given the owner holds it, then the row can't be pressed (%s)",
    async (_holder, parts, roleKey, isOpened) => {
      const { page } = await openJob(parts, {
        // Only a 0% asks the team who holds the job.
        previewJobPercent: () => good({ preview: { ...preview, percent: isOpened ? 35 : 0 } }),
        listMembers: () => good({ members: [{ userId: DANI, roleKey }] }),
      });
      const before = page.text().includes(SHEET);
      const canPress = page.canPress("Tech share");

      if (canPress) await page.press("Tech share");

      expect(before).toBe(false);
      expect(canPress).toBe(isOpened);
      expect(page.text().includes(SHEET)).toBe(isOpened);
    },
  );

  it("Given a job that was given back, then a card says who, when and why, with the `undo` arrow in the warning color", async () => {
    const givenBack = {
      techName: "Dani",
      at: "2026-12-26T15:05:00.000Z",
      reason: "Van broke down",
    };

    const { page } = await openJob({ ...waiting, givenBack });

    const card = partWith(page, "Card", "Dani gave this job back");
    const icons = card ? inside(card).filter(({ type }) => type === "Icon") : [];
    expect(page.reads("Dani gave this job back", "9:05 AM, “Van broke down”")).toBe(true);
    expect(icons.map(({ props }) => [props.name, props.color])).toEqual([
      ["undo", tokens.color.semantic.status.warning],
    ]);
    expect(page.alerts()).toBe(0);
  });

  it.each([
    ["waits for a tech", waiting, { Assign: "primary", "Edit job": "secondary" }],
    ["is Accepted", {}, { "Close job": "secondary", "Edit job": "secondary" }],
    ["is Arrived", { status: "arrived" }, { "Close job": "primary", "Edit job": "secondary" }],
  ])(
    "Given a job that waits for a tech, then Assign is the main button; given one that is Arrived, then Close job is; before that Close job is not, and Edit job never is (it %s)",
    async (_what, parts, looks) => {
      const { page } = await openJob(parts);

      const shown = ["Assign", "Close job", "Edit job"].flatMap((label) => {
        const look = lookOf(page, label);
        return look ? [[label, look]] : [];
      });

      expect(Object.fromEntries(shown)).toEqual(looks);
    },
  );

  it.each([
    ["Assign", waiting, "/who-takes-it/[jobId]"],
    ["Close job", {}, "/owner-job/close/[jobId]"],
    ["Edit job", {}, "/owner-job/edit/[jobId]"],
  ])(
    "Given %s, when pressed, then it opens the same page as before",
    async (label, parts, path) => {
      const { page } = await openJob(parts);

      await page.press(label);

      expect(seen.router.push.mock.calls).toEqual([
        [{ pathname: path, params: { jobId: JOB, businessId: A } }],
      ]);
    },
  );

  it.each(JOB_STATES)(
    'Given the job is %s, then its words show, only "failed" in red, with the button for the last two, which asks again',
    async (_what, answer, words, button, isRed) => {
      const { page, api } = await openJob({}, { getJobDetail: answer });
      const shown = page.words();
      const isShownRed = page.red().length > 0;
      const kit = page.oldKit();
      const before = api.asked("getJobDetail").length;
      api.routes.getJobDetail = () => ({ ok: true, value: { job } });

      if (button) await page.press(button);

      expect(page.has("TabPage")).toBe(true);
      expect(shown).toEqual(expect.arrayContaining(["Jobs", ...words]));
      expect(shown.includes("Try again") || shown.includes("Check connection")).toBe(
        button !== null,
      );
      expect(isShownRed).toBe(isRed);
      expect(kit).toEqual([]);
      expect(api.asked("getJobDetail")).toHaveLength(before + (button ? 1 : 0));
      expect(page.words().includes("Maria Lopez")).toBe(button !== null);
    },
  );

  it("Given it was canceled before, then Past job opens in its place", async () => {
    const { page } = await openJob({ status: "canceled" });

    expect(page.redirect()).toMatchObject({ pathname: "/past-job/[jobId]" });
    expect(page.words()).toEqual([]);
    expect(page.parts("Button")).toEqual([]);
    expect(page.red()).toEqual([]);
    expect(page.oldKit()).toEqual([]);
  });

  // Holds before B643 too: a guard.
  it("Given Jobs, when pressed, then the page goes back once", async () => {
    const { page } = await openJob();

    await page.press("Jobs");

    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });

  // Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 13
  it.each([
    ["new", null, ["Edit job", "Cancel job"], ["Assign"]],
    ["accepted", DANI, ["Close job", "Edit job", "Cancel job"], []],
    ["arrived", DANI, ["Edit job", "Cancel job"], ["Close job"]],
  ])(
    "Given a job that is %s, then its main button is always in reach under the page, and Cancel job is the last on it, in red words",
    async (status, techId, labels, main) => {
      const { page } = await openJob({ status, techId } as never);

      const buttons = page.parts("Button").filter(({ size }) => size !== "sm");
      const footer = page
        .all()
        .filter(({ type }) => type === "PageFooter")
        .flatMap(inside);
      const isPrimary = ({ variant }: { variant?: unknown }) =>
        (variant ?? "primary") === "primary";

      expect(buttons.map(({ children }) => children)).toEqual([...main, ...labels]);
      expect(buttons.at(-1)?.variant).toBe("quietDestructive");
      expect(buttons.filter(isPrimary).map(({ children }) => children)).toEqual(main);
      expect(
        footer.filter(({ type }) => type === "Button").map(({ props }) => props.children),
      ).toEqual(main);
    },
  );

  it("Given Cancel job is pressed, then it asks why first, and the cancel goes to the API with the reason", async () => {
    const { api, page } = await openJob(
      {},
      { cancelJob: () => good({ job: {}, techNotified: true }) },
    );
    await page.press("Cancel job");
    const asked = page.words().includes("Why was the job canceled?");
    const before = api.asked("cancelJob").length;
    await page.press("Cancel this job");

    expect([asked, before]).toEqual([true, 0]);
    expect(api.asked("cancelJob").map(({ body }) => body)).toEqual([
      { businessId: A, reason: "Customer canceled" },
    ]);
  });

  it("Given the cancel went through, then the page says who was told, also when the job reads as canceled", async () => {
    const { api, page } = await openJob(
      {},
      { cancelJob: () => good({ job: {}, techNotified: true }) },
    );
    await page.press("Cancel job");
    api.routes.getJobDetail = () => good({ job: { ...job, status: "canceled" } });
    await page.press("Cancel this job");
    await settle();

    expect(page.text()).toContain("This job was canceled");
    expect(page.text()).toMatch(/Job canceled\. .*told/);
  });

  it("Given a person without `job.cancel`, then there is no Cancel job", async () => {
    ownerApi();
    const actions = seen.businesses[A] ?? [];
    seen.businesses = { [A]: actions.filter((action) => action !== "job.cancel") };
    const page = await open(() => jsx(OwnerJobScreen, { businessId: A, jobId: JOB }));

    expect(page.words()).not.toContain("Cancel job");
  });
});
