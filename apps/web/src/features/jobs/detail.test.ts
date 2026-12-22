// Spec: agent-os/specs/2026-12-18-2000-web-job-detail (Web job drawer). The drawer's timeline
// and contact lines in node.
import type { JobDetail } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { contactLine, timelineLines } from "./detail";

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
  it('Given a created event with lead source Google by Avi, when the timeline shows, then it reads "Created by Avi · source Google" with its time in the business zone', () => {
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
      { text: "Created by Avi · source Google", time: "Dec 18, 2:36 PM" },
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

  it('Given a change back to New from a later status, when the timeline shows, then it reads "Back to Unassigned" and who did it ("Back to Unassigned · Avi")', () => {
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

    expect(lines[0]?.text).toBe("Back to Unassigned · Avi");
  });
});

describe("job drawer contact", () => {
  it("Given a customer with name and phone, when the Customer card shows, then it reads name · phone; with no name, the phone only", () => {
    expect(contactLine({ name: "John Reed", phone: "+13475550190" })).toBe(
      "John Reed · (347) 555-0190",
    );
    expect(contactLine({ name: null, phone: "+13475550190" })).toBe("(347) 555-0190");
  });
});
