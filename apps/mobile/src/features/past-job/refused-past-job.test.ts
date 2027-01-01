// Spec: agent-os/specs/2026-12-26-1505-owner-no-split-rest (B713), "Phone: a refused job": Past job. "Refused"
// is a 403 or a 404. TanStack Query keeps the last answer under an error, so what was refused must leave
// the screen by itself and must not come back with the next error.
import { jsx } from "react/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  leave,
  open,
  type Page,
  seen,
  settle,
  start,
} from "../../../test/screen.fake";
import { PastJobScreen } from "./screens/PastJobScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => ({
  ...(await import("../../../test/screen.fake")).reactNative(),
  // The full size photo reads a pinch.
  PanResponder: { create: () => ({ panHandlers: {} }) },
}));
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("../appearance", () => ({ useIsNewLook: () => false }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../shell", async () => (await import("../../../test/screen.fake")).shell());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("../invoices", () => ({ InvoiceCard: "InvoiceCard" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const CLOSED_AT = "2026-12-22T20:10:00.000Z";
const REFUSED = "This job couldn't load";
const NO_MONEY = "Money didn't load";
const PHOTO = "Press to see it full size";
const FULL_SIZE = "Pinch to zoom";

const job = {
  id: JOB,
  number: 1042,
  businessId: A,
  status: "done",
  jobType: { name: "Lock change" },
  scheduledAt: null,
  leadSource: null,
  customer: null,
  timeline: [{ fromStatus: "arrived", toStatus: "done", at: CLOSED_AT, byName: "Dani" }],
  receipt: { to: "maria@example.com", invoiced: false, askedAt: null, sentAt: null },
};
const money = {
  amountCents: 15_000,
  paymentMethod: "cash",
  paidTo: "tech",
  techPercent: 35,
  businessPercent: 65,
  techName: "Dani",
  businessName: "Bright Home",
  partsByTechCents: 0,
  partsByBusinessCents: 0,
  techCutCents: 5_250,
  businessCutCents: 9_750,
  receiptSentAt: null,
};
const answers = {
  getJobDetail: () => good({ job }),
  getJobMoney: () => good({ money }),
};
type Read = keyof typeof answers;

let api: ReturnType<typeof fakeRoutes>;
/** That read answers this from now on, and everything is read again. */
const nowAnswers = async (read: Read, answer: () => unknown) => {
  api.routes[read] = answer;
  await (seen.client as { invalidateQueries(): Promise<void> }).invalidateQueries();
  await settle();
};
const openPage = () => open(() => jsx(PastJobScreen, { businessId: A, jobId: JOB }));

const AMOUNTS = ["$150.00", "$52.50", "$97.50"];
/** What of the money is on the screen. */
const amounts = (page: Page) => AMOUNTS.filter((one) => page.text().includes(one));
/** The job, its photo, its invoice and its receipt. */
const rest = (page: Page) => [
  ...["Lock change", "1042", "Dani", PHOTO, "maria@example.com"].filter((one) =>
    page.text().includes(one),
  ),
  ...["InvoiceCard"].filter((one) => page.has(one)),
  ...["Send receipt"].filter((one) => page.canPress(one)),
];
const WHOLE_REST = [
  "Lock change",
  "1042",
  "Dani",
  PHOTO,
  "maria@example.com",
  "InvoiceCard",
  "Send receipt",
];

beforeEach(async () => {
  await start("2026-12-26T16:00:00.000Z");
  seen.businesses = { [A]: ["job.change_amount_after_close"] };
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobClosePhoto: () =>
      good({ photo: { url: "https://photos.test/close", takenAt: CLOSED_AT, takenBy: "Dani" } }),
    ...answers,
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

const refusals = [
  ["403", () => bad("permission_denied", 403)],
  ["404", () => bad("not_found", 404)],
] as const;
const noAnswers = [
  ["a 500", () => bad("internal_error", 500)],
  ["offline", () => bad("service_unavailable")],
] as const;

describe("the job is refused", () => {
  it.each(refusals)(
    "Given Past job shows, when its job is read again and refused (%s), then the customer's job, money, photo, invoice and receipt are gone and its \"couldn't load\" card shows with Try again",
    async (_status, refusal) => {
      const page = await openPage();
      const before = [rest(page), amounts(page)];

      await nowAnswers("getJobDetail", refusal);

      expect(before).toEqual([WHOLE_REST, AMOUNTS]);
      expect([rest(page), amounts(page)]).toEqual([[], []]);
      expect(page.text()).toContain(REFUSED);
      expect(page.canPress("Try again")).toBe(true);
    },
  );

  it.each(noAnswers)(
    "Given a refusal, when the next read fails with %s, then nothing comes back",
    async (_how, noAnswer) => {
      const page = await openPage();
      await nowAnswers("getJobDetail", refusals[0][1]);

      await nowAnswers("getJobDetail", noAnswer);

      expect([rest(page), amounts(page)]).toEqual([[], []]);
    },
  );

  it("Given a refusal with the photo open, when Try again works, then the job shows again and the open photo doesn't", async () => {
    const page = await openPage();
    await page.press(PHOTO);
    const opened = page.text().includes(FULL_SIZE);
    await nowAnswers("getJobDetail", refusals[1][1]);
    const refused = [page.text().includes(FULL_SIZE), page.canPress("Try again")];
    api.routes.getJobDetail = answers.getJobDetail;

    if (refused[1]) await page.press("Try again");

    expect(opened).toBe(true);
    expect(refused).toEqual([false, true]);
    expect(rest(page)).toEqual(WHOLE_REST);
    expect(page.text()).not.toContain(FULL_SIZE);
  });
});

describe("only the money is refused", () => {
  it.each(refusals)(
    "Given Past job shows, when only its money is refused (%s), then the amounts are gone and the Money card says it didn't load; the rest stays",
    async (_status, refusal) => {
      const page = await openPage();
      const before = amounts(page);

      await nowAnswers("getJobMoney", refusal);

      expect(before).toEqual(AMOUNTS);
      expect(amounts(page)).toEqual([]);
      expect(page.text()).toContain(NO_MONEY);
      expect(rest(page)).toEqual(WHOLE_REST);
    },
  );

  it.each(noAnswers)(
    "Given a refusal of the money, when the next read fails with %s, then no amount comes back; when Try again works, then they do",
    async (_how, noAnswer) => {
      const page = await openPage();
      await nowAnswers("getJobMoney", refusals[0][1]);
      await nowAnswers("getJobMoney", noAnswer);
      const failed = [amounts(page), page.canPress("Try again")];
      api.routes.getJobMoney = answers.getJobMoney;

      if (failed[1]) await page.press("Try again");

      expect(failed).toEqual([[], true]);
      expect(amounts(page)).toEqual(AMOUNTS);
    },
  );
});

describe("not a refusal", () => {
  it.each(noAnswers)(
    "Given a read again of the job and its money that fails with %s, then both stay on the screen as today",
    async (_how, noAnswer) => {
      const page = await openPage();
      api.routes.getJobMoney = noAnswer;

      await nowAnswers("getJobDetail", noAnswer);

      expect([rest(page), amounts(page)]).toEqual([WHOLE_REST, AMOUNTS]);
      expect(page.text()).not.toContain(REFUSED);
    },
  );
});
