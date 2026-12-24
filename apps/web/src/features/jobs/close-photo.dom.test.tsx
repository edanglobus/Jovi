// Spec: agent-os/specs/2026-12-21-0631-close-photo-view (B314), "Web: Job drawer (owner)".
// Designs 269:13625 (drawer card), 269:13899 (full size), 268:9584 (did not load). The jobs page
// with its hooks in happy-dom; getApi is a fake that answers by route id.
// Dates: Nov 30 2026 in America/Chicago (CST, UTC-6); the photo was taken at 3:18 PM.
// Assumed markup: the card is `<section data-card="close-photo">` in the drawer, after the
// Money part (B374, before: Payment); its photo is an `<img>` inside a `<button>`; a failed image or call shows
// "Photo didn't load" and a "Try again" `<button>` in the card. The full size overlay is a
// second role="dialog" (not inside the drawer's panel) with a "Close" `<button>` and an `<img>`.
import type { ClosePhoto, JobDetail, JobListItem } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tablePage } from "../../../test/jobs-table.fake";
import { JobsPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const ME = "0193b6a0-7c00-7000-8000-0000000000a9";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
const PHOTO = "0193b6a0-7c00-7000-8000-0000000000f1";
const TOOK = "2026-11-30T21:18:00.000Z";
const CLOSED = "2026-11-30T21:25:00.000Z";
const NEXT_DAY = "2026-12-01T18:00:00.000Z";
// A job number written out reads as a 4-digit hex color to the token guard (css-variables.test.ts).
const jobNumber = (n: number) => `#${n}`;
const NO = jobNumber(1042);

type Call = (input: Record<string, Record<string, unknown>>) => unknown;

const api = vi.hoisted(() => ({
  /** Answers by route id; what was sent is kept for every route. */
  answers: {} as Record<string, Call>,
  sent: [] as { id: string; params: unknown; query: unknown; body: unknown }[],
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      const id = route.id ?? "";
      api.sent.push({ id, params: input.params, query: input.query, body: input.body });
      const answer = api.answers[id];
      return answer ? answer(input) : { ok: false, error: { code: "not_found" } };
    },
  }),
}));
const auth = vi.hoisted(() => ({
  businesses: {} as Record<string, string[]>,
  userId: null as string | null,
}));
vi.mock("../auth", () => ({
  useBusinesses: () => auth.businesses,
  useUserId: () => auth.userId,
}));

const row = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: JOB,
  businessId: A,
  number: 1042,
  status: "done",
  urgent: false,
  jobType: { name: "AC service call", icon: "fan" },
  customerId: CUSTOMER,
  customerName: "Maria Lopez",
  address: "412 Elm St",
  techId: DANI,
  techName: "Dani",
  start: "2026-11-30T19:00:00.000Z",
  closedAt: CLOSED,
  amountCents: 18000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  ...parts,
});

const detail = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: JOB,
  number: 1042,
  businessId: A,
  status: "done",
  urgent: false,
  scheduledAt: "2026-11-30T19:00:00.000Z",
  createdAt: "2026-11-29T14:00:00.000Z",
  leadSource: null,
  jobTypeId: AC,
  durationMinutes: 60,
  jobType: {
    name: "AC service call",
    icon: "fan",
    priceMinCents: null,
    priceMaxCents: null,
    durationMinutes: 60,
  },
  techId: DANI,
  techName: "Dani",
  quotedPriceCents: 18000,
  jobPercent: null,
  customer: {
    id: CUSTOMER,
    name: "Maria Lopez",
    phone: "+12145550142",
    address: "412 Elm St",
    notes: null,
  },
  timeline: [
    { fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-11-29T14:00:00.000Z" },
    { fromStatus: "arrived", toStatus: "done", byName: "Dani", at: CLOSED },
  ],
  openOffers: [],
  declinedTechIds: [],
  customFieldList: [],
  givenBack: null,
  ...parts,
});

let links = 0;
/** A close photo with a new signed link each call, as the API answers. */
const photo = (): ClosePhoto => {
  links += 1;
  return {
    attachmentId: PHOTO,
    url: `https://storage.example.invalid/sign/job-media/a.jpg?token=link-${links}`,
    expiresAt: "2026-12-01T18:05:00.000Z",
    takenAt: TOOK,
    takenBy: "Dani",
  };
};

const ok = (value: unknown) => ({ ok: true, value });
const failed = (status: number, code: string) => ({
  ok: false,
  status,
  error: { code, message: "Refused" },
});

/** The page's reads: one row, its detail, Chicago; the close photo as `closePhoto` answers. */
function answersFor(rowNow: JobListItem, detailNow: JobDetail, closePhoto: () => unknown) {
  api.answers = {
    searchJobsTable: () => ok(tablePage([rowNow])),
    getJobDetail: () => ok({ job: detailNow }),
    getCalendar: (input) =>
      ok({
        timeZone: "America/Chicago",
        from: input.query?.from,
        days: 1,
        techs: [{ id: DANI, name: "Dani" }],
        jobs: [],
      }),
    listJobTypes: () => ok({ jobTypes: [] }),
    getJobClosePhoto: closePhoto,
  };
}

let host: HTMLElement;
let root: Root;
let client: QueryClient;

const settle = async () => {
  for (let i = 0; i < 9; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const named = (scope: ParentNode, name: string) =>
  [...scope.querySelectorAll("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const dialogs = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')];
const drawer = () => dialogs()[0];
const drawerText = () => words(drawer());
const card = () => drawer()?.querySelector<HTMLElement>('[data-card="close-photo"]') ?? null;
const cardImage = () => card()?.querySelector<HTMLImageElement>("img") ?? null;
const overlay = () => dialogs().find((one) => words(one).includes("Esc to close"));
const rowOf = (text: string) =>
  [...host.querySelectorAll<HTMLTableRowElement>("tbody tr")].find((one) =>
    words(one).includes(text),
  );
const photoAsks = () => api.sent.filter((one) => one.id === "getJobClosePhoto");

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function openJob(
  rowNow = row(),
  detailNow = detail(),
  closePhoto: () => unknown = () => ok({ photo: photo() }),
) {
  answersFor(rowNow, detailNow, closePhoto);
  vi.setSystemTime(new Date(NEXT_DAY));
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <JobsPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
  await press(rowOf("AC service call"));
}

async function failImage() {
  const image = cardImage();
  if (!image) throw new Error("no photo in the card");
  act(() => {
    image.dispatchEvent(new Event("error"));
  });
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  links = 0;
  api.answers = {};
  api.sent.length = 0;
  auth.businesses = { [A]: ["job.view_all", "customer.view", "job.create"] };
  auth.userId = ME;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("Web: Job drawer close photo (B314)", () => {
  it('Given a done job with a close photo, when the drawer opens, then a Photo of the finished work card (B374, before: Close photo) shows under Money with "Taken by Dani at close · 3:18 PM", the photo and "Click to open full size"', async () => {
    await openJob();

    const shown = words(card());

    expect(shown).toContain("Photo of the finished work");
    expect(shown).toContain("Taken by Dani at close · 3:18 PM");
    expect(shown).toContain("Click to open full size");
    expect(cardImage()?.getAttribute("src")).toBe(
      "https://storage.example.invalid/sign/job-media/a.jpg?token=link-1",
    );
    expect(drawerText().indexOf("Money")).toBeGreaterThanOrEqual(0);
    expect(drawerText().indexOf("Photo of the finished work")).toBeGreaterThan(
      drawerText().indexOf("Money"),
    );
    expect(photoAsks()).toEqual([
      { id: "getJobClosePhoto", params: { jobId: JOB }, query: { businessId: A }, body: undefined },
    ]);
  });

  it("Given a done job with no close photo, when the drawer opens, then there is no Close photo card", async () => {
    await openJob(row(), detail(), () => ok({ photo: null }));

    const shown = drawerText();

    expect(photoAsks()).toHaveLength(1);
    expect(card()).toBeNull();
    expect(shown).not.toContain("Close photo");
    expect(shown).not.toContain("Photo of the finished work");
  });

  it("Given an open or canceled job, when the drawer opens, then the close photo is not asked for and no card shows", async () => {
    const seen: { asks: number; card: boolean }[] = [];

    for (const status of ["accepted", "canceled"] as const) {
      await openJob(
        row({ status, amountCents: null, paymentMethod: null, closedAt: null }),
        detail({ status }),
      );
      seen.push({ asks: photoAsks().length, card: card() !== null });
      act(() => root.unmount());
      root = createRoot(host);
    }

    expect(drawer()).toBeUndefined();
    expect(seen).toEqual([
      { asks: 0, card: false },
      { asks: 0, card: false },
    ]);
  });

  it('Given the image fails or the call fails, when the card shows, then it reads "Photo didn\'t load" with "Try again", and Try again asks the API for a new link', async () => {
    let calls = 0;
    await openJob(row(), detail(), () => {
      calls += 1;
      return calls === 2 ? failed(503, "storage_unavailable") : ok({ photo: photo() });
    });

    await failImage();
    const afterImage = words(card());
    await press(card() ? named(card() as HTMLElement, "Try again") : null);
    const afterCall = words(card());
    await press(card() ? named(card() as HTMLElement, "Try again") : null);

    expect(afterImage).toContain("Photo didn't load");
    expect(afterImage).toContain("Try again");
    expect(afterCall).toContain("Photo didn't load");
    expect(afterCall).toContain("Try again");
    expect(photoAsks()).toHaveLength(3);
    expect(cardImage()?.getAttribute("src")).toBe(
      "https://storage.example.invalid/sign/job-media/a.jpg?token=link-2",
    );
    expect(words(card())).not.toContain("Photo didn't load");
  });

  it("Given the drawer is closed and opened again, when the card shows, then a new link is asked for", async () => {
    await openJob();
    const first = cardImage()?.getAttribute("src");

    await press(named(drawer() as HTMLElement, "Close"));
    await press(rowOf("AC service call"));

    expect(first).toBe("https://storage.example.invalid/sign/job-media/a.jpg?token=link-1");
    expect(photoAsks()).toHaveLength(2);
    expect(cardImage()?.getAttribute("src")).toBe(
      "https://storage.example.invalid/sign/job-media/a.jpg?token=link-2",
    );
  });

  it(`Given the card shows the photo, when the owner clicks it, then the overlay opens over the page with "AC service call · ${NO}", "Close", the photo and "Close photo · Dani · Nov 30, 3:18 PM · Esc to close"`, async () => {
    await openJob();
    const link = cardImage()?.getAttribute("src");

    await press(cardImage()?.closest("button"));

    const full = overlay();
    expect(full).toBeDefined();
    expect(drawer()?.contains(full ?? null)).toBe(false);
    expect(words(full)).toContain(`AC service call · ${NO}`);
    expect(words(full)).toContain("Close photo · Dani · Nov 30, 3:18 PM · Esc to close");
    expect(full ? named(full, "Close") : undefined).toBeDefined();
    expect(full?.querySelector("img")?.getAttribute("src")).toBe(link);
    expect(photoAsks()).toHaveLength(1);
  });

  it("Given the overlay is open, when the owner presses Esc or clicks Close, then the overlay closes, the drawer stays open and focus returns to the photo", async () => {
    await openJob();
    const photoButton = cardImage()?.closest("button");
    await press(photoButton);

    const full = overlay();
    act(() => {
      (document.activeElement ?? full)?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    await settle();
    const afterEsc = {
      overlay: overlay() !== undefined,
      drawer: drawerText().includes("Photo of the finished work"),
      focus: document.activeElement === cardImage()?.closest("button"),
    };
    await press(cardImage()?.closest("button"));
    const again = overlay();
    await press(again ? named(again, "Close") : null);
    const afterClose = {
      overlay: overlay() !== undefined,
      drawer: drawerText().includes("Photo of the finished work"),
      focus: document.activeElement === cardImage()?.closest("button"),
    };

    expect(full).toBeDefined();
    expect(again).toBeDefined();
    expect(afterEsc).toEqual({ overlay: false, drawer: true, focus: true });
    expect(afterClose).toEqual({ overlay: false, drawer: true, focus: true });
  });
});
