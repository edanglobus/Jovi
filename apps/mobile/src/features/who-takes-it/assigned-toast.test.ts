// Spec: agent-os/specs/2026-12-27-0140-eighteen-design-changes, 7: the message after Assign. The real sheet and
// message run on the stand-in screen over a fake API.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import { AssignedToast } from "./components/AssignedToast";
import { BUSINESS, carlos, freeTechs, JOB, jobDetail, ME, mike, tech } from "./fake-who";
import { WhoTakesItScreen } from "./screens/WhoTakesItScreen";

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
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());

const CUSTOMER = { name: "Lucy Hart", phone: "+15125550101", email: null };
const SENT = "Lucy Hart sent to Carlos Mendez";
let job: ReturnType<typeof jobDetail>;
let toast: Page;

/** The sheet over the tabs, where the message stands. */
async function openSheet(isChange = false) {
  fakeRoutes({
    getFreeTechs: () => good(freeTechs([carlos, mike, tech(ME, "Olive")])),
    getJobDetail: () => good({ job }),
    listUnavailableTechs: () => good({ techIds: [] }),
    assignJob: () => good({ job: {} }),
    takeBackJob: () => good({ job: {} }),
    sendOffers: () => good({ offers: [] }),
  });
  toast = await open(() => jsx(AssignedToast, {}));
  return open(() => jsx(WhoTakesItScreen, { businessId: BUSINESS, jobId: JOB, isChange }));
}

beforeEach(async () => {
  await start("2026-12-22T20:10:00.000Z");
  signInAs(ME);
  seen.businesses = { [BUSINESS]: ["job.assign", "job.view_all"] };
  job = jobDetail({ customer: CUSTOMER as never });
});
afterEach(async () => {
  await settle(10_000);
  await leave();
  vi.useRealTimers();
});

describe("the message after Assign", () => {
  it('Given a job is assigned, then "Lucy Hart sent to Chris" shows over the tab bar with Change', async () => {
    const sheet = await openSheet();
    const before = toast.words();
    await sheet.pressIn("Carlos Mendez", "Assign");

    expect(before).toEqual([]);
    expect(toast.words()).toEqual([SENT, "Change"]);
  });

  it("Given a job is moved to another tech, then the same message names the new tech", async () => {
    job = jobDetail({ customer: CUSTOMER as never, status: "accepted", techId: mike.id });
    const sheet = await openSheet(true);
    await sheet.pressIn("Carlos Mendez", "Move");

    expect(toast.words()[0]).toBe(SENT);
  });

  it('Given Change is pressed, then "Change the tech" opens for that job and the message goes', async () => {
    const sheet = await openSheet();
    await sheet.pressIn("Carlos Mendez", "Assign");
    await toast.press("Change");

    expect(seen.router.push.mock.calls).toEqual([
      [
        {
          pathname: "/who-takes-it/[jobId]",
          params: { jobId: JOB, businessId: BUSINESS, change: "yes" },
        },
      ],
    ]);
    expect(toast.words()).toEqual([]);
  });

  it("Given the owner takes it themselves, then it says it is their job now", async () => {
    const sheet = await openSheet();
    await sheet.pressIn("I'll take it", "Assign");

    expect(toast.words()[0]).toBe("Lucy Hart is your job now");
  });

  it("Given a job whose customer has no name, then the message names the job", async () => {
    job = jobDetail({ customer: null });
    const sheet = await openSheet();
    await sheet.pressIn("Carlos Mendez", "Assign");

    expect(toast.words()[0]).toBe("#1042 Car key sent to Carlos Mendez");
  });

  it("Given 6 seconds, then the message goes; given a new one, then it starts again", async () => {
    const sheet = await openSheet();
    await sheet.pressIn("Carlos Mendez", "Assign");
    await settle(4_000);
    const again = await openSheet();
    await again.pressIn("Mike Tan", "Assign");
    await settle(4_000);
    const second = toast.words()[0];
    await settle(2_100);

    expect(second).toBe("Lucy Hart sent to Mike Tan");
    expect(toast.words()).toEqual([]);
  });

  it("Given the person logs out, then the message goes", async () => {
    const sheet = await openSheet();
    await sheet.pressIn("Carlos Mendez", "Assign");
    signInAs(null);
    await settle();

    expect(toast.words()).toEqual([]);
  });

  it("Given a job just sent is taken back, then the message goes at once", async () => {
    const sheet = await openSheet();
    await sheet.pressIn("Carlos Mendez", "Assign");
    const sent = toast.words()[0];
    job = jobDetail({ customer: CUSTOMER as never, status: "accepted", techId: carlos.id });
    const change = await openSheet(true);
    await change.press("Take back, no tech yet");
    await change.press("Take back");

    expect([sent, toast.words()]).toEqual([SENT, []]);
  });

  it("Given an offer or a job taken back, then there is no message with Change", async () => {
    const offer = await openSheet();
    await offer.press("Offer to Carlos and Mike");
    const afterOffer = toast.words();
    job = jobDetail({ customer: CUSTOMER as never, status: "accepted", techId: mike.id });
    const sheet = await openSheet(true);
    await sheet.press("Take back, no tech yet");
    await sheet.press("Take back");

    expect([afterOffer, toast.words()]).toEqual([[], []]);
  });
});
