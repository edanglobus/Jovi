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
import { type ApiClient, type ClosePhoto, getJobClosePhoto, type JobDetail } from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import {
  clampZoom,
  closePhotoCard,
  closePhotoQuery,
  fullSizeView,
  pastJobHeader,
  pastJobState,
  pastJobStateCard,
  photoViewer,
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
  it('Given a done job closed Nov 30 by Dani, when Past job shows, then the header reads "Nov 30 · closed by Dani", the title "AC service call #1042" and the read-only note shows', () => {
    const detail = job();

    const header = pastJobHeader(detail, ZONE);

    expect(header).toEqual({
      closedLine: "Nov 30 · closed by Dani",
      title: "AC service call #1042",
      note: "Read-only. Closed jobs can't be edited; ask the owner to reopen.",
    });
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
  it('Given a close photo taken at 15:18 in the business zone by Dani, when Past job shows, then the card reads "Close photo", "Taken by Dani at close · 3:18 PM" and "Tap to see it full size"', () => {
    const answer = photo();

    const card = closePhotoCard(ready(answer), ZONE);

    expect(card).toEqual({
      kind: "photo",
      title: "Close photo",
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
