// Spec: agent-os/specs/2026-12-26-1930-job-page-actions, "Change the tech, phone" (B786), "Copy, phone" (B788) and "Permissions": what
// Owner job offers for the customer and the tech.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leave, open, type Page, seen, settle, start } from "../../../test/screen.fake";
import { A, JOB, job, lookOf, NOW, OWNER, ownerApi, waiting } from "./fake-owner-job";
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
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../brand", () => ({ ThingCard: "ThingCard" }));
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));

const PHONE = "+15551234567";
const openPage = () => open(() => jsx(OwnerJobScreen, { businessId: A, jobId: JOB }));
const customer = (parts: {
  name?: string | null;
  phone?: string | null;
  address?: string | null;
}) => ({ customer: { ...job.customer, ...parts } }) as unknown as Partial<typeof job>;

/** The links under the address and the phone, by their words. */
const links = (page: Page) =>
  page
    .parts("QuickActions")
    .flatMap(({ actions }) => actions as { label: string; onPress(): void }[]);
const pressLink = async (page: Page, label: string) => {
  links(page)
    .find((link) => link.label === label)
    ?.onPress();
  await settle();
};

beforeEach(() => start(NOW));
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the tech", () => {
  it.each([
    ["accepted", "Dani has this job"],
    ["on_the_way", "Dani is on the way"],
    ["arrived", "Dani is there"],
  ])(
    "Given a job a tech holds (%s, '%s'), then Owner job says the tech has it, with Change, which opens the sheet to change it",
    async (status, words) => {
      ownerApi({ status });
      const page = await openPage();

      await page.press("Change");

      expect(page.parts("HeadCard")[0]?.title).toBe(words);
      expect(seen.router.push.mock.calls).toEqual([
        [
          {
            pathname: "/who-takes-it/[jobId]",
            params: { jobId: JOB, businessId: A, change: "yes" },
          },
        ],
      ]);
    },
  );

  it('Given a job with no tech, then it says "Needs a tech" and has no Change; Assign stays the main button', async () => {
    ownerApi(waiting);
    const page = await openPage();

    expect(page.parts("HeadCard")[0]).toMatchObject({
      title: "Needs a tech",
      line: "Not sent to anyone yet",
    });
    expect(page.canPress("Change")).toBe(false);
    expect(lookOf(page, "Assign")).toBe("primary");
  });

  it("Given someone without `job.assign`, then there is no Change", async () => {
    ownerApi();
    seen.businesses = { [A]: OWNER.filter((action) => action !== "job.assign") };
    const page = await openPage();

    expect(page.parts("HeadCard")[0]?.title).toBe("Dani has this job");
    expect(page.canPress("Change")).toBe(false);
  });
});

describe("the customer", () => {
  it("Given Owner job, then the customer shows with Directions, Call and Text, and each opens", async () => {
    ownerApi(customer({ phone: PHONE }));
    const page = await openPage();

    await pressLink(page, "Directions");
    await pressLink(page, "Call");
    await pressLink(page, "Text");

    expect(page.words()).toContain("Maria Lopez");
    expect(seen.actionSheet).toHaveBeenCalledWith(
      expect.objectContaining({ title: "412 Elm St" }),
      expect.anything(),
    );
    expect(seen.openUrl.mock.calls).toEqual([
      [`tel:${PHONE}`],
      [expect.stringMatching(/^sms:\+15551234567/)],
    ]);
  });

  it("Given no phone, then only Directions; given no address, then only Call and Text", async () => {
    ownerApi(customer({ phone: null }));
    const noPhone = await openPage();
    const first = links(noPhone).map(({ label }) => label);
    await leave();
    await start(NOW);
    ownerApi(customer({ phone: PHONE, address: null }));
    const noAddress = await openPage();

    expect(first).toEqual(["Directions"]);
    expect(links(noAddress).map(({ label }) => label)).toEqual(["Call", "Text"]);
  });

  it("Given the phone can't open it, then a line says so", async () => {
    ownerApi(customer({ phone: PHONE }));
    seen.openUrl.mockImplementation(async () => Promise.reject(new Error("no app")));
    const page = await openPage();

    await pressLink(page, "Call");

    expect(page.red()).toHaveLength(1);
  });

  it("Given someone without `customer.view`, then no contact shows and nothing of it can be copied", async () => {
    // The API leaves the customer out.
    ownerApi({ customer: null } as unknown as Partial<typeof job>);
    const page = await openPage();

    expect(page.has("QuickActions")).toBe(false);
    expect(page.parts("TabPage")[0]?.title).toBe("Lockout");
    expect(page.words()).not.toContain("Contact details");
    expect(page.words()).not.toContain("Copy all");
  });
});
