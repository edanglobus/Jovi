// Spec: agent-os/specs/2026-12-26-0012-customer-not-told (B686), "Phone: the tech's job page": the card that
// says the customer got no message, with Text and Call, and when the page reads the job again. The real page,
// its hook and its parts run on the stand-in screen over a fake API.
import type { JobWork } from "@jovi/shared";
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  backToFront,
  fakeRoutes,
  good,
  leave,
  open,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { A, savedMove, scheduled, TECH, workOf } from "../../../test/today.fake";
import type { SavedMove } from "./close-outbox";
import { JobScreen } from "./screens/JobScreen";

const outbox = vi.hoisted(() => ({ items: [] as unknown[] }));
const closes = vi.hoisted(() => ({ waits: false }));
const names = vi.hoisted(() => ({ business: "Lock Pros" as string | null }));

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
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("../estimates", () => ({ EstimateCard: "EstimateCard" }));
// The read goes to the fake API; the copy kept on the phone has its own tests.
vi.mock("../my-schedule", () => ({
  scheduleKey: ["mySchedule"],
  showMovedRow: async () => undefined,
  readSavedJobWork: async (_userId: string, businessId: string, jobId: string) => {
    const result = (await seen.api("getJobWork", { params: { jobId }, query: { businessId } })) as {
      value: unknown;
    };
    return { value: result.value, saved: false };
  },
}));
vi.mock("./hooks/phone-location", () => ({
  phoneLocation: { status: async () => "unavailable" },
}));
vi.mock("./hooks/use-business-name", () => ({ useBusinessName: () => names.business }));
vi.mock("./hooks/use-close-outbox", () => ({
  sendRound: () => undefined,
  useCloseOutbox: () => ({ items: outbox.items, outbox: {} }),
}));
vi.mock("./close-outbox", async (original) => ({
  ...(await original<object>()),
  jobCloseState: () => ({ hideClose: closes.waits, showSaved: closes.waits }),
  moveOrSave: async () => ({ kind: "moved" }),
}));
vi.mock("./hooks/use-canceled-job", () => ({ useCanceledJob: () => ({ isPending: true }) }));

const PHONE = "+15125550101";
const TITLE = "Tell Kevin you're on the way";
const LINE = "Kevin got no message from us.";
const GOT_NO_MESSAGE = /got no message/;
const row = scheduled("c1", "17:15", { status: "on_the_way" });

/** Kevin's job on the way, his message not sent. */
function untold(parts: Partial<JobWork> = {}, name: string | null = "Kevin Brooks"): JobWork {
  return { ...workOf(row, name, PHONE), customerNotTold: true, ...parts };
}
const inStatus = (work: JobWork, status: "accepted" | "arrived"): JobWork => ({
  ...work,
  job: { ...work.job, status },
});

/** The page over an API that answers `now.work`; a move changes that job's status. */
async function openJob(work: JobWork) {
  const now = { work };
  const api = fakeRoutes({
    getJobWork: () => good(now.work),
    moveJobStatus: ({ body }) => {
      const status = body?.status as JobWork["job"]["status"];
      now.work = { ...now.work, job: { ...now.work.job, status } };
      return good({ job: now.work.job });
    },
  });
  const page = await open(() => jsx(JobScreen, { businessId: A, jobId: work.job.id }));
  return { page, now, reads: () => api.asked("getJobWork").length };
}

beforeEach(async () => {
  await start("2026-12-22T15:41:00.000Z");
  seen.businesses = { [A]: TECH };
  outbox.items = [];
  closes.waits = false;
  names.business = "Lock Pros";
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

describe("the customer got no message (B686)", () => {
  it('Given `customerNotTold` and the job on the way, then a card says "Tell Kevin you\'re on the way" and "Kevin got no message from us." with Text and Call, under the head card', async () => {
    const { page } = await openJob(untold());

    const words = page.words();
    const places = ["Kevin Brooks", TITLE, LINE, "Text", "Call", "Contact details"].map((word) =>
      words.indexOf(word),
    );

    expect(words).toContain(TITLE);
    expect(words).toContain(LINE);
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect([page.canPress("Text"), page.canPress("Call")]).toEqual([true, true]);
  });

  it('Given a customer with no name, then it says "Tell the customer you\'re on the way" and "The customer got no message from us."', async () => {
    const { page } = await openJob(untold({}, null));

    const words = page.words();

    expect(words).toContain("Tell the customer you're on the way");
    expect(words).toContain("The customer got no message from us.");
  });

  it("Given Text is pressed, then `sms:` opens with the customer's number and \"Hi Kevin, this is Lock Pros. I'm on the way to you.\"; Call opens `tel:` with it", async () => {
    const { page } = await openJob(untold());

    await page.press("Text");
    await page.press("Call");

    const [text = "", call] = seen.openUrl.mock.calls.map(([url]) => url);
    const [to, body = ""] = text.split("?&body=");
    expect(to).toBe(`sms:${PHONE}`);
    expect(decodeURIComponent(body)).toBe("Hi Kevin, this is Lock Pros. I'm on the way to you.");
    expect(call).toBe(`tel:${PHONE}`);
  });

  it("Given Text is pressed on a job of the person's own business, whose name the page doesn't hold, then the text leaves it out", async () => {
    names.business = null;
    const { page } = await openJob(untold());

    await page.press("Text");

    const url = String(seen.openUrl.mock.calls[0]?.[0]);
    expect(decodeURIComponent(url)).toContain("Hi Kevin, I'm on the way to you.");
  });

  it("Given no app for the link, then the page says it couldn't open it", async () => {
    const { page } = await openJob(untold());
    seen.openUrl.mockRejectedValue(new Error("no app"));

    const before = page.text();
    await page.press("Text");

    expect(before).not.toContain("This phone has no app to open that.");
    expect(page.text()).toContain("This phone has no app to open that.");
  });

  it.each<[string, JobWork]>([
    ["false", untold({ customerNotTold: false })],
    ["missing", workOf(row, "Kevin Brooks")],
    ["true, accepted", inStatus(untold(), "accepted")],
    ["true, arrived", inStatus(untold(), "arrived")],
  ])(
    "Given `customerNotTold` false or missing, or the job accepted or arrived, then there is no card (%s)",
    async (_what, work) => {
      const { page } = await openJob(work);

      expect(page.text()).toContain("Kevin Brooks");
      expect(page.text()).not.toMatch(GOT_NO_MESSAGE);
      expect(page.canPress("Text")).toBe(false);
    },
  );

  it('Given a saved "I\'ve arrived" that waits for the network, then there is no card', async () => {
    const { page } = await openJob(untold());
    const before = page.text();

    outbox.items = [savedMove(row, "arrived") satisfies SavedMove];
    await settle();

    expect(before).toMatch(GOT_NO_MESSAGE);
    expect(page.text()).toContain("Kevin Brooks");
    expect(page.text()).not.toMatch(GOT_NO_MESSAGE);
  });

  it('Given a saved close or "Customer canceled" that waits for the network, then there is no card', async () => {
    const { page } = await openJob(untold());
    const before = page.text();

    closes.waits = true;
    await settle();

    expect(before).toMatch(GOT_NO_MESSAGE);
    expect(page.text()).toContain("Kevin Brooks");
    expect(page.text()).not.toMatch(GOT_NO_MESSAGE);
  });
});

describe("the page reads the job again (B686)", () => {
  it("Given On my way was sent from the page, then the job is read again at once and once more 15 seconds later while the page is open", async () => {
    const { page, now, reads } = await openJob(
      inStatus(untold({ customerNotTold: false }), "accepted"),
    );
    const opened = reads();

    await page.press("On my way");
    const atOnce = reads();
    // The listener runs now: the email was refused.
    now.work = untold();
    await settle(14_000);
    const at14 = { reads: reads(), hasCard: GOT_NO_MESSAGE.test(page.text()) };
    await settle(2_000);
    const at16 = { reads: reads(), hasCard: GOT_NO_MESSAGE.test(page.text()) };
    await settle(60_000);

    expect(atOnce).toBe(opened + 1);
    expect(at14).toEqual({ reads: atOnce, hasCard: false });
    expect(at16).toEqual({ reads: atOnce + 1, hasCard: true });
    expect(reads()).toBe(atOnce + 1);
  });

  it("Given On my way was sent and the page was closed before the 15 seconds, then nothing is read any more", async () => {
    const { page, reads } = await openJob(inStatus(untold(), "accepted"));
    await page.press("On my way");
    const atOnce = reads();

    await leave();
    await settle(60_000);

    expect(reads()).toBe(atOnce);
  });

  it("Given On my way was sent from the page, then the job is read again when the app comes back to the front", async () => {
    const { page, now, reads } = await openJob(
      inStatus(untold({ customerNotTold: false }), "accepted"),
    );
    await page.press("On my way");
    await settle(20_000);
    const before = reads();
    now.work = untold();

    await backToFront("app");

    expect(reads()).toBe(before + 1);
    expect(page.text()).toMatch(GOT_NO_MESSAGE);
  });
});
