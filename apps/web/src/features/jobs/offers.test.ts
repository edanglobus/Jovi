// Spec: agent-os/specs/2026-12-18-1932-web-job-drawer-extras (Web banner and Resend, Web timeline
// offer words). Design: design/web/jobs-and-customers (jobs table, details open, 71:1934).
// The drawer's offer words in plain .ts, tested in node. Dates: 2026-12-18 in America/Chicago.
// Assumed shape of `offers.ts`:
// - offerBanner(job, now, canAssign) -> { title, body, resend } | null (null unless offered)
// - offeredToText(openOffers) -> "Offered to Dani, Mike, Carlos +2"
// - resendOutcome(code | null) -> { message, tryAgain, readAgain } (null = no answer came)
// and `detail.ts`'s timelineLines(job, timeZone) gives each line an optional `muted` (grey).
import type { JobDetail, JobOpenOffer } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { timelineLines } from "./detail";
import { offerBanner, offeredToText, resendOutcome } from "./offers";

const CHICAGO = "America/Chicago";
const NOW = new Date("2026-12-18T20:40:00.000Z");

const offer = (techName: string | null, sentAt: string, n: number): JobOpenOffer => ({
  techId: `0193b6a0-7c00-7000-8000-0000000000a${n}`,
  techName,
  sentAt,
});

const threeOffers = [
  offer("Dani", "2026-12-18T20:30:00.000Z", 1),
  offer("Mike", "2026-12-18T20:34:00.000Z", 2),
  offer("Carlos", "2026-12-18T20:36:00.000Z", 3),
];

const detail = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  number: 1043,
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  status: "offered",
  urgent: false,
  scheduledAt: null,
  createdAt: "2026-12-18T20:29:00.000Z",
  leadSource: null,
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  durationMinutes: 60,
  jobType: {
    name: "Water heater repair",
    icon: "wrench",
    priceMinCents: null,
    priceMaxCents: null,
    durationMinutes: 60,
  },
  techId: null,
  techName: null,
  quotedPriceCents: null,
  jobPercent: null,
  customer: null,
  timeline: [
    { fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-12-18T20:29:00.000Z" },
    { fromStatus: "new", toStatus: "offered", byName: "Avi", at: "2026-12-18T20:30:00.000Z" },
  ],
  openOffers: threeOffers,
  declinedTechIds: [],
  customFieldList: [],
  givenBack: null,
  ...parts,
});

describe("job drawer offer banner (B255)", () => {
  it('Given an offered job with 3 open offers, the newest sent 4 minutes ago, when the drawer shows, then the banner reads "No tech has accepted yet" and "Offered to 3 techs 4 min ago."', () => {
    const job = detail();

    const banner = offerBanner(job, NOW, true);

    expect(banner).toMatchObject({
      title: "No tech has accepted yet",
      body: "Offered to 3 techs 4 min ago.",
    });
  });

  it('Given one open offer sent 30 seconds ago, when the banner shows, then it reads "Offered to 1 tech just now."', () => {
    const job = detail({ openOffers: [offer("Dani", "2026-12-18T20:39:30.000Z", 1)] });

    const banner = offerBanner(job, NOW, true);

    expect(banner?.body).toBe("Offered to 1 tech just now.");
  });

  it('Given an offered job with no open offer left, when the banner shows, then it reads "No offer is waiting for an answer."', () => {
    const job = detail({ openOffers: [] });

    const banner = offerBanner(job, NOW, true);

    expect(banner).toMatchObject({
      title: "No tech has accepted yet",
      body: "No offer is waiting for an answer.",
    });
  });

  it("Given a job that is not offered, when the drawer shows, then no banner shows", () => {
    const jobs = (["new", "accepted", "done", "canceled"] as const).map((status) =>
      detail({ status, openOffers: [] }),
    );

    const banners = jobs.map((job) => offerBanner(job, NOW, true));

    expect(banners).toEqual([null, null, null, null]);
  });

  it("Given an owner without job.assign, when the banner shows, then Resend does not show", () => {
    const job = detail();

    const without = offerBanner(job, NOW, false);
    const withAssign = offerBanner(job, NOW, true);

    expect(without?.resend).toBe(false);
    expect(withAssign?.resend).toBe(true);
  });
});

describe("job drawer resend outcome (B255)", () => {
  it('Given Resend is pressed, when the API answers 409 no_techs, then the banner says "No one else can take it right now"', () => {
    const outcome = resendOutcome("no_techs");

    expect(outcome).toMatchObject({
      message: "No one else can take it right now",
      tryAgain: false,
      readAgain: false,
    });
  });

  it('Given Resend is pressed, when the API answers 409 job_not_open, then the banner says "This job was already taken" and the detail reads again', () => {
    const outcome = resendOutcome("job_not_open");

    expect(outcome).toMatchObject({ message: "This job was already taken", readAgain: true });
  });

  it('Given Resend is pressed, when no answer comes, then "Couldn\'t resend" shows with Try again', () => {
    const outcome = resendOutcome(null);

    expect(outcome).toMatchObject({ message: "Couldn't resend", tryAgain: true });
  });
});

describe("job drawer timeline offer words (B255)", () => {
  it('Given an offered job with open offers to Dani, Mike and Carlos, when the timeline shows, then the newest offered line reads "Offered to Dani, Mike, Carlos" and a last grey line reads "Waiting for accept" with "—"', () => {
    const job = detail();

    const lines = timelineLines(job, CHICAGO);

    expect(lines.map(({ text, time }) => ({ text, time }))).toEqual([
      { text: "Created by Avi", time: "Dec 18, 2:29 PM" },
      { text: "Offered to Dani, Mike, Carlos", time: "Dec 18, 2:30 PM" },
      { text: "Waiting for accept", time: "—" },
    ]);
    expect(lines.at(-1)?.muted).toBe(true);
    expect(lines.slice(0, -1).some((one) => one.muted)).toBe(false);
  });

  it('Given five open offers, when the timeline shows, then the offered line reads "Offered to Dani, Mike, Carlos +2"', () => {
    const five = [
      ...threeOffers,
      offer("Sara", "2026-12-18T20:37:00.000Z", 4),
      offer("Naomi", "2026-12-18T20:38:00.000Z", 5),
    ];

    const words = offeredToText(five);
    const line = timelineLines(detail({ openOffers: five }), CHICAGO)[1]?.text;

    expect(words).toBe("Offered to Dani, Mike, Carlos +2");
    expect(line).toBe("Offered to Dani, Mike, Carlos +2");
  });

  it("Given an open offer whose tech has no name now, when the offered line shows, then that name is left out", () => {
    const offers = [threeOffers[0] as JobOpenOffer, offer(null, "2026-12-18T20:31:00.000Z", 6)];

    const words = offeredToText(offers);

    expect(words).toBe("Offered to Dani");
  });

  it('Given an accepted job, when the timeline shows, then the offered line keeps the B157 words and no "Waiting for accept" line shows', () => {
    const job = detail({
      status: "accepted",
      techId: "0193b6a0-7c00-7000-8000-0000000000a1",
      techName: "Dani",
      openOffers: [],
      timeline: [
        ...detail().timeline,
        {
          fromStatus: "offered",
          toStatus: "accepted",
          byName: "Dani",
          at: "2026-12-18T20:40:00.000Z",
        },
      ],
    });

    const lines = timelineLines(job, CHICAGO).map((one) => one.text);

    expect(lines).toEqual(["Created by Avi", "Offered · Avi", "Accepted · Dani"]);
  });
});
