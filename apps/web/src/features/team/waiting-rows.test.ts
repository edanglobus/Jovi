// Spec: agent-os/specs/2026-12-24-0731-web-invite-rules (B554), Pins: the days left and "expired" of a
// waiting row, at the edges. The page itself is in waiting-invites.dom.test.tsx.
import type { PendingInvite } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { waitingRows } from "./team";

const SENT_AT = "2026-12-22T20:10:00.000Z";
const ENDS_AT = "2026-12-29T20:10:00.000Z";
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const invite = (parts: Partial<PendingInvite> = {}): PendingInvite => ({
  id: "0193b6a0-7c00-7000-8000-0000000000e1",
  name: "Tom Nguyen",
  phone: null,
  email: "tom@example.com",
  channel: "email",
  techPercent: 35,
  sentAt: SENT_AT,
  expiresAt: ENDS_AT,
  expired: false,
  ...parts,
});

/** What the row says when the clock is this far from a moment. */
function rowAt(from: string, ms: number, parts: Partial<PendingInvite> = {}) {
  const [row] = waitingRows([invite(parts)], new Date(Date.parse(from) + ms));
  return { sentBy: row?.sentBy, daysLeft: row?.daysLeft };
}

describe("a waiting row", () => {
  it('Given an invite made this minute, also by a clock that is a minute behind, then its row reads "7 days left", never 8; given less than a day left, "1 day left"', () => {
    const fresh = [0, 59 * SECOND, -MINUTE].map((ms) => rowAt(SENT_AT, ms).daysLeft);
    const last = [-23 * HOUR, -30 * SECOND].map((ms) => rowAt(ENDS_AT, ms).daysLeft);

    expect(fresh).toEqual(["7 days left", "7 days left", "7 days left"]);
    expect(last).toEqual(["1 day left", "1 day left"]);
  });

  it('Given the API says expired, or the clock is at the end of the link, then the row reads "Email, expired" with no days; one second before the end it is not expired', () => {
    const byApi = rowAt(SENT_AT, 0, { expired: true });
    const atEnd = rowAt(ENDS_AT, 0);
    const before = rowAt(ENDS_AT, -SECOND);

    expect(byApi).toEqual({ sentBy: "Email, expired", daysLeft: null });
    expect(atEnd).toEqual({ sentBy: "Email, expired", daysLeft: null });
    expect(before).toEqual({ sentBy: "Email", daysLeft: "1 day left" });
  });
});
