// Spec: agent-os/specs/2026-12-26-1900-phone-setup-first-steps (B473): the real routes, run on the stand-in.
import { createBusiness, tradePacks, updateBusinessDetails } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  open,
  phoneIn,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import SetUpRoute from "../../app/set-up";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());

const CREATE = "Create my business";
const OWNER = { role: "owner", permissions: ["business.manage"] };

type Body = { id: string; name: string; tradePack: string };
/** The server: it keeps the first answer of an id, as the real one. */
let saved: Body | undefined;
let api: ReturnType<typeof fakeRoutes>;
const made = () => api.asked("createBusiness").map(({ body }) => body as Body);
const phones = () => api.asked("updateBusinessDetails").map(({ body }) => body);
const isHome = () => seen.router.back.mock.calls.length > 0;

const openBusiness = async () => {
  const page = await open(SetUpRoute);
  await page.press("Plumbing");
  await page.press("Continue");
  return page;
};
const fill = async (page: Awaited<ReturnType<typeof openBusiness>>) => {
  await page.type("Business name", "Key Pro");
  await page.type("Business phone", "512-555-0163");
};
/** Android's back or the iPhone's swipe: the page is asked when it holds them up. */
const swipeBack = async () => {
  if (!seen.guard.on) return "leaves";
  seen.guard.ask({ data: { action: {} } });
  await settle();
  return "stays";
};

beforeEach(async () => {
  await start("2026-12-22T15:00:00.000Z");
  phoneIn("America/Chicago");
  saved = undefined;
  seen.businesses = {};
  seen.refresh.mockImplementation(() => {
    if (saved) seen.businesses = { [saved.id]: OWNER } as never;
  });
  api = fakeRoutes({
    createBusiness: ({ body }) => {
      saved ??= body as Body;
      const pack = tradePacks[saved.tradePack as keyof typeof tradePacks];
      return good({ business: { ...saved }, jobTypes: pack.jobTypes });
    },
    updateBusinessDetails: () => good({}),
  });
});
afterEach(async () => {
  await leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the page", () => {
  it("Given a person who has a business, when a link opens setup, then Today opens", async () => {
    seen.businesses = { "0193b6a0-7c00-7000-8000-00000000000a": OWNER } as never;

    const page = await open(SetUpRoute);

    expect(page.redirect()).toBe("/");
  });
});

describe("step 1, the trade", () => {
  it("Given step 1, then every trade shows with its icon and none is picked; Continue with none says so", async () => {
    const page = await open(SetUpRoute);
    const rows = page.parts("ListRow");

    await page.press("Continue");

    expect(rows.map(({ title }) => title)).toEqual([
      "Locksmith",
      "Plumbing",
      "Electrical",
      "Heating and air",
      "Garage doors",
      "Appliance repair",
      "Something else",
    ]);
    expect(rows.every(({ icon, picked }) => icon && picked === false)).toBe(true);
    expect(page.text()).toContain("Pick the work you do most.");
    expect(page.field("Business name")).toBeUndefined();
  });

  it("Given step 2 with a typed name, when the person goes back to the trade and on again, then the trade and the name are still there", async () => {
    const page = await openBusiness();
    await page.type("Business name", "Key Pro");

    const back = await swipeBack();
    const trade = page.row("Plumbing")?.picked;
    await page.press("Continue");

    expect(back).toBe("stays");
    expect(trade).toBe(true);
    expect(page.field("Business name")?.value).toBe("Key Pro");
  });
});

describe("step 2, the business", () => {
  it("Given a blank name and a phone that is not a US one, then both fields say so and nothing is sent; typing takes the line away", async () => {
    const page = await openBusiness();
    await page.type("Business phone", "123");
    await page.press(CREATE);
    const errors = [page.field("Business name")?.error, page.field("Business phone")?.error];

    await page.type("Business name", "K");

    expect(errors).toEqual(["Enter the business name.", "Enter the business's 10-digit US phone."]);
    expect(page.field("Business name")?.error).toBeUndefined();
    expect(made()).toEqual([]);
  });

  it("Given what is typed, then the receipt shows it, with a job of the trade", async () => {
    const page = await openBusiness();
    const before = page.rows();

    await fill(page);

    expect(before[0]?.title).toBe("Your business");
    expect(page.rows()).toEqual([
      { title: "Key Pro", line: "512-555-0163", end: undefined },
      { title: "Job", line: undefined, end: undefined },
    ]);
    expect(page.row("Job")?.value).toBe(tradePacks.plumbing.jobTypes[0]?.name);
  });

  it("Given a right form, then one business is made in the phone's time zone, its phone is saved, and Today opens", async () => {
    const page = await openBusiness();
    await fill(page);

    await page.press(CREATE);

    expect(made()).toEqual([
      expect.objectContaining({
        name: "Key Pro",
        tradePack: "plumbing",
        timeZone: "America/Chicago",
        defaultTechPercent: 35,
      }),
    ]);
    expect(createBusiness.body.safeParse(made()[0]).success).toBe(true);
    expect(phones()).toEqual([{ phone: "+15125550163" }]);
    expect(updateBusinessDetails.body.safeParse(phones()[0]).success).toBe(true);
    expect(isHome()).toBe(true);
    expect(seen.guard.on).toBe(false);
  });

  it("Given it is being made, then a second press sends nothing and Back does not leave", async () => {
    const wait = held();
    api.routes.createBusiness = wait.route;
    const page = await openBusiness();
    await fill(page);
    await page.press(CREATE);

    const back = await swipeBack();
    (page.button(CREATE)?.onPress as (() => void) | undefined)?.();
    await settle();

    expect(back).toBe("stays");
    expect(page.field("Business name")?.disabled).toBe(true);
    expect(made()).toHaveLength(1);
  });

  it("Given no connection, then it says so and keeps what was typed; the next try sends the same id", async () => {
    const answers = api.routes.createBusiness;
    api.routes.createBusiness = () => bad("service_unavailable");
    const page = await openBusiness();
    await fill(page);
    await page.press(CREATE);
    const text = page.text();
    const typed = [page.field("Business name")?.value, page.field("Business phone")?.value];

    api.routes.createBusiness = answers as never;
    await page.press(CREATE);

    expect(text).toContain("No connection. What you typed is still here.");
    expect(typed).toEqual(["Key Pro", "512-555-0163"]);
    expect(made()[1]?.id).toBe(made()[0]?.id);
    expect(isHome()).toBe(true);
  });

  it("Given the answer was lost and the app started again, then the same id goes, so there is never a second business", async () => {
    const answers = api.routes.createBusiness;
    api.routes.createBusiness = (input) => {
      answers?.(input);
      return bad("service_unavailable");
    };
    const first = await openBusiness();
    await fill(first);
    await first.press(CREATE);
    await leave();

    api.routes.createBusiness = answers as never;
    const second = await openBusiness();
    await fill(second);
    await second.press(CREATE);

    expect(made()[1]?.id).toBe(made()[0]?.id);
    expect([...seen.kept.keys()]).toEqual([`jovi.setUp.businessId.${seen.userId}`]);
  });

  it("Given the phone's storage can't be read, then nothing is sent and it says to try again", async () => {
    const page = await openBusiness();
    await fill(page);
    const read = vi.spyOn(seen.kept, "get").mockImplementation(() => {
      throw new Error("locked");
    });

    await page.press(CREATE);
    read.mockRestore();

    expect(made()).toEqual([]);
    expect(page.text()).toContain("We couldn't save your business. Try again.");
  });

  it("Given the business is made but its phone isn't saved, then it says so, Back goes to Today, and the next try makes no other", async () => {
    api.routes.updateBusinessDetails = () => bad("internal_error", 500);
    const page = await openBusiness();
    await fill(page);
    await page.press(CREATE);
    const text = page.text();
    const back = await swipeBack();

    api.routes.updateBusinessDetails = () => good({});
    await page.press(CREATE);

    expect(text).toContain("We couldn't save your business. Try again.");
    expect(back).toBe("leaves");
    expect(new Set(made().map(({ id }) => id)).size).toBe(1);
    expect(isHome()).toBe(true);
  });

  it("Given the id is someone else's, then the next try has a new one", async () => {
    const answers = api.routes.createBusiness;
    api.routes.createBusiness = () => bad("business_id_taken", 409);
    const page = await openBusiness();
    await fill(page);
    await page.press(CREATE);

    api.routes.createBusiness = answers as never;
    await page.press(CREATE);

    expect(made()[1]?.id).not.toBe(made()[0]?.id);
    expect(isHome()).toBe(true);
  });

  it("Given an account with the most businesses it can have, then it says so", async () => {
    api.routes.createBusiness = () => bad("business_limit_reached", 409);
    const page = await openBusiness();
    await fill(page);

    await page.press(CREATE);

    expect(page.text()).toContain("This account already owns the most businesses it can have.");
  });
});
