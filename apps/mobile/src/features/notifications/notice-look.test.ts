// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Me and settings on the phone", B935): the notices by time.
import { describe, expect, it } from "vitest";
import type { InboxRow } from "./inbox";
import { noticeParts, noticeRow } from "./notice-look";

const NOW = new Date(2026, 11, 29, 14, 0);
const row = (id: string, at: Date, parts: Partial<InboxRow> = {}): InboxRow =>
  ({
    id,
    title: "Job #1042 closed · $300.00",
    subtitle: "Lockout · Bright Home",
    time: "1:55 PM",
    unread: false,
    notification: { category: "job_closed", createdAt: at.toISOString() },
    ...parts,
  }) as InboxRow;

describe("the notices", () => {
  it("Given notices of three times, then each time is a card of its own with its title over the first", () => {
    const parts = noticeParts(
      [
        row("a", new Date(2026, 11, 29, 13, 55)),
        row("b", new Date(2026, 11, 29, 9, 0)),
        row("c", new Date(2026, 11, 29, 8, 0)),
        row("d", new Date(2026, 11, 20, 8, 0)),
      ],
      NOW,
    );

    expect(parts.map(({ title, isFirst, isLast }) => [title, isFirst, isLast])).toEqual([
      ["Now", true, true],
      ["Today", true, false],
      [undefined, false, true],
      ["Earlier", true, true],
    ]);
  });

  it("Given a notice of yesterday, then the day is not said twice", () => {
    const one = row("a", new Date(2026, 11, 28, 9, 0), { time: "Yesterday", unread: true });

    expect(noticeRow(one, "yesterday")).toMatchObject({
      title: "Job #1042 closed, $300.00",
      line: "Lockout, Bright Home",
      iconColor: "done",
      news: { isNew: true },
    });
  });
});
