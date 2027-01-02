// Spec: agent-os/specs/2026-12-28-1400-servlex-look ("Me and settings on the phone", B935): the notices by time.
import { describe, expect, it } from "vitest";
import type { InboxRow } from "./inbox";
import { noticeParts, noticeRow } from "./notice-look";

const NOW = new Date(2026, 11, 29, 14, 0);
const row = (id: string, at: Date, parts: Partial<InboxRow> = {}): InboxRow =>
  ({
    id,
    title: "Job #1042 closed, $300.00",
    subtitle: "Lockout, Bright Home",
    time: "1:55 PM",
    unread: false,
    notification: { category: "job_closed", createdAt: at.toISOString() },
    ...parts,
  }) as InboxRow;

describe("the notices", () => {
  it("Given notices of two days, then each is a card of its own with its title over the first", () => {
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
      ["Today", true, false],
      [undefined, false, false],
      [undefined, false, true],
      ["Earlier", true, true],
    ]);
  });

  it("Given a job that still has no tech and two log ins, then Needs you is first and the log ins are one row at the end", () => {
    const at = new Date(2026, 11, 29, 9, 0);
    const told = (category: string, jobId: string | null = null) => ({
      notification: { category, jobId, createdAt: at.toISOString() } as InboxRow["notification"],
    });
    const parts = noticeParts(
      [
        row("l1", at, { ...told("new_device_login"), time: "1:55 PM" }),
        row("l2", at, { ...told("new_device_login"), unread: true }),
        row("a", at, told("job_closed")),
        row("b", at, told("job_handed_back", "j1")),
      ],
      NOW,
      ["j1"],
    );

    expect(parts.map(({ title, row: one }) => [title, one.id])).toEqual([
      ["Needs you", "b"],
      ["Today", "a"],
      ["Your account", "l1"],
    ]);
    const logins = parts[2]?.row as InboxRow;
    expect(logins.logins).toEqual(["l2"]);
    expect(noticeRow(logins, "account")).toMatchObject({
      title: "2 new log ins",
      line: "The last one: 1:55 PM. Not you?",
      news: { isNew: true },
    });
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

  // Spec: agent-os/specs/2027-01-02-0800-built-app-review (B1016)
  it("Given a notice of today, then when it came stands at the end; beside Assign it is in the line", () => {
    const one = row("a", new Date(2026, 11, 29, 13, 55));

    expect(noticeRow(one, "today")).toMatchObject({
      line: "Lockout, Bright Home",
      when: "1:55 PM",
    });
    expect(noticeRow(one, "needsYou").line).toBe("Lockout, Bright Home, 1:55 PM");
    expect(noticeRow(one, "needsYou")).not.toHaveProperty("when");
  });
});
