// Spec: agent-os/specs/2026-12-26-1505-owner-no-split-rest (B713), "Phone: a refused job": Owner job and Edit
// job. "Refused" is a 403 or a 404. TanStack Query keeps the last answer under an error, so the job must
// leave the screen by itself and must not come back with the next error.
import type { PermissionKey } from "@jovi/shared";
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
import { OwnerJobEditScreen } from "./screens/OwnerJobEditScreen";
import { OwnerJobScreen } from "./screens/OwnerJobScreen";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => ({
  ...(await import("../../../test/screen.fake")).reactNative(),
  Alert: { alert: () => undefined },
}));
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
vi.mock("../picker-field", async () => (await import("../../../test/screen.fake")).pickerField());
vi.mock("../calendar", () => ({ calendarKey: (businessId: string) => ["calendar", businessId] }));
vi.mock("./components/JobTypeSheet", () => ({ JobTypeSheet: () => null }));
vi.mock("../new-job", () => ({
  CustomFieldInput: () => null,
  LengthChips: () => null,
  useJobTypes: () => ({ data: [] }),
  AddressSuggestions: () => null,
  useAddressSuggestions: () => ({ rows: [], type: () => undefined, pick: () => undefined }),
}));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
const OWNER: PermissionKey[] = [
  "job.view_all",
  "job.assign",
  "job.create",
  "job.close",
  "team.manage",
];
const REFUSED = "This job couldn't load";
const SHEET = "Tech share for this job";
const BUTTONS = ["Assign", "Close job", "Edit job"];

const job = {
  id: JOB,
  businessId: A,
  number: 1047,
  status: "accepted",
  urgent: false,
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  jobType: { name: "Lockout", icon: "lock", priceMinCents: null, priceMaxCents: null },
  scheduledAt: "2026-12-26T18:00:00.000Z",
  createdAt: "2026-12-26T14:00:00.000Z",
  durationMinutes: 60,
  techId: DANI,
  techName: "Dani",
  quotedPriceCents: 13_000,
  jobPercent: null,
  leadSource: null,
  customer: {
    id: "0193b6a0-7c00-7000-8000-0000000000d9",
    name: "Maria Lopez",
    phone: null,
    address: "412 Elm St",
    notes: "Gate code 4",
  },
  customFieldList: [],
  timeline: [],
  openOffers: [],
  givenBack: null,
};
const preview = {
  jobId: JOB,
  jobPercent: null,
  followPercent: 35,
  techName: "Dani",
  percent: 35,
  quotedPriceCents: 13_000,
  partsCents: 0,
  split: null,
};
const answers = {
  getJobDetail: () => good({ job }),
  previewJobPercent: () => good({ preview }),
};
type Read = keyof typeof answers;

let api: ReturnType<typeof fakeRoutes>;
const readAgain = async () => {
  await (seen.client as { invalidateQueries(): Promise<void> }).invalidateQueries();
  await settle();
};
/** That read answers this from now on, and everything is read again. */
const nowAnswers = async (read: Read, answer: () => unknown) => {
  api.routes[read] = answer;
  await readAgain();
};
const openOwnerJob = () => open(() => OwnerJobScreen({ businessId: A, jobId: JOB }));
const openEditJob = () => open(() => OwnerJobEditScreen({ businessId: A, jobId: JOB }));

const WORDS = ["Maria Lopez", "412 Elm St", "$130.00", "#1047"];

/** What of the job is on the screen: its words and its buttons. */
const ofTheJob = (page: Page) => [
  ...WORDS.filter((one) => page.text().includes(one)),
  ...BUTTONS.filter((one) => page.canPress(one)),
];
/** Dani's job. Assign is only on a job that waits for a tech, Close job only on one a tech has. */
const WHOLE_JOB = [...WORDS, "Close job", "Edit job"];
const waiting = { ...job, status: "new", techId: null, techName: null };

beforeEach(async () => {
  await start("2026-12-26T16:00:00.000Z");
  seen.businesses = { [A]: OWNER };
  api = fakeRoutes({
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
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
const reads = [
  ["job", "getJobDetail"],
  ["tech share", "previewJobPercent"],
] as const;

describe("Owner job", () => {
  describe.each(reads)("its %s", (_name, read) => {
    it.each(refusals)(
      'Given Owner job shows, when this is read again and refused (%s), then the customer, price, Close job and Edit job are gone and "This job couldn\'t load" shows with Try again',
      async (_status, refusal) => {
        const page = await openOwnerJob();
        const before = ofTheJob(page);

        await nowAnswers(read, refusal);

        expect(before).toEqual(WHOLE_JOB);
        expect(ofTheJob(page)).toEqual([]);
        expect(page.text()).toContain(REFUSED);
        expect(page.canPress("Try again")).toBe(true);
      },
    );

    it("Given a job that waits for a tech, when this is read again and refused, then the customer, price, Assign and Edit job are gone and the card shows", async () => {
      api.routes.getJobDetail = () => good({ job: waiting });
      const page = await openOwnerJob();
      const before = ofTheJob(page);

      await nowAnswers(read, refusals[0][1]);

      expect(before).toEqual([...WORDS, "Assign", "Edit job"]);
      expect(ofTheJob(page)).toEqual([]);
      expect(page.text()).toContain(REFUSED);
    });

    it.each(noAnswers)(
      "Given a refusal, when the next read fails with %s, then nothing comes back",
      async (_how, noAnswer) => {
        const page = await openOwnerJob();
        await nowAnswers(read, refusals[0][1]);

        await nowAnswers(read, noAnswer);

        expect(ofTheJob(page)).toEqual([]);
      },
    );

    it("Given a refusal with the Tech share sheet open, when Try again works, then the job shows again and the sheet doesn't", async () => {
      const page = await openOwnerJob();
      await page.press("Tech share");
      const opened = page.text().includes(SHEET);
      await nowAnswers(read, refusals[1][1]);
      const refused = [page.text().includes(SHEET), page.canPress("Try again")];
      api.routes[read] = answers[read];

      if (refused[1]) await page.press("Try again");

      expect(opened).toBe(true);
      expect(refused).toEqual([false, true]);
      expect(ofTheJob(page)).toEqual(WHOLE_JOB);
      expect(page.text()).not.toContain(SHEET);
    });

    it.each(noAnswers)(
      "Given a read again that fails with %s, not a refusal, then the job stays on the screen as today",
      async (_how, noAnswer) => {
        const page = await openOwnerJob();

        await nowAnswers(read, noAnswer);

        expect(ofTheJob(page)).toEqual(WHOLE_JOB);
        expect(page.text()).not.toContain(REFUSED);
      },
    );
  });
});

describe("Edit job", () => {
  const FIELDS = ["Address", "Price", "Description (optional)"];
  const form = (page: Page) => [
    ...FIELDS.filter((one) => page.field(one)),
    ...["Save changes"].filter((one) => page.canPress(one)),
  ];
  const WHOLE_FORM = [...FIELDS, "Save changes"];

  it.each(refusals)(
    "Given Edit job is open, when the job is refused (%s), then its form is gone and the card shows, also after a read that fails",
    async (_status, refusal) => {
      const page = await openEditJob();
      const before = form(page);

      await nowAnswers("getJobDetail", refusal);
      const refused = [form(page), page.text().includes(REFUSED), page.canPress("Try again")];
      await nowAnswers("getJobDetail", noAnswers[0][1]);

      expect(before).toEqual(WHOLE_FORM);
      expect(refused).toEqual([[], true, true]);
      expect(form(page)).toEqual([]);
    },
  );

  it.each(noAnswers)(
    "Given Edit job is open and a read again fails with %s, not a refusal, then its form stays as today",
    async (_how, noAnswer) => {
      const page = await openEditJob();

      await nowAnswers("getJobDetail", noAnswer);

      expect(form(page)).toEqual(WHOLE_FORM);
    },
  );
});
