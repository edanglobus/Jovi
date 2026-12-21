// Spec: agent-os/specs/2026-12-21-0026-web-past-members-erase (B305, Web: Past members section).
// Design: design/web/new-job-type-share-big-exports-and-past-members-web (254:13008). The row's
// words in plain .ts, tested in node.
// Assumed shape of `past-members.ts`:
// - pastMemberRow(member: PastMember, timeZone: string) -> PastMemberRow
//   PastMemberRow = { key, name, phone, leftOn, stays, erased } where name is the name, the phone
//   ("(347) 555-0188") for a nameless person or "Removed person" once erased; phone is the line
//   under the name, null when it would repeat the name or the person is erased; leftOn reads
//   "Left on their own, Dec 3" in the business time zone; stays reads "38 jobs", "1 job" or
//   "9 jobs · erased Nov 1"; erased is true when erasedAt is set (no Erase data button)
import type { PastMember } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { pastMemberRow } from "./past-members";

const JORDAN = "0193b6a0-7c00-7000-8000-0000000000d0";
const ZONE = "America/Chicago";

const pastMember = (parts: Partial<PastMember> = {}): PastMember => ({
  userId: JORDAN,
  name: "Jordan Hayes",
  phone: "+13475550188",
  // 9 PM on Dec 3 in Chicago, already Dec 4 in UTC: the business zone decides the day.
  leftAt: "2026-12-04T03:00:00.000Z",
  jobs: 38,
  erasedAt: null,
  ...parts,
});

describe("past member row", () => {
  it('Given Jordan left on Dec 3 holding 38 jobs, when his row shows, then it reads "Jordan Hayes", his phone, "Left on their own, Dec 3", "38 jobs" and an "Erase data" button', () => {
    const row = pastMemberRow(pastMember(), ZONE);

    expect(row).toEqual({
      key: JORDAN,
      name: "Jordan Hayes",
      phone: "(347) 555-0188",
      leftOn: "Left on their own, Dec 3",
      stays: "38 jobs",
      erased: false,
    });
  });

  it('Given a past member with 1 job, when the row shows, then it reads "1 job"', () => {
    const row = pastMemberRow(pastMember({ jobs: 1 }), ZONE);

    expect(row.stays).toBe("1 job");
  });

  it("Given a past member with no name, when the row shows, then the phone shows once in the name's place", () => {
    const row = pastMemberRow(pastMember({ name: null }), ZONE);

    expect(row.name).toBe("(347) 555-0188");
    expect(row.phone).toBeNull();
  });

  it('Given a past member erased on Nov 1 holding 9 jobs, when the row shows, then it reads "Removed person", no phone, "9 jobs · erased Nov 1", "Erased" and no button', () => {
    const row = pastMemberRow(
      pastMember({
        name: null,
        phone: null,
        jobs: 9,
        // 8 PM on Nov 1 in Chicago, Nov 2 in UTC.
        erasedAt: "2026-11-02T01:00:00.000Z",
      }),
      ZONE,
    );

    expect(row.name).toBe("Removed person");
    expect(row.phone).toBeNull();
    expect(row.stays).toBe("9 jobs · erased Nov 1");
    expect(row.erased).toBe(true);
  });
});
