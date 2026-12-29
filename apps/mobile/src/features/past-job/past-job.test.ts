// Spec: agent-os/specs/2026-12-21-0631-close-photo-view (B314), "Phone: Past job (owner)".
// Designs 268:9504 (card), 268:9584 (did not load), 268:9666 (full size); base 73:4165.
// The screen is thin; what it shows is decided in past-job.ts (plain TS). Assumed door:
//   pastJobRoute(jobId, businessId) in routes.ts: { pathname: "/past-job/[jobId]", params }
//   pastJobHeader(job, timeZone): { closedLine, title, note } (close time and name from the
//     timeline entry that moved the job to done)
//   pastJobState({ isPending, data, offline }) and pastJobStateCard(state), as Owner job
//   closePhotoQuery(api, { jobId, businessId }): React Query options, staleTime 0 and gcTime 0;
//     queryFn answers the ClosePhoto or null and throws on a failed call
//   closePhotoCard({ isPending, isError, data, imageFailedFor }, timeZone):
//     { kind: "none" } | { kind: "loading" } | { kind: "failed", message, retry }
//     | { kind: "photo", title, takenLine, hint, url }. imageFailedFor: the url whose image
//     failed to load, so a new link clears it
//   fullSizeView(job, photo, timeZone): { close, title, caption, hint, url }
//   clampZoom(scale) and photoViewer(state, action): the full size modal ({ open, zoom })
import {
  type ApiClient,
  type ClosePhoto,
  getJobClosePhoto,
  getJobMoney,
  type JobDetail,
  type JobMoney,
} from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  clampZoom,
  closePhotoCard,
  closePhotoQuery,
  fullSizeView,
  jobMoneyQuery,
  moneyCard,
  moneyRows,
  pastJobCards,
  pastJobHeader,
  pastJobName,
  pastJobState,
  pastJobStateCard,
  photoViewer,
  timelineCard,
  timelineLines,
} from "./past-job";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";
const PHOTO = "0193b6a0-7c00-7000-8000-0000000000f1";
const ZONE = "America/Chicago";

const job = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: JOB,
  number: 1042,
  businessId: BUSINESS,
  status: "done",
  urgent: false,
  scheduledAt: "2026-11-30T19:00:00.000Z",
  createdAt: "2026-11-29T14:00:00.000Z",
  leadSource: null,
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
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
  jobPercent: 40,
  customer: null,
  timeline: [
    { fromStatus: null, toStatus: "new", byName: "Olive", at: "2026-11-29T14:00:00.000Z" },
    { fromStatus: "arrived", toStatus: "done", byName: "Dani", at: "2026-11-30T21:25:00.000Z" },
  ],
  openOffers: [],
  declinedTechIds: [],
  customFieldList: [],
  givenBack: null,
  ...parts,
});

// 15:18 in Dallas on Nov 30 (standard time, UTC-6).
const photo = (parts: Partial<ClosePhoto> = {}): ClosePhoto => ({
  attachmentId: PHOTO,
  url: "https://storage.example.invalid/sign/job-media/a.jpg?token=one",
  expiresAt: "2026-11-30T21:23:00.000Z",
  takenAt: "2026-11-30T21:18:00.000Z",
  takenBy: "Dani",
  ...parts,
});

const ready = (data: ClosePhoto | null, imageFailedFor: string | null = null) => ({
  isPending: false,
  isError: false,
  data,
  imageFailedFor,
});

describe("Past job header", () => {
  it('Given a done job closed Nov 30 by Dani, when Past job shows, then the header reads "Nov 30, 3:25 PM, closed by Dani", the title "AC service call #1042" and the read-only note shows', () => {
    const detail = job();

    const header = pastJobHeader(detail, ZONE);

    expect(header).toEqual({
      closedLine: "Nov 30, 3:25 PM, closed by Dani",
      title: "AC service call #1042",
      note: "Closed jobs can't be edited. Tell the owner if something is wrong.",
    });
  });

  // Spec: agent-os/specs/2026-12-27-2100-job-pages (C1)
  it("Given the customer can be seen, then they are the title, over the job and who closed it; with a phone and no name, the phone", () => {
    const customer = {
      id: "0193b6a0-7c00-7000-8000-0000000000c1",
      name: "Maria Lopez",
      phone: "+15555550100",
      address: "4 Elm St",
      notes: null,
    };

    const named = pastJobHeader(job({ customer }), ZONE);
    const unnamed = pastJobHeader(job({ customer: { ...customer, name: null } }), ZONE);

    expect(named).toMatchObject({
      title: "Maria Lopez",
      closedLine: "AC service call #1042 · Nov 30, 3:25 PM, closed by Dani",
    });
    expect(unnamed.title).toMatch(/555.*0100/);
    expect(pastJobName(job({ customer }), ZONE)).toBe("Maria Lopez, AC service call #1042");
    expect(pastJobName(job(), ZONE)).toBe("AC service call #1042");
  });

  it("Given a job done before its planned day, then the header says both days (B627)", () => {
    const header = pastJobHeader({ ...job(), scheduledAt: "2026-12-03T18:00:00.000Z" }, ZONE);

    expect(header.closedLine).toBe(
      "Nov 30, 3:25 PM, closed by Dani · Originally scheduled for Dec 3",
    );
  });

  it("Given the job detail is loading or fails, when Past job shows, then the loading or error card shows with Try again", () => {
    const loading = pastJobState({ isPending: true, data: undefined, offline: false });
    const failed = pastJobState({ isPending: false, data: undefined, offline: false });

    const loadingCard = pastJobStateCard(loading as Exclude<typeof loading, "ready">);
    const failedCard = pastJobStateCard(failed as Exclude<typeof failed, "ready">);

    expect(loading).toBe("loading");
    expect(failed).toBe("failed");
    expect(loadingCard.title).toEqual(expect.any(String));
    expect(loadingCard.action).toBeNull();
    expect(failedCard.action).toEqual({ kind: "retry", label: "Try again" });
  });
});

describe("Close photo card", () => {
  it('Given a close photo taken at 15:18 in the business zone by Dani, when Past job shows, then the card reads "Photo of the finished work", "Taken by Dani at close · 3:18 PM" and "Tap to see it full size"', () => {
    const answer = photo();

    const card = closePhotoCard(ready(answer), ZONE);

    expect(card).toEqual({
      kind: "photo",
      title: "Photo of the finished work",
      takenLine: "Taken by Dani at close · 3:18 PM",
      hint: "Tap to see it full size",
      url: answer.url,
    });
  });

  it('Given `takenBy` is null, when the card shows, then it reads "Taken at close · 3:18 PM"', () => {
    const answer = photo({ takenBy: null });

    const card = closePhotoCard(ready(answer), ZONE);

    expect(card).toMatchObject({ kind: "photo", takenLine: "Taken at close · 3:18 PM" });
  });

  it("Given the answer is `photo: null`, when Past job shows, then there is no Close photo card", () => {
    const answer = null;

    const card = closePhotoCard(ready(answer), ZONE);

    expect(card).toEqual({ kind: "none" });
  });

  it("Given the photo is loading, when the card shows, then the gray box shows with no text and no Try again", () => {
    const query = { isPending: true, isError: false, data: undefined, imageFailedFor: null };

    const card = closePhotoCard(query, ZONE);

    expect(card).toEqual({ kind: "loading" });
  });

  it('Given the image fails to load (link expired or no signal), when the card shows, then the gray box reads "Photo didn\'t load" with "Try again"', () => {
    const answer = photo();

    const card = closePhotoCard(ready(answer, answer.url), ZONE);

    expect(card).toEqual({ kind: "failed", message: "Photo didn't load", retry: "Try again" });
  });

  it('Given the close photo call fails (503 or no network), when the card shows, then it reads "Photo didn\'t load" with "Try again"', () => {
    const query = { isPending: false, isError: true, data: undefined, imageFailedFor: null };

    const card = closePhotoCard(query, ZONE);

    expect(card).toEqual({ kind: "failed", message: "Photo didn't load", retry: "Try again" });
  });

  it('Given "Photo didn\'t load", when the owner taps Try again, then the API is asked again and a new link is shown', async () => {
    const fresh = photo({ url: "https://storage.example.invalid/sign/job-media/a.jpg?token=two" });
    const call = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        error: { code: "storage_unavailable", message: "Try again", requestId: "r1" },
      })
      .mockResolvedValueOnce({ ok: true, value: { photo: fresh } });
    const query = closePhotoQuery(
      { call: call as unknown as ApiClient["call"] },
      {
        jobId: JOB,
        businessId: BUSINESS,
      },
    );
    await expect(query.queryFn()).rejects.toThrow();
    const failed = closePhotoCard(
      { isPending: false, isError: true, data: undefined, imageFailedFor: null },
      ZONE,
    );

    const again = await query.queryFn();

    expect(failed).toMatchObject({ kind: "failed", retry: "Try again" });
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenLastCalledWith(getJobClosePhoto, {
      params: { jobId: JOB },
      query: { businessId: BUSINESS },
    });
    // The old link's image failed; the new link is shown.
    expect(closePhotoCard(ready(again, photo().url), ZONE)).toMatchObject({
      kind: "photo",
      url: fresh.url,
    });
  });

  it("Given Past job is left and opened again, when the card shows, then a new link is asked for (no link is kept in the cache)", () => {
    const call = vi.fn();

    const query = closePhotoQuery(
      { call: call as unknown as ApiClient["call"] },
      {
        jobId: JOB,
        businessId: BUSINESS,
      },
    );

    expect(query.staleTime).toBe(0);
    expect(query.gcTime).toBe(0);
    expect(query.queryKey).toContain(JOB);
    expect(query.queryKey).toContain(BUSINESS);
  });
});

describe("Close photo full size", () => {
  it('Given the card shows the photo, when the owner taps it, then full size opens with the same link, "Close", the title "AC service call #1042", the caption "Close photo · Dani · Nov 30, 3:18 PM" and "Pinch to zoom"', () => {
    const answer = photo();
    const card = closePhotoCard(ready(answer), ZONE);

    const opened = photoViewer({ open: false, zoom: 1 }, { type: "open" });
    const view = fullSizeView(job(), answer, ZONE);

    expect(opened).toEqual({ open: true, zoom: 1 });
    expect(view).toEqual({
      close: "Close",
      title: "AC service call #1042",
      caption: "Close photo · Dani · Nov 30, 3:18 PM",
      taken: "Dani took it Nov 30, 3:18 PM",
      hint: "Pinch to zoom",
      url: card.kind === "photo" ? card.url : "card has no photo",
    });
  });

  it("Given full size, when the owner pinches, then the zoom stays between 1x and 4x", () => {
    const open = { open: true, zoom: 1 };

    const wide = photoViewer(open, { type: "pinch", scale: 9 });
    const small = photoViewer(open, { type: "pinch", scale: 0.2 });
    const middle = photoViewer(open, { type: "pinch", scale: 2.5 });

    expect(wide.zoom).toBe(4);
    expect(small.zoom).toBe(1);
    expect(middle.zoom).toBe(2.5);
    expect([clampZoom(0), clampZoom(1), clampZoom(4), clampZoom(10)]).toEqual([1, 1, 4, 4]);
  });

  it("Given full size, when the owner taps Close, then Past job shows again", () => {
    const zoomed = { open: true, zoom: 3 };

    const closed = photoViewer(zoomed, { type: "close" });

    expect(closed).toEqual({ open: false, zoom: 1 });
  });
});

// Spec: agent-os/specs/2026-12-21-1030-past-job-full (B316), "Phone: Past job Money card" and
// "Phone: Past job Timeline card". Assumed door (past-job.ts, or a sibling re-exported there):
//   moneyRows(money): { label, value }[] (collected, a parts row per payer with parts, tech
//     first, then the tech's and the business's share rows; the shares are the API's cuts)
//   moneyCard({ isPending, isError, data }): { kind: "loading", message }
//     | { kind: "failed", message, retry } | { kind: "money", title, subtitle, rows }
//   jobMoneyQuery(api, { jobId, businessId }): React Query options, key
//     ["jobMoney", businessId, jobId]; queryFn answers the JobMoney and throws on a failed call
//   timelineLines(job, timeZone): { label, time }[] oldest first;
//     timelineCard(job, timeZone): { title, subtitle, lines }
//   pastJobCards({ closePhoto, money }): the cards Past job shows, in order
const money = (parts: Partial<JobMoney> = {}): JobMoney => ({
  amountCents: 15000,
  paymentMethod: "cash",
  paidTo: "tech",
  techPercent: 35,
  businessPercent: 65,
  techName: "Dani",
  businessName: "Bright Home",
  partsByTechCents: 2500,
  partsByBusinessCents: 0,
  techCutCents: 4375,
  businessCutCents: 8125,
  receiptSentAt: null,
  ...parts,
});

const moneyRead = (
  data: JobMoney | undefined,
  state: Partial<{ isPending: boolean; isError: boolean }> = {},
) => ({
  isPending: false,
  isError: false,
  data,
  ...state,
});

const labels = (rows: { label: string }[]) => rows.map((row) => row.label);

describe("Past job Money card (B316)", () => {
  it('Given the $150 cash job above, when Past job shows, then the Money card reads "Money", "Collected · cash $150.00", "Parts · paid by Dani -$25.00", "Dani\'s share (35%) $43.75" and "Bright Home\'s share (65%) $81.25"', () => {
    const answer = money();

    const card = moneyCard(moneyRead(answer));

    expect(card).toEqual({
      kind: "money",
      title: "Money",
      rows: [
        { label: "Collected · cash", value: "$150.00" },
        { label: "Parts · paid by Dani", value: "-$25.00" },
        { label: "Dani's share (35%)", value: "$43.75" },
        { label: "Your share (65%)", value: "$81.25" },
      ],
    });
  });

  it('Given parts paid by the business, when the card shows, then the parts row reads "Parts · paid by Bright Home" with its total below zero', () => {
    const answer = money({ partsByTechCents: 0, partsByBusinessCents: 1000 });

    const rows = moneyRows(answer);

    expect(rows).toContainEqual({ label: "Parts · paid by Bright Home", value: "-$10.00" });
    expect(labels(rows)).not.toContain("Parts · paid by Dani");
  });

  it("Given parts paid by both, when the card shows, then there is one parts row per payer, the tech's first", () => {
    const answer = money({ partsByTechCents: 2500, partsByBusinessCents: 1000 });

    const rows = moneyRows(answer);

    const parts = rows.filter((row) => row.label.startsWith("Parts"));
    expect(parts).toEqual([
      { label: "Parts · paid by Dani", value: "-$25.00" },
      { label: "Parts · paid by Bright Home", value: "-$10.00" },
    ]);
  });

  // Spec: agent-os/specs/2026-12-26-0900-tax-on-top, "Phone" (B720)
  it("Given a job closed with tax, then the price, the tax and the total show, and the business's side has the tax; at 0 it is as before", () => {
    const parts = { partsByTechCents: 0, techCutCents: 5250, businessCutCents: 9750 };

    const taxed = money({ ...parts, taxBasisPoints: 825, taxCents: 1238 });
    const rows = moneyRows(taxed);

    expect(rows.map(({ label, value }) => `${label} ${value}`)).toEqual([
      "Price $150.00",
      "Tax 8.25% $12.38",
      "Collected · cash $162.38",
      "Dani's share (35%) $52.50",
      "Your share (65%), and the tax $109.88",
    ]);
    expect(moneyRows(money({ ...parts, taxBasisPoints: null, taxCents: 0 }))).toEqual(
      moneyRows(money(parts)),
    );
  });

  it("Given no parts, when the card shows, then there is no parts row", () => {
    const answer = money({
      partsByTechCents: 0,
      partsByBusinessCents: 0,
      techCutCents: 5250,
      businessCutCents: 9750,
    });

    const rows = moneyRows(answer);

    expect(labels(rows)).toEqual(["Collected · cash", "Dani's share (35%)", "Your share (65%)"]);
  });

  it('Given each payment method (cash, card, check, Zelle, Venmo), when the card shows, then the collected row names it ("Collected · card")', () => {
    const methods = ["cash", "card", "check", "zelle", "venmo"] as const;

    const collected = methods.map((paymentMethod) => moneyRows(money({ paymentMethod }))[0]?.label);

    expect(collected).toEqual([
      "Collected · cash",
      "Collected · card",
      "Collected · check",
      "Collected · Zelle",
      "Collected · Venmo",
    ]);
  });

  it("Given an owner did the job, then there is no share for a tech", () => {
    const own = money({ techPercent: 0, techCutCents: 0, businessPercent: 100 });

    expect(labels(moneyRows(own))).not.toContain("Dani's share (0%)");
    expect(labels(moneyRows(own))).toContain("Your share (100%)");
  });

  it('Given `techName` is null, when the card shows, then the rows read "Tech\'s share (35%)" and "Parts · paid by the tech"', () => {
    const answer = money({ techName: null });

    const rows = moneyRows(answer);

    expect(labels(rows)).toContain("Tech's share (35%)");
    expect(labels(rows)).toContain("Parts · paid by the tech");
  });

  it('Given a loss job, when the card shows, then the shares read "-$3.50" and "-$6.50"', () => {
    const answer = money({
      amountCents: 4000,
      partsByTechCents: 5000,
      techCutCents: -350,
      businessCutCents: -650,
    });

    const rows = moneyRows(answer);

    expect(rows.slice(-2)).toEqual([
      { label: "Dani's share (35%)", value: "-$3.50" },
      { label: "Your share (65%)", value: "-$6.50" },
    ]);
  });

  it("Given the API answers the business percent, when the card shows, then the business share row shows that percent as sent (the phone does no percent math)", () => {
    const answer = money({ techPercent: 35, businessPercent: 70 });

    const rows = moneyRows(answer);

    expect(labels(rows)).toContain("Your share (70%)");
  });

  it('Given the money call is loading, when Past job shows, then the Money card shows "Loading money" with no Try again', () => {
    const read = moneyRead(undefined, { isPending: true });

    const card = moneyCard(read);

    expect(card).toEqual({ kind: "loading", message: "Loading money" });
  });

  it('Given the money call fails (503 or no network), when the card shows, then it reads "Money didn\'t load" with "Try again", and Try again asks the API again', async () => {
    const call = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        error: { code: "service_unavailable", message: "Try again", requestId: "r1" },
      })
      .mockResolvedValueOnce({ ok: true, value: { money: money() } });
    const query = jobMoneyQuery(
      { call: call as unknown as ApiClient["call"] },
      { jobId: JOB, businessId: BUSINESS },
    );
    await expect(query.queryFn()).rejects.toThrow();
    const failed = moneyCard(moneyRead(undefined, { isError: true }));

    const again = await query.queryFn();

    expect(failed).toEqual({ kind: "failed", message: "Money didn't load", retry: "Try again" });
    expect(call).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenLastCalledWith(getJobMoney, {
      params: { jobId: JOB },
      query: { businessId: BUSINESS },
    });
    expect(query.queryKey).toEqual(["jobMoney", BUSINESS, JOB]);
    expect(moneyCard(moneyRead(again))).toMatchObject({ kind: "money" });
  });

  it("Given the money call fails, when Past job shows, then the header, close photo and timeline still show", () => {
    const failed = moneyCard(moneyRead(undefined, { isError: true }));
    const closePhoto = closePhotoCard(ready(photo()), ZONE);

    const cards = pastJobCards({ closePhoto, money: failed });

    expect(cards).toEqual(["header", "note", "closePhoto", "money", "timeline"]);
  });
});

// The timeline of the design: created by Avi from Google on Nov 28, the rest on the close day
// Nov 30 (Chicago, UTC-6).
const fullTimeline: JobDetail["timeline"] = [
  { fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-11-28T20:36:00.000Z" },
  { fromStatus: "new", toStatus: "accepted", byName: "Dani", at: "2026-11-30T15:02:00.000Z" },
  {
    fromStatus: "accepted",
    toStatus: "on_the_way",
    byName: "Dani",
    at: "2026-11-30T19:40:00.000Z",
  },
  { fromStatus: "on_the_way", toStatus: "arrived", byName: "Dani", at: "2026-11-30T20:36:00.000Z" },
  { fromStatus: "arrived", toStatus: "done", byName: "Dani", at: "2026-11-30T21:25:00.000Z" },
];

describe("Past job Timeline card (B316)", () => {
  it('Given a job created by Avi from Google, accepted by Dani, on the way, arrived and closed, when Past job shows, then the History card reads "History" and the lines "Created by Avi · Google", "Accepted by Dani", "On the way", "Arrived" and "Done", oldest first', () => {
    const detail = job({ leadSource: "google", timeline: fullTimeline });

    const card = timelineCard(detail, ZONE);

    expect(card.title).toBe("History");
    expect(labels(card.lines)).toEqual([
      "Created by Avi · Google",
      "Accepted by Dani",
      "On the way",
      "Arrived",
      "Done",
    ]);
  });

  it("Given a timeline that came newest first, when the card is made, then it reads oldest first and the job's own list keeps its order", () => {
    const newestFirst = fullTimeline.toReversed();
    const detail = job({ timeline: [...newestFirst] });

    expect(labels(timelineLines(detail, ZONE)).at(-1)).toBe("Done");
    expect(detail.timeline).toEqual(newestFirst);
  });

  it('Given each line, when the card shows, then its time is in the business time zone ("2:36 PM"), with the day in front ("Nov 28, 2:36 PM") when it is not the close day', () => {
    const detail = job({ leadSource: "google", timeline: fullTimeline });

    const lines = timelineLines(detail, ZONE);

    expect(lines.map((line) => line.time)).toEqual([
      "Nov 28, 2:36 PM",
      "9:02 AM",
      "1:40 PM",
      "2:36 PM",
      "3:25 PM",
    ]);
  });

  it('Given a created line with no person or no lead source, when the card shows, then it reads "Created" or "Created by Avi" alone', () => {
    const created = fullTimeline[0] as JobDetail["timeline"][number];
    const nobody = job({ leadSource: null, timeline: [{ ...created, byName: null }] });
    const noSource = job({ leadSource: null, timeline: [created] });

    const lines = [timelineLines(nobody, ZONE)[0]?.label, timelineLines(noSource, ZONE)[0]?.label];

    expect(lines).toEqual(["Created", "Created by Avi"]);
  });

  it('Given an accepted line whose person is not a member now, when the card shows, then it reads "Accepted"', () => {
    const detail = job({
      timeline: [
        { fromStatus: "new", toStatus: "accepted", byName: null, at: "2026-11-30T15:02:00.000Z" },
      ],
    });

    const lines = timelineLines(detail, ZONE);

    expect(labels(lines)).toEqual(["Accepted"]);
  });

  it('Given the job was offered, given back and accepted again, when the card shows, then the lines read "Offered", "Needs a tech again" and "Accepted by Dani" in order', () => {
    const detail = job({
      timeline: [
        { fromStatus: "new", toStatus: "offered", byName: "Avi", at: "2026-11-30T14:00:00.000Z" },
        { fromStatus: "offered", toStatus: "new", byName: "Mike", at: "2026-11-30T14:20:00.000Z" },
        { fromStatus: "new", toStatus: "accepted", byName: "Dani", at: "2026-11-30T15:02:00.000Z" },
      ],
    });

    const lines = timelineLines(detail, ZONE);

    expect(labels(lines)).toEqual(["Offered", "Needs a tech again", "Accepted by Dani"]);
  });

  // Spec: agent-os/specs/2026-12-25-1900-owner-sees-added-by (B438)
  it('Given an added job that is done, then Past job\'s first history line says "Added by Dani Reyes"; one accepted from an offer still says "Accepted by"', () => {
    const at = (hour: number) => `2026-11-30T${hour}:00:00.000Z`;
    const detail = job({
      timeline: [
        { fromStatus: null, toStatus: "accepted", byName: "Dani Reyes", at: at(14) },
        { fromStatus: "accepted", toStatus: "new", byName: "Dani Reyes", at: at(15) },
        { fromStatus: "new", toStatus: "offered", byName: "Avi", at: at(16) },
        { fromStatus: "offered", toStatus: "accepted", byName: "Mike", at: at(17) },
        { fromStatus: "arrived", toStatus: "done", byName: "Mike", at: at(18) },
      ],
    });

    const lines = timelineLines(detail, ZONE);

    expect(labels(lines)).toEqual([
      "Added by Dani Reyes",
      "Needs a tech again",
      "Offered",
      "Accepted by Mike",
      "Done",
    ]);
  });

  it("Given the cards of Past job, when it shows, then the order is header, read-only note, Close photo, Money, Timeline", () => {
    const closePhoto = closePhotoCard(ready(photo()), ZONE);
    const moneyShown = moneyCard(moneyRead(money()));

    const cards = pastJobCards({ closePhoto, money: moneyShown });

    expect(cards).toEqual(["header", "note", "closePhoto", "money", "timeline"]);
  });
});

// Spec: agent-os/specs/2026-12-21-1122-receipt-sent-mark (B319), "Phone: Past job Timeline card".
// Design 73:4165 ("Done · receipt sent"). Assumed door (the builder writes it):
//   timelineLines(job, timeZone, receiptSentAt) and timelineCard(job, timeZone, receiptSentAt):
//   the done line reads "Done · receipt sent" when receiptSentAt is set, else "Done"; its
//   time stays the close time. PastJobScreen passes `money.data?.receiptSentAt ?? null`.
const RECEIPT_SENT_AT = "2026-11-30T21:26:10.000Z";

/** What the screen passes from the money call: the time, or null while loading or failed. */
const receiptSentAtOf = (read: ReturnType<typeof moneyRead>) => read.data?.receiptSentAt ?? null;

describe("Past job Timeline card receipt sent (B319)", () => {
  it('Given a done job whose money answer has `receiptSentAt`, when Past job shows, then the close line reads "Done · receipt sent" with the close time', () => {
    const detail = job({ leadSource: "google", timeline: fullTimeline });
    const read = moneyRead(money({ receiptSentAt: RECEIPT_SENT_AT }));

    const lines = timelineLines(detail, ZONE, receiptSentAtOf(read));
    const card = timelineCard(detail, ZONE, receiptSentAtOf(read));

    expect(lines.at(-1)).toEqual({ label: "Done · receipt sent", time: "3:25 PM" });
    expect(card.lines.at(-1)).toEqual({ label: "Done · receipt sent", time: "3:25 PM" });
  });

  it('Given `receiptSentAt` is null, when Past job shows, then the close line reads "Done"', () => {
    const detail = job({ leadSource: "google", timeline: fullTimeline });
    const read = moneyRead(money({ receiptSentAt: null }));

    const lines = timelineLines(detail, ZONE, receiptSentAtOf(read));

    expect(lines.at(-1)).toEqual({ label: "Done", time: "3:25 PM" });
  });

  it('Given the money call is loading or failed, when Past job shows, then the close line reads "Done" and the other lines are as before', () => {
    const detail = job({ leadSource: "google", timeline: fullTimeline });
    const before = timelineLines(detail, ZONE);
    const loading = moneyRead(undefined, { isPending: true });
    const failed = moneyRead(undefined, { isError: true });

    const whileLoading = timelineLines(detail, ZONE, receiptSentAtOf(loading));
    const whenFailed = timelineLines(detail, ZONE, receiptSentAtOf(failed));

    for (const lines of [whileLoading, whenFailed]) {
      expect(lines).toEqual(before);
      expect(lines.at(-1)).toEqual({ label: "Done", time: "3:25 PM" });
    }
  });

  it("Given `receiptSentAt` is set, when Past job shows, then only the close line changes (created, accepted, on the way, arrived read as before)", () => {
    const detail = job({ leadSource: "google", timeline: fullTimeline });
    const without = timelineLines(detail, ZONE, null);

    const withReceipt = timelineLines(detail, ZONE, RECEIPT_SENT_AT);

    expect(withReceipt.slice(0, -1)).toEqual(without.slice(0, -1));
    expect(labels(withReceipt)).toEqual([
      "Created by Avi · Google",
      "Accepted by Dani",
      "On the way",
      "Arrived",
      "Done · receipt sent",
    ]);
    expect(withReceipt.map((line) => line.time)).toEqual(without.map((line) => line.time));
  });
});

// Spec: agent-os/specs/2026-12-26-0810-receipt-email-waits (B692), "Phone: Past job". The marks come with the
// job itself: timelineLines(job, timeZone, receiptSentAt) keeps its door.
describe("Past job Timeline card receipt email waits (B692)", () => {
  const WAITS_UNTIL = "2026-12-01T00:01:00.000Z";
  const FAILED_AT = "2026-11-30T21:26:00.000Z";
  const closeLine = (parts: Partial<JobDetail>, receiptSentAt: string | null = null) =>
    timelineLines(job({ timeline: fullTimeline, ...parts }), ZONE, receiptSentAt).at(-1);

  it('Given a waiting receipt, then the close line says "Done · receipt email is waiting"', () => {
    const detail = job({ timeline: fullTimeline, receiptWaitsUntil: WAITS_UNTIL });

    const lines = timelineLines(detail, ZONE, null);

    expect(lines.at(-1)).toEqual({ label: "Done · receipt email is waiting", time: "3:25 PM" });
    expect(lines.slice(0, -1)).toEqual(
      timelineLines(job({ timeline: fullTimeline }), ZONE, null).slice(0, -1),
    );
  });

  it('Given a failed receipt, then it says "Done · receipt email didn\'t go out"', () => {
    const failed = closeLine({ receiptFailedAt: FAILED_AT, receiptWaitsUntil: null });
    // shape.md: failed wins over waiting.
    const both = closeLine({ receiptFailedAt: FAILED_AT, receiptWaitsUntil: WAITS_UNTIL });

    expect(failed?.label).toBe("Done · receipt email didn't go out");
    expect(both?.label).toBe("Done · receipt email didn't go out");
  });

  it('Given a receipt that went out, then it says "Done · receipt sent" also when an older copy of the job still has a mark', () => {
    const marks = [{ receiptWaitsUntil: WAITS_UNTIL }, { receiptFailedAt: FAILED_AT }];

    const sent = marks.map((mark) => closeLine(mark, RECEIPT_SENT_AT)?.label);
    const notSent = marks.map((mark) => closeLine(mark)?.label);

    expect(sent).toEqual(["Done · receipt sent", "Done · receipt sent"]);
    // The control: the same marks show while it is not sent.
    expect(notSent).toEqual([
      "Done · receipt email is waiting",
      "Done · receipt email didn't go out",
    ]);
  });

  it("Given fields that are missing, then the close line reads as before", () => {
    const missing = closeLine({});
    const empty = closeLine({ receiptWaitsUntil: null, receiptFailedAt: null });
    const review = closeLine({ reviewRequestWaitsUntil: WAITS_UNTIL });
    const marked = closeLine({ receiptWaitsUntil: WAITS_UNTIL });

    // The phone has no place for the review request (shape.md).
    for (const line of [missing, empty, review]) {
      expect(line).toEqual({ label: "Done", time: "3:25 PM" });
    }
    expect(marked?.label).not.toBe("Done");
  });
});
