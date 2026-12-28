// Spec: agent-os/specs/2026-12-14-2140-notification-center (Inbox)
import type { BusinessActions, ListedNotification } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { t } from "../../i18n";
import { inboxRows, inboxState, nextCursor, tapAction } from "./inbox";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const NOW = new Date("2026-12-14T15:00:00.000Z");
const ZONE = "UTC";

function note(over: Partial<ListedNotification> = {}): ListedNotification {
  return {
    id: "0193b6a0-7c00-7000-8000-0000000000d1",
    businessId: A,
    category: "job_offer",
    jobId: JOB,
    createdAt: "2026-12-14T10:00:00.000Z",
    readAt: null,
    businessName: "Key Pro",
    jobTitle: "Lockout",
    jobNumber: null,
    amountCents: null,
    exportId: null,
    addedJob: null,
    ...over,
  };
}

describe("inboxRows", () => {
  it("Given notifications from the API, when the inbox shows them, then they keep the API's order (newest first) across all businesses", () => {
    const list = [
      note({ id: "n-3", businessId: B }),
      note({ id: "n-2", businessId: A }),
      note({ id: "n-1", businessId: B }),
    ];

    const { rows } = inboxRows(list, NOW, ZONE);

    expect(rows.map((r) => r.id)).toEqual(["n-3", "n-2", "n-1"]);
    expect(rows.map((r) => r.businessId)).toEqual([B, A, B]);
  });

  it("Given unread and read notifications, when the inbox shows them, then unread rows are marked unread and the count says how many are unread", () => {
    const list = [
      note({ id: "n-1" }),
      note({ id: "n-2", readAt: "2026-12-14T11:00:00.000Z" }),
      note({ id: "n-3" }),
    ];

    const { rows, unreadCount } = inboxRows(list, NOW, ZONE);

    expect(rows.map((r) => r.unread)).toEqual([true, false, true]);
    expect(unreadCount).toBe(2);
  });

  // Spec: agent-os/specs/2026-12-27-2000-little-things (B5, B6)
  it("Given what a tech did, when its row is made, then the title names them and the line says which job, at the business's time; a closed one ends with what was paid", () => {
    const job = {
      area: "Austin",
      scheduledAt: "2026-12-28T21:00:00.000Z",
      urgent: false,
      techFirstName: "Dana",
    };
    const taken = note({ category: "job_taken", jobTitle: "Rekey", job });
    const closed = {
      ...taken,
      category: "job_closed",
      jobNumber: 1042,
      amountCents: 22000,
    } as const;

    const { rows } = inboxRows([taken, note(closed)], NOW, ZONE, new Map(), false, {
      [A]: "America/New_York",
    });

    expect(rows.map(({ title, subtitle }) => [title, subtitle])).toEqual([
      ["Dana took the job", "Rekey · Austin · Dec 28, 4:00 PM"],
      ["Dana finished a job", "Rekey · Austin · $220.00"],
    ]);
  });

  it("Given a notification with a job title, when its row is made, then the title says what happened and the line under it the job", () => {
    const { rows } = inboxRows([note({ jobTitle: "Lockout" })], NOW, ZONE);

    expect(rows[0]).toMatchObject({ title: "You have a new job offer", subtitle: "Lockout" });
  });

  // B218 (spec 2026-12-18-1600-job-closed-notice): the amount only for people with money rights.
  it('Given a `job_closed` row with a number and an amount, when the inbox builds rows, then the title is "Job #1042 closed · $185.00"', () => {
    const closed = note({ category: "job_closed", jobNumber: 1042, amountCents: 18500 });

    const { rows } = inboxRows([closed], NOW, ZONE);

    expect(rows[0]?.title).toBe("Job #1042 closed · $185.00");
  });

  // Spec: agent-os/specs/2026-12-26-0900-tax-on-top/b721.md: the title says what the customer paid.
  it("R23. Given a closed notice with tax, when the inbox builds rows, then it shows amount + tax; without `taxCents` (an older API) the amount alone", () => {
    const closed = note({ category: "job_closed", jobNumber: 1042, amountCents: 10000 });
    const list = [{ ...closed, taxCents: 825 }, { ...closed, taxCents: 0 }, closed];

    const { rows } = inboxRows(list, NOW, ZONE);

    expect(rows.map((row) => row.title)).toEqual([
      "Job #1042 closed · $108.25",
      "Job #1042 closed · $100.00",
      "Job #1042 closed · $100.00",
    ]);
  });

  it('Given a `job_closed` row with a number and no amount, when the inbox builds rows, then the title is "Job #1042 closed"', () => {
    const closed = note({ category: "job_closed", jobNumber: 1042, amountCents: null });

    const { rows } = inboxRows([closed], NOW, ZONE);

    expect(rows[0]?.title).toBe("Job #1042 closed");
  });

  it('Given a `job_closed` row with no number, when the inbox builds rows, then the title is "A job is done"', () => {
    const closed = note({ category: "job_closed", jobTitle: null, jobNumber: null });

    const { rows } = inboxRows([closed], NOW, ZONE);

    expect(rows[0]?.title).toBe("A job is done");
  });

  it("Given a notification with no job title, when its row is made, then the title is the category words only", () => {
    const { rows } = inboxRows([note({ jobTitle: null })], NOW, ZONE);

    expect(rows[0]?.title).toBe(t("notifications.says.job_offer"));
  });

  it("Given any notification, when its row is made, then a person in several businesses reads which one it is from; in one, it isn't said", () => {
    const list = [
      note({ businessName: "Key Pro" }),
      note({ businessName: "Bob Locks", jobTitle: null }),
    ];

    const several = inboxRows(list, NOW, ZONE, new Map(), true).rows;
    const one = inboxRows(list, NOW, ZONE).rows;

    expect(several.map((r) => r.subtitle)).toEqual(["Lockout · Key Pro", "Bob Locks"]);
    expect(one.map((r) => r.subtitle)).toEqual(["Lockout", ""]);
  });

  it("Given a notification of each category, when its row is made, then its title is the category's words", () => {
    const categories = [
      "job_offer",
      "job_reminder",
      "job_changed",
      "week_closed",
      "job_taken",
      "job_not_taken",
      "job_closed",
      "job_stuck",
      "job_added",
      "invoice_email_failed",
      "estimate_email_failed",
      "evening_summary",
    ] as const;

    const { rows } = inboxRows(
      categories.map((category, i) => note({ id: `n-${i}`, category, jobTitle: null })),
      NOW,
      ZONE,
    );

    expect(rows.map((r) => r.title)).toEqual(categories.map((c) => t(`notifications.says.${c}`)));
  });

  // B435. Spec: agent-os/specs/2026-12-23-0032-tech-adds-job (the row's own words: B438)
  it("Given a job_added notification, when its row is made, then its title says a tech added a job", () => {
    const { rows } = inboxRows([note({ category: "job_added", jobTitle: null })], NOW, ZONE);

    expect(rows[0]?.title).toBe("A tech added a job");
  });

  // B451. Spec: agent-os/specs/2026-12-23-0321-invoice-email-failed
  it('Given an `invoice_email_failed` notice, when the phone inbox shows it, then its title says "An invoice didn\'t reach the customer" and a tap opens the job', () => {
    const failed = note({ category: "invoice_email_failed", businessId: B, jobTitle: "Rekey" });

    const { rows } = inboxRows([failed], NOW, ZONE);
    const action = tapAction(failed);

    expect(rows[0]).toMatchObject({
      title: "An invoice didn't reach the customer",
      subtitle: "Rekey",
    });
    expect(action).toEqual({
      markRead: true,
      open: { pathname: "/owner-job/[jobId]", params: { jobId: JOB, businessId: B } },
    });
  });

  // B532. Spec: agent-os/specs/2026-12-23-2155-estimate-email-failed
  it("Given an `estimate_email_failed` notice, when it shows on the phone, then it says \"An estimate didn't reach the customer\" and a tap opens the owner's job", () => {
    const failed = note({ category: "estimate_email_failed", businessId: B, jobTitle: "Rekey" });

    const { rows } = inboxRows([failed], NOW, ZONE);
    const action = tapAction(failed);

    expect(rows[0]).toMatchObject({
      title: "An estimate didn't reach the customer",
      subtitle: "Rekey",
    });
    expect(action).toEqual({
      markRead: true,
      open: { pathname: "/owner-job/[jobId]", params: { jobId: JOB, businessId: B } },
    });
  });

  it('Given notifications from today, yesterday and earlier, when their time is shown, then today shows the time, yesterday says "Yesterday" and older shows the date', () => {
    const { rows } = inboxRows(
      [
        note({ id: "n-1", createdAt: "2026-12-14T09:05:00.000Z" }),
        note({ id: "n-2", createdAt: "2026-12-13T20:00:00.000Z" }),
        note({ id: "n-3", createdAt: "2026-12-01T08:00:00.000Z" }),
      ],
      NOW,
      ZONE,
    );

    expect(rows[0]?.time).toBe("9:05 AM");
    expect(rows[1]?.time).toBe("Yesterday");
    expect(rows[2]?.time).toBe("Dec 1, 2026");
  });
});

describe("nextCursor", () => {
  it("Given a page with a cursor, when the person reaches the end of the list, then the next page is asked with that cursor; no cursor asks no more", () => {
    expect(nextCursor({ items: [], nextCursor: "abc" })).toBe("abc");
    expect(nextCursor({ items: [], nextCursor: null })).toBeNull();
  });
});

describe("tapAction", () => {
  it("Given an unread notification, when the person taps it, then it is marked read", () => {
    expect(tapAction(note()).markRead).toBe(true);
  });

  it("Given a read notification, when the person taps it, then no second mark is sent", () => {
    expect(tapAction(note({ readAt: "2026-12-14T11:00:00.000Z" })).markRead).toBe(false);
  });

  it("Given a job_offer with a job, when the person taps it, then the offer screen of that job and business opens", () => {
    const { open } = tapAction(note({ category: "job_offer", businessId: B }));

    expect(open).toEqual({ pathname: "/offer/[jobId]", params: { jobId: JOB, businessId: B } });
  });

  it("Given another tech category with a job, when the person taps it, then the job screen of that job and business opens", () => {
    for (const category of ["job_reminder", "job_changed", "week_closed"] as const) {
      const { open } = tapAction(note({ category, businessId: B }));

      expect(open).toEqual({ pathname: "/job/[jobId]", params: { jobId: JOB, businessId: B } });
    }
  });

  // B584. Spec: agent-os/specs/2026-12-24-0925-owner-notices-open-job
  const OPEN_KINDS = [
    "job_taken",
    "job_not_taken",
    "job_handed_back",
    "job_stuck",
    "job_added",
  ] as const;
  const CLOSED_KINDS = ["job_closed", "fix_requested"] as const;
  const params = { jobId: JOB, businessId: B };
  const opened = (
    category: ListedNotification["category"] | "unknown",
    actions: BusinessActions = { [B]: ["job.view_all", "team.manage"] },
  ) => tapAction({ ...note({ businessId: B }), category }, actions).open;

  it.each(OPEN_KINDS)(
    "Given an owner, when a `job_taken`, `job_not_taken`, `job_handed_back`, `job_stuck` or `job_added` notice is tapped, then Owner job opens for that job and business (%s)",
    (category) => {
      expect(opened(category)).toEqual({ pathname: "/owner-job/[jobId]", params });
    },
  );

  it.each(CLOSED_KINDS)(
    "Given an owner, when a `job_closed` or `fix_requested` notice is tapped, then Past job opens for that job and business (%s)",
    (category) => {
      expect(opened(category)).toEqual({ pathname: "/past-job/[jobId]", params });
    },
  );

  // Holds before B584 too: a guard.
  it.each(["evening_summary", "unknown"] as const)(
    "Given an `evening_summary` or a notice of an unknown kind with a job, when it is tapped, then Today opens, as before (%s)",
    (category) => {
      expect(opened(category)).toBe("/today");
    },
  );

  it.each([...OPEN_KINDS, ...CLOSED_KINDS])(
    "Given someone without `job.view_all` in the notice's business, when an owner notice is tapped, then Today opens, also when they hold it in another business (%s)",
    (category) => {
      const elsewhere: BusinessActions = {
        [A]: ["job.view_all", "team.manage"],
        [B]: ["team.manage"],
      };

      expect(opened(category, elsewhere)).toBe("/today");
      expect(opened(category, {})).toBe("/today");
    },
  );

  it("Given someone with `job.view_all` but not `team.manage` there, when a `job_taken` notice is tapped, then Today opens; a `job_closed` one opens Past job", () => {
    const actions: BusinessActions = { [A]: ["team.manage"], [B]: ["job.view_all"] };

    expect(opened("job_taken", actions)).toBe("/today");
    expect(opened("job_closed", actions)).toEqual({ pathname: "/past-job/[jobId]", params });
  });

  it("Given a notification with no job, when the person taps it, then it is marked read and nothing opens", () => {
    const action = tapAction(note({ jobId: null, category: "job_reminder" }));

    expect(action).toEqual({ markRead: true, open: null });
  });
});

// B333. Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page (Notices)
describe("estimate answers (B333)", () => {
  it.each([
    ["estimate_approved", "The customer approved the estimate"],
    ["estimate_declined", "The customer declined the estimate"],
  ] as const)(
    'Given each kind on phone (%s), when its row shows, then it reads "%s" with the job, and no amount',
    (category, words) => {
      const { rows } = inboxRows([note({ category, jobTitle: "Rekey" })], NOW, ZONE);

      expect(rows[0]).toMatchObject({ title: words, subtitle: "Rekey" });
      expect(`${rows[0]?.title} ${rows[0]?.subtitle}`).not.toContain("$");
    },
  );

  it.each(["estimate_approved", "estimate_declined"] as const)(
    "Given a tap on it on the phone (%s), when the person has `job.view_all` in that business, then the owner's job screen opens, else the tech's job screen",
    (category) => {
      const n = note({ category, businessId: B });
      const params = { jobId: JOB, businessId: B };
      const cases: [string, BusinessActions, string][] = [
        ["sees all", { [B]: ["job.view_all"] }, "/owner-job/[jobId]"],
        ["owner who works", { [B]: ["job.accept", "job.view_all"] }, "/owner-job/[jobId]"],
        ["tech", { [B]: ["job.accept"] }, "/job/[jobId]"],
        ["sees all elsewhere", { [A]: ["job.view_all"], [B]: ["job.accept"] }, "/job/[jobId]"],
      ];

      const opened = cases.map(([who, actions]) => [who, tapAction(n, actions)]);

      expect(opened).toEqual(
        cases.map(([who, , pathname]) => [who, { markRead: true, open: { pathname, params } }]),
      );
    },
  );
});

// B197. Spec: agent-os/specs/2026-12-15-2200-fix-request-notices (Phone)
describe("fix request notices (B197)", () => {
  const fixRequested = "fix_requested" as ListedNotification["category"];
  const fixAnswered = "fix_answered" as ListedNotification["category"];

  it("Given a `fix_requested` row, when it shows, then it says a tech asked to check a job; a `fix_answered` row says the request has an answer", () => {
    const list = [
      note({ id: "n-1", category: fixRequested, jobTitle: "Car lockout" }),
      note({ id: "n-2", category: fixAnswered, jobTitle: null }),
    ];

    const { rows } = inboxRows(list, NOW, ZONE);

    expect(rows[0]?.title.startsWith("A tech asked you to check a job")).toBe(true);
    expect(rows[1]?.title.startsWith("Your fix request has an answer")).toBe(true);
  });

  it("Given a `fix_answered` notification with a job, when the tech taps it, then it is marked read and opens `/question-line/[jobId]` with the job and business", () => {
    const tapped = note({ category: fixAnswered, businessId: B });

    const action = tapAction(tapped);

    expect(action).toEqual({
      markRead: true,
      open: { pathname: "/question-line/[jobId]", params: { jobId: JOB, businessId: B } },
    });
  });

  it("Given a `fix_requested` notification, when the owner taps it, then it is marked read and opens Past job (B584)", () => {
    const tapped = note({ category: fixRequested });

    const action = tapAction(tapped, { [A]: ["job.view_all"] });

    expect(action).toEqual({
      markRead: true,
      open: { pathname: "/past-job/[jobId]", params: { jobId: JOB, businessId: A } },
    });
  });
});

describe("inboxState", () => {
  it("Given no notifications, when the inbox loads, then the empty state shows", () => {
    expect(inboxState({ isPending: false, hasData: true, count: 0, errorCode: null })).toEqual({
      state: "empty",
      tryAgain: false,
    });
  });

  it("Given the list is loading, failed or offline, when the inbox shows, then the matching state shows, and failed and offline offer Try again", () => {
    const base = { hasData: false, count: 0 };

    expect(inboxState({ ...base, isPending: true, errorCode: null })).toEqual({
      state: "loading",
      tryAgain: false,
    });
    expect(inboxState({ ...base, isPending: false, errorCode: "internal_error" })).toEqual({
      state: "failed",
      tryAgain: true,
    });
    expect(inboxState({ ...base, isPending: false, errorCode: "service_unavailable" })).toEqual({
      state: "offline",
      tryAgain: true,
    });
  });
});

// B219. Spec: agent-os/specs/2026-12-18-1900-cancel-tells-offered (App)
describe("offer canceled notices (B219)", () => {
  const offerCanceled = "offer_canceled" as ListedNotification["category"];

  it('Given an `offer_canceled` row, when the inbox builds rows, then the title is "That job is no longer available"', () => {
    const { rows } = inboxRows([note({ category: offerCanceled, jobTitle: null })], NOW, ZONE);

    expect(rows[0]?.title).toBe("That job is no longer available");
  });

  it("Given an `offer_canceled` row, when it is tapped, then it opens the offer screen for the job", () => {
    const { open } = tapAction(note({ category: offerCanceled, businessId: B }));

    expect(open).toEqual({ pathname: "/offer/[jobId]", params: { jobId: JOB, businessId: B } });
  });
});

// B262. Spec: agent-os/specs/2026-12-18-2330-new-device-login (Phone app)
describe("new device login notices (B262)", () => {
  it('Given a new_device_login row, when the center shows it, then its title is "New log in on another device" and a tap only marks it read', () => {
    const row = note({ category: "new_device_login", jobId: null, jobTitle: null });

    const { rows } = inboxRows([row], NOW, ZONE);
    const tap = tapAction(row);

    expect(rows[0]?.title).toBe("New log in on another device");
    expect(tap).toEqual({ markRead: true, open: null });
  });
});
