// Spec: agent-os/specs/2026-12-18-2000-web-job-detail (Web job drawer). The drawer's timeline
// lines and custom field values in node.
import type { JobDetail } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { customFieldText, timelineLines } from "./detail";

const CHICAGO = "America/Chicago";

const detail = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  number: 1043,
  businessId: "0193b6a0-7c00-7000-8000-00000000000a",
  status: "accepted",
  urgent: false,
  scheduledAt: null,
  createdAt: "2026-12-18T20:36:00.000Z",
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
  timeline: [],
  openOffers: [],
  declinedTechIds: [],
  customFieldList: [],
  givenBack: null,
  ...parts,
});

describe("job drawer timeline", () => {
  it('Given a created event with lead source Google by Avi, when the timeline shows, then it reads "Created by Avi" (B374: Details names the source) with its time in the business zone', () => {
    const lines = timelineLines(
      detail({
        leadSource: "google",
        timeline: [
          { fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-12-18T20:36:00.000Z" },
        ],
      }),
      CHICAGO,
    );

    expect(lines.map(({ text, time }) => ({ text, time }))).toEqual([
      { text: "Created by Avi", time: "Dec 18, 2:36 PM" },
    ]);
  });

  it('Given a later change by Dani to Accepted, when the timeline shows, then it reads "Accepted · Dani"; with no name it reads "Accepted"', () => {
    const lines = timelineLines(
      detail({
        timeline: [
          { fromStatus: null, toStatus: "new", byName: null, at: "2026-12-18T20:36:00.000Z" },
          {
            fromStatus: "offered",
            toStatus: "accepted",
            byName: "Dani",
            at: "2026-12-18T20:40:00.000Z",
          },
          {
            fromStatus: "accepted",
            toStatus: "on_the_way",
            byName: null,
            at: "2026-12-18T20:45:00.000Z",
          },
        ],
      }),
      CHICAGO,
    );

    expect(lines.map((line) => line.text)).toEqual(["Created", "Accepted · Dani", "On the way"]);
  });

  it('Given a change back to New from a later status, when the timeline shows, then it reads "Needs a tech again" and who did it ("Needs a tech again · Avi")', () => {
    const lines = timelineLines(
      detail({
        timeline: [
          {
            fromStatus: "accepted",
            toStatus: "new",
            byName: "Avi",
            at: "2026-12-18T21:00:00.000Z",
          },
        ],
      }),
      CHICAGO,
    );

    expect(lines[0]?.text).toBe("Needs a tech again · Avi");
  });
});

// Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481)
describe("job history words", () => {
  it('Given a job that lost its tech and is done, when its history shows, then it says "Needs a tech again" and "Done"', () => {
    const at = (minute: number) => `2026-12-18T21:0${minute}:00.000Z`;
    const job = detail({
      status: "done",
      timeline: [
        { fromStatus: "accepted", toStatus: "new", byName: null, at: at(0) },
        { fromStatus: "arrived", toStatus: "done", byName: null, at: at(5) },
      ],
    });

    const words = timelineLines(job, CHICAGO).map((line) => line.text);

    expect(words).toEqual(["Needs a tech again", "Done"]);
  });

  it("Given a job that was offered before a tech took it, when its history shows, then that line still says Offered", () => {
    const job = detail({
      status: "accepted",
      timeline: [
        { fromStatus: "new", toStatus: "offered", byName: null, at: "2026-12-18T21:00:00.000Z" },
        {
          fromStatus: "offered",
          toStatus: "accepted",
          byName: null,
          at: "2026-12-18T21:05:00.000Z",
        },
      ],
    });

    expect(timelineLines(job, CHICAGO).map((line) => line.text)).toEqual(["Offered", "Accepted"]);
  });
});

// Spec: agent-os/specs/2026-12-22-2003-job-drawer-custom-fields (B370, Custom fields)
describe("job drawer custom field value", () => {
  it('Given a yes/no field, when the drawer shows, then true reads "Yes" and false reads "No"', () => {
    expect(customFieldText(true)).toBe("Yes");
    expect(customFieldText(false)).toBe("No");
  });

  it('Given a number field, when the drawer shows, then it reads as plain digits: 2008 is "2008"', () => {
    expect(customFieldText(2008)).toBe("2008");
    expect(customFieldText(0)).toBe("0");
  });
});
